const crypto = require('crypto');
const ChartAccount = require('../models/ChartAccount');
const BankingTransaction = require('../models/BankingTransaction');
const BankReconciliation = require('../models/BankReconciliation');
const AuditLog = require('../models/AuditLog');
const { round2 } = require('./salesCalculator');
const {
  withSession,
  runInTransaction,
  ensureControlAccount,
} = require('./accountingService');

const BANKING_SYSTEM_ACCOUNTS = {
  BANK_CHARGES: {
    code: '5101',
    name: 'Bank Charges & Fees',
    accountType: 'Expense',
    subType: 'Banking & Finance',
    balanceType: 'debit',
  },
  INTEREST_INCOME: {
    code: '4101',
    name: 'Bank Interest Income',
    accountType: 'Income',
    subType: 'Other Income',
    balanceType: 'credit',
  },
  CAPITAL_DRAWINGS: {
    code: '3001',
    name: 'Capital & Treasury Clearing',
    accountType: 'Equity',
    subType: 'Owner Equity',
    balanceType: 'credit',
  },
};

const generateBankingNumber = async (Model, field, prefix, session = null) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(Model.find({ [field]: regex }).select(field).lean(), session);
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d[field] || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const ensureBankingControlAccount = async (key, userId, session = null) => {
  if (!BANKING_SYSTEM_ACCOUNTS[key]) {
    return ensureControlAccount(key, userId, session);
  }
  const cfg = BANKING_SYSTEM_ACCOUNTS[key];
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
        description: `System banking account: ${cfg.name}`,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );
  return created.toObject ? created.toObject() : created;
};

const logBankingAudit = async ({ action, voucherType, voucherId, voucherNumber, details = '', amount = 0, userId, session = null }) => {
  await AuditLog.create(
    [
      {
        module: 'banking',
        action,
        voucherType,
        voucherId,
        voucherNumber,
        details,
        amount: round2(amount),
        performedBy: userId,
      },
    ],
    session ? { session } : undefined
  );
};

// ── CSV Parsing & Validation ──────────────────────────────────────────────────

const splitCsvLine = (line) => {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
};

const parseMoney = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[₹$,\s]/g, '').replace(/\(([^)]+)\)/, '-$1');
  const num = Number(cleaned);
  return Number.isFinite(num) ? round2(num) : 0;
};

const parseFlexibleDate = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return null;

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const mon = parseInt(dmy[2], 10);
    let yr = parseInt(dmy[3], 10);
    if (yr < 100) yr += 2000;
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(yr, mon - 1, day, 12, 0, 0));
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/);
  if (ymd) {
    const yr = parseInt(ymd[1], 10);
    const mon = parseInt(ymd[2], 10);
    const day = parseInt(ymd[3], 10);
    return new Date(Date.UTC(yr, mon - 1, day, 12, 0, 0));
  }

  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

const parseBankStatementCsv = (csvText = '') => {
  const normalized = String(csvText || '').replace(/^\uFEFF/, '').trim();
  if (!normalized) {
    const err = new Error('CSV bank statement content is empty.');
    err.statusCode = 400;
    throw err;
  }

  const rawLines = normalized.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    const err = new Error('CSV statement must contain a header row and at least one transaction row.');
    err.statusCode = 400;
    throw err;
  }

  const headers = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9/]/g, ' ').trim());
  const findCol = (candidates) => {
    for (const c of candidates) {
      const exactIdx = headers.findIndex((h) => h === c);
      if (exactIdx >= 0) return exactIdx;
    }
    for (const c of candidates) {
      if (c.length < 4) continue;
      const partIdx = headers.findIndex((h) => h.includes(c));
      if (partIdx >= 0) return partIdx;
    }
    return -1;
  };

  const dateCol = findCol(['txn date', 'transaction date', 'value date', 'posting date', 'date']);
  const descCol = findCol(['description', 'narration', 'particulars', 'remarks', 'details']);
  const refCol = findCol(['reference', 'ref no', 'ref', 'utr', 'cheque', 'chq', 'txn id']);
  const debitCol = findCol(['debit', 'withdrawal', 'dr amount', 'dr']);
  const creditCol = findCol(['credit', 'deposit', 'cr amount', 'cr']);
  const amountCol = findCol(['amount', 'txn amount']);
  const typeCol = findCol(['type', 'cr/dr', 'd/c']);
  const balCol = findCol(['balance', 'closing balance', 'running balance']);

  if (dateCol < 0 || (debitCol < 0 && creditCol < 0 && amountCol < 0)) {
    const err = new Error(
      'Invalid CSV format. Expected Date column plus Debit/Credit (or Amount) columns.'
    );
    err.statusCode = 400;
    throw err;
  }

  const rows = [];
  for (let i = 1; i < rawLines.length; i += 1) {
    const cells = splitCsvLine(rawLines[i]);
    if (cells.length === 1 && !cells[0]) continue;

    const txnDate = parseFlexibleDate(cells[dateCol]);
    if (!txnDate) {
      const err = new Error(`Row ${i + 1}: Invalid transaction date "${cells[dateCol] || ''}".`);
      err.statusCode = 400;
      throw err;
    }

    const description = descCol >= 0 ? String(cells[descCol] || '').trim() : '';
    const reference = refCol >= 0 ? String(cells[refCol] || '').trim() : '';

    let debit = debitCol >= 0 ? Math.max(0, parseMoney(cells[debitCol])) : 0;
    let credit = creditCol >= 0 ? Math.max(0, parseMoney(cells[creditCol])) : 0;

    if (debit === 0 && credit === 0 && amountCol >= 0) {
      const amtVal = parseMoney(cells[amountCol]);
      const typeFlag = typeCol >= 0 ? String(cells[typeCol] || '').toLowerCase() : '';
      if (typeFlag.startsWith('d') || amtVal < 0) debit = Math.abs(amtVal);
      else if (amtVal > 0) credit = Math.abs(amtVal);
    }

    if (debit === 0 && credit === 0) continue;

    const direction = credit > 0 ? 'credit' : 'debit';
    const amount = round2(credit > 0 ? credit : debit);
    const balance = balCol >= 0 && cells[balCol] !== '' ? parseMoney(cells[balCol]) : null;
    const dateKey = txnDate.toISOString().slice(0, 10);
    const fpRaw = `${dateKey}|${direction}|${amount.toFixed(2)}|${reference.toLowerCase()}|${description.toLowerCase()}`;
    const fingerprint = crypto.createHash('sha1').update(fpRaw).digest('hex');

    rows.push({
      lineNumber: rows.length + 1,
      txnDate,
      description,
      reference,
      debit: direction === 'debit' ? amount : 0,
      credit: direction === 'credit' ? amount : 0,
      amount,
      direction,
      balance,
      fingerprint,
    });
  }

  if (rows.length === 0) {
    const err = new Error('No valid non-zero debit or credit rows found in CSV statement.');
    err.statusCode = 400;
    throw err;
  }

  const fileHash = crypto.createHash('sha256').update(normalized).digest('hex');
  const dates = rows.map((r) => r.txnDate.getTime());
  const fromDate = new Date(Math.min(...dates));
  const toDate = new Date(Math.max(...dates));
  const statementClosingBalance =
    rows[rows.length - 1].balance !== null ? rows[rows.length - 1].balance : 0;

  return {
    fileHash,
    fromDate,
    toDate,
    statementClosingBalance,
    rows,
  };
};

// ── Automatic & Manual Reconciliation Helpers ─────────────────────────────────

const getErpDirectionForBank = (txn, bankId) => {
  const bid = String(bankId);
  if (txn.type === 'transfer') {
    return String(txn.toAccount?._id || txn.toAccount) === bid ? 'credit' : 'debit';
  }
  return ['deposit', 'receipt', 'interest'].includes(txn.type) ? 'credit' : 'debit';
};

const computeReconciliationSummary = (lines = []) => {
  let matchedCount = 0;
  let partialCount = 0;
  let unmatchedCount = 0;
  let duplicateCount = 0;
  let matchedCredits = 0;
  let matchedDebits = 0;

  for (const l of lines) {
    if (l.matchStatus === 'matched') {
      matchedCount += 1;
      if (l.direction === 'credit') matchedCredits = round2(matchedCredits + Number(l.amount || 0));
      else matchedDebits = round2(matchedDebits + Number(l.amount || 0));
    } else if (l.matchStatus === 'partially_matched') {
      partialCount += 1;
    } else if (l.matchStatus === 'duplicate') {
      duplicateCount += 1;
    } else {
      unmatchedCount += 1;
    }
  }

  return {
    totalLines: lines.length,
    matchedCount,
    partialCount,
    unmatchedCount,
    duplicateCount,
    matchedCredits,
    matchedDebits,
  };
};

const autoMatchStatementLines = async (bankAccountId, parsedRows, fromDate, toDate, session = null) => {
  // Prior statement line fingerprints for cross-statement duplicate detection
  const priorRecs = await withSession(
    BankReconciliation.find({ bankAccount: bankAccountId }).select('lines.fingerprint').lean(),
    session
  );
  const knownFingerprints = new Set();
  for (const rec of priorRecs) {
    for (const l of rec.lines || []) {
      if (l.fingerprint) knownFingerprints.add(l.fingerprint);
    }
  }

  const winStart = new Date(fromDate.getTime() - 4 * 86400000);
  const winEnd = new Date(toDate.getTime() + 4 * 86400000);

  const erpTxns = await withSession(
    BankingTransaction.find({
      status: 'Posted',
      reconciliationStatus: { $in: ['unreconciled', 'partially_matched'] },
      $or: [{ account: bankAccountId }, { toAccount: bankAccountId }],
      transactionDate: { $gte: winStart, $lte: winEnd },
    })
      .sort({ transactionDate: 1 })
      .lean(),
    session
  );

  const usedTxnIds = new Set();
  const seenInCurrentFile = new Set();
  const matchedTxnUpdates = [];

  const matchedLines = parsedRows.map((row) => {
    const isDup = knownFingerprints.has(row.fingerprint) || seenInCurrentFile.has(row.fingerprint);
    seenInCurrentFile.add(row.fingerprint);

    if (isDup) {
      return {
        ...row,
        matchStatus: 'duplicate',
        matchScore: 0,
        notes: 'Duplicate statement line detected',
      };
    }

    let bestTxn = null;
    let bestScore = 0;

    for (const txn of erpTxns) {
      if (usedTxnIds.has(String(txn._id))) continue;
      const erpDir = getErpDirectionForBank(txn, bankAccountId);
      if (erpDir !== row.direction) continue;

      const amtDiff = Math.abs(Number(txn.amount || 0) - Number(row.amount || 0));
      const dayDiff = Math.abs(new Date(txn.transactionDate).getTime() - row.txnDate.getTime()) / 86400000;
      const refA = String(row.reference || '').trim().toLowerCase();
      const refB = String(txn.referenceNumber || '').trim().toLowerCase();
      const refMatch = Boolean(refA && refB && (refA === refB || refA.includes(refB) || refB.includes(refA)));

      let score = 0;
      if (amtDiff <= 0.05 && refMatch) score = 100;
      else if (amtDiff <= 0.05 && dayDiff <= 3.5) score = 90;
      else if (refMatch) score = 65;
      else if (dayDiff <= 1.5 && Number(row.amount) > 0 && amtDiff / Number(row.amount) <= 0.1) score = 55;

      if (score > bestScore) {
        bestScore = score;
        bestTxn = txn;
      }
    }

    if (bestTxn && bestScore >= 85) {
      usedTxnIds.add(String(bestTxn._id));
      matchedTxnUpdates.push({ txnId: bestTxn._id, status: 'matched', clearedDate: row.txnDate, ref: row.reference });
      return {
        ...row,
        matchStatus: 'matched',
        matchScore: bestScore,
        matchedTransactionId: bestTxn._id,
        matchedTransactionIds: [bestTxn._id],
        matchedTransactionNumber: bestTxn.transactionNumber,
        matchedAmount: round2(bestTxn.amount),
      };
    }

    if (bestTxn && bestScore >= 50) {
      usedTxnIds.add(String(bestTxn._id));
      matchedTxnUpdates.push({ txnId: bestTxn._id, status: 'partially_matched', clearedDate: row.txnDate, ref: row.reference });
      return {
        ...row,
        matchStatus: 'partially_matched',
        matchScore: bestScore,
        matchedTransactionId: bestTxn._id,
        matchedTransactionIds: [bestTxn._id],
        matchedTransactionNumber: bestTxn.transactionNumber,
        matchedAmount: round2(bestTxn.amount),
        notes: `Amount difference: ₹${round2(Math.abs(row.amount - Number(bestTxn.amount || 0)))}`,
      };
    }

    return {
      ...row,
      matchStatus: 'unmatched',
      matchScore: 0,
    };
  });

  return {
    lines: matchedLines,
    summary: computeReconciliationSummary(matchedLines),
    matchedTxnUpdates,
  };
};

module.exports = {
  withSession,
  runInTransaction,
  generateBankingNumber,
  ensureBankingControlAccount,
  logBankingAudit,
  parseBankStatementCsv,
  getErpDirectionForBank,
  computeReconciliationSummary,
  autoMatchStatementLines,
};
