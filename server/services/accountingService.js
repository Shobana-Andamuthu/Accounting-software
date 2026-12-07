const mongoose = require('mongoose');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const CustomerPayment = require('../models/CustomerPayment');
const SupplierPayment = require('../models/SupplierPayment');
const JournalEntry = require('../models/JournalEntry');
const LedgerEntry = require('../models/LedgerEntry');
const AuditLog = require('../models/AuditLog');
const { round2 } = require('./salesCalculator');

const SYSTEM_ACCOUNTS = {
  CASH: {
    code: '1001',
    name: 'Cash in Hand',
    accountType: 'Asset',
    subType: 'Cash & Bank',
    balanceType: 'debit',
  },
  BANK: {
    code: '1002',
    name: 'Bank Accounts',
    accountType: 'Asset',
    subType: 'Cash & Bank',
    balanceType: 'debit',
  },
  RECEIVABLE: {
    code: '1200',
    name: 'Accounts Receivable (Debtors)',
    accountType: 'Asset',
    subType: 'Current Asset',
    balanceType: 'debit',
  },
  PAYABLE: {
    code: '2001',
    name: 'Accounts Payable (Creditors)',
    accountType: 'Liability',
    subType: 'Current Liability',
    balanceType: 'credit',
  },
  OTHER_EXPENSE: {
    code: '5001',
    name: 'General Operating Expenses',
    accountType: 'Expense',
    subType: 'Indirect Expense',
    balanceType: 'debit',
  },
  OTHER_INCOME: {
    code: '4001',
    name: 'Other Operating Income',
    accountType: 'Income',
    subType: 'Indirect Income',
    balanceType: 'credit',
  },
};

const withSession = (query, session) => (session && typeof query?.session === 'function' ? query.session(session) : query);

/**
 * Execute multi-document financial operations inside a MongoDB transaction when supported
 * (replica set / Atlas), with safe fallback on local standalone mongod or unit test mocks.
 */
const runInTransaction = async (work) => {
  let session = null;
  try {
    if (typeof mongoose.startSession === 'function' && mongoose.connection?.readyState === 1) {
      session = await mongoose.startSession();
      let result;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    }
  } catch (err) {
    const msg = String(err?.message || '');
    const unsupportedTx =
      msg.includes('Transaction numbers are only allowed') ||
      msg.includes('replica set') ||
      msg.includes('does not support') ||
      err?.code === 20;
    if (!unsupportedTx) {
      throw err;
    }
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch {
        // ignore session close errors
      }
    }
  }
  return work(null);
};

/**
 * Generate a sequential voucher number unique across JournalEntry and linked payment collections.
 */
const generateVoucherNumber = async (prefix, session = null) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const [journalDocs, custDocs, supDocs] = await Promise.all([
    withSession(JournalEntry.find({ entryNumber: regex }).select('entryNumber').lean(), session),
    prefix === 'RCPT-2627-'
      ? withSession(CustomerPayment.find({ receiptNumber: regex }).select('receiptNumber').lean(), session)
      : Promise.resolve([]),
    prefix === 'PMT-2627-'
      ? withSession(SupplierPayment.find({ paymentNumber: regex }).select('paymentNumber').lean(), session)
      : Promise.resolve([]),
  ]);

  let maxNum = 0;
  for (const d of journalDocs) {
    const m = String(d.entryNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  for (const d of custDocs) {
    const m = String(d.receiptNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  for (const d of supDocs) {
    const m = String(d.paymentNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }

  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

/**
 * Ensure a standard system ChartAccount exists (used as default control account when Party/Bank omits one).
 */
const ensureControlAccount = async (key, userId, session = null) => {
  const cfg = SYSTEM_ACCOUNTS[key] || SYSTEM_ACCOUNTS.CASH;
  const existing = await withSession(
    ChartAccount.findOne({ $or: [{ code: cfg.code }, { name: cfg.name }] }).lean(),
    session
  );
  if (existing) return existing;

  const [created] = await ChartAccount.create(
    [
      {
        code: cfg.code,
        name: cfg.name,
        accountType: cfg.accountType,
        type: cfg.accountType,
        subType: cfg.subType,
        openingBalance: 0,
        balanceType: cfg.balanceType,
        isSystem: true,
        isActive: true,
        description: `System control account for ${cfg.name}`,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );
  return created.toObject ? created.toObject() : created;
};

/**
 * Resolve the ChartAccount corresponding to a Masters BankMaster account.
 */
const resolveBankAndLedger = async (bankId, userId, session = null) => {
  const bank = await withSession(BankMaster.findById(bankId).lean(), session);
  if (!bank) {
    const err = new Error('Selected Cash/Bank account was not found in Masters.');
    err.statusCode = 404;
    throw err;
  }

  let ledgerAcc = null;
  if (bank.ledgerAccount) {
    ledgerAcc = await withSession(ChartAccount.findById(bank.ledgerAccount).lean(), session);
  }
  if (!ledgerAcc) {
    const ctrlKey = bank.accountKind === 'cash' ? 'CASH' : 'BANK';
    ledgerAcc = await ensureControlAccount(ctrlKey, userId, session);
  }

  return { bank, ledgerAcc };
};

/**
 * Validate and normalize double-entry journal lines and verify Debit == Credit.
 */
const buildAndValidateJournalLines = async (rawLines = [], requireBalanced = true, session = null) => {
  if (!Array.isArray(rawLines) || rawLines.length < 2) {
    const err = new Error('At least two journal lines (debit and credit) are required.');
    err.statusCode = 400;
    throw err;
  }

  const accIds = [...new Set(rawLines.map((l) => (l.account ? String(l.account) : '')).filter(Boolean))];
  if (accIds.length === 0) {
    const err = new Error('Valid ledger accounts are required on all journal lines.');
    err.statusCode = 400;
    throw err;
  }

  const accounts = await withSession(
    ChartAccount.find({ _id: { $in: accIds } })
      .select('code name accountType balanceType isActive')
      .lean(),
    session
  );
  const accMap = new Map(accounts.map((a) => [String(a._id), a]));

  let totalDebit = 0;
  let totalCredit = 0;

  const normalized = rawLines.map((raw, idx) => {
    const acc = accMap.get(String(raw.account || ''));
    if (!acc) {
      const err = new Error(`Line ${idx + 1}: Selected ledger account does not exist in Chart of Accounts.`);
      err.statusCode = 400;
      throw err;
    }

    const debit = round2(Math.max(0, Number(raw.debit || 0)));
    const credit = round2(Math.max(0, Number(raw.credit || 0)));

    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      const err = new Error(
        `Line ${idx + 1} (${acc.name}): Enter either a positive Debit OR a positive Credit amount, not both.`
      );
      err.statusCode = 400;
      throw err;
    }

    totalDebit = round2(totalDebit + debit);
    totalCredit = round2(totalCredit + credit);

    return {
      account: acc._id,
      accountCode: acc.code,
      accountName: acc.name,
      bankAccount: raw.bankAccount || null,
      partyType: raw.partyType || 'none',
      partyId: raw.partyId || null,
      partyName: (raw.partyName || '').trim(),
      debit,
      credit,
      lineNarration: (raw.lineNarration || '').trim(),
    };
  });

  if (requireBalanced && (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.005)) {
    const err = new Error(
      `Journal entry is unbalanced: Total Debit (₹${totalDebit.toFixed(2)}) must equal Total Credit (₹${totalCredit.toFixed(2)}).`
    );
    err.statusCode = 400;
    throw err;
  }

  return {
    lines: normalized,
    totalDebit,
    totalCredit,
    amount: totalDebit,
  };
};

/**
 * Post balanced lines to LedgerEntry with duplicate-post protection and AuditLog entry.
 */
const postToLedger = async (journalDoc, userId, action = 'post', session = null) => {
  const existingPosted = await withSession(
    LedgerEntry.countDocuments({ journalEntry: journalDoc._id }),
    session
  );
  if (existingPosted > 0) {
    const err = new Error(`Voucher ${journalDoc.entryNumber} is already posted to Ledger.`);
    err.statusCode = 409;
    throw err;
  }

  const isReversal = journalDoc.voucherType === 'reversal';
  const rows = journalDoc.lines.map((line, lineIndex) => ({
    journalEntry: journalDoc._id,
    lineIndex,
    entryNumber: journalDoc.entryNumber,
    voucherType: journalDoc.voucherType,
    entryDate: journalDoc.entryDate || new Date(),
    account: line.account,
    accountCode: line.accountCode,
    accountName: line.accountName,
    bankAccount: line.bankAccount || null,
    partyType: line.partyType !== 'none' ? line.partyType : journalDoc.partyType || 'none',
    partyId: line.partyId || journalDoc.customer || journalDoc.supplier || null,
    partyName: line.partyName || journalDoc.partyName || '',
    debit: round2(line.debit),
    credit: round2(line.credit),
    reference: journalDoc.reference || '',
    narration: line.lineNarration || journalDoc.narration || '',
    isReversal,
    createdBy: userId,
  }));

  await LedgerEntry.insertMany(rows, session ? { session } : undefined);

  await AuditLog.create(
    [
      {
        module: 'accounting',
        action,
        voucherType: journalDoc.voucherType,
        voucherId: journalDoc._id,
        voucherNumber: journalDoc.entryNumber,
        details: journalDoc.narration || `${journalDoc.voucherType} voucher posted`,
        amount: journalDoc.totalDebit,
        performedBy: userId,
      },
    ],
    session ? { session } : undefined
  );
};

/**
 * Compute opening balance (+ = Debit, - = Credit) and running ledger rows for a ChartAccount.
 */
const computeAccountLedgerReport = async ({ accountId, fromDate = null, toDate = null }) => {
  const account = await ChartAccount.findById(accountId).lean();
  if (!account) {
    const err = new Error('Selected Ledger account was not found in Masters.');
    err.statusCode = 404;
    throw err;
  }

  // Signed representation: +balance means Debit balance, -balance means Credit balance
  const initialSigned =
    String(account.balanceType || 'debit').toLowerCase() === 'credit'
      ? -round2(account.openingBalance || 0)
      : round2(account.openingBalance || 0);

  const priorFilter = { account: account._id };
  const rangeFilter = { account: account._id };

  if (fromDate) {
    const start = new Date(fromDate);
    start.setHours(0, 0, 0, 0);
    priorFilter.entryDate = { $lt: start };
    rangeFilter.entryDate = { $gte: start };
  }
  if (toDate) {
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);
    rangeFilter.entryDate = { ...(rangeFilter.entryDate || {}), $lte: end };
  }

  let priorNet = 0;
  if (fromDate) {
    const priorEntries = await LedgerEntry.find(priorFilter).select('debit credit').lean();
    for (const row of priorEntries) {
      priorNet = round2(priorNet + Number(row.debit || 0) - Number(row.credit || 0));
    }
  }

  const periodEntries = await LedgerEntry.find(rangeFilter)
    .sort({ entryDate: 1, createdAt: 1, lineIndex: 1 })
    .lean();

  const openingSigned = round2(initialSigned + priorNet);
  let runningSigned = openingSigned;
  let totalDebit = 0;
  let totalCredit = 0;

  const entries = periodEntries.map((row) => {
    const debit = round2(row.debit || 0);
    const credit = round2(row.credit || 0);
    totalDebit = round2(totalDebit + debit);
    totalCredit = round2(totalCredit + credit);
    runningSigned = round2(runningSigned + debit - credit);

    return {
      ...row,
      runningBalance: Math.abs(runningSigned),
      runningType: runningSigned >= 0 ? 'Dr' : 'Cr',
    };
  });

  const closingSigned = runningSigned;

  return {
    account,
    openingBalance: Math.abs(openingSigned),
    openingType: openingSigned >= 0 ? 'Dr' : 'Cr',
    openingSigned,
    totalDebit,
    totalCredit,
    closingBalance: Math.abs(closingSigned),
    closingType: closingSigned >= 0 ? 'Dr' : 'Cr',
    closingSigned,
    entries,
  };
};

module.exports = {
  SYSTEM_ACCOUNTS,
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  resolveBankAndLedger,
  buildAndValidateJournalLines,
  postToLedger,
  computeAccountLedgerReport,
};
