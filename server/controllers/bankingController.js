const BankMaster = require('../models/BankMaster');
const ChartAccount = require('../models/ChartAccount');
const Company = require('../models/Company');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const CustomerPayment = require('../models/CustomerPayment');
const SupplierPayment = require('../models/SupplierPayment');
const JournalEntry = require('../models/JournalEntry');
const BankingTransaction = require('../models/BankingTransaction');
const BankReconciliation = require('../models/BankReconciliation');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const { round2 } = require('../services/salesCalculator');
const {
  generateVoucherNumber,
  resolveBankAndLedger,
  postToLedger,
} = require('../services/accountingService');
const {
  withSession,
  runInTransaction,
  generateBankingNumber,
  ensureBankingControlAccount,
  logBankingAudit,
  parseBankStatementCsv,
  getErpDirectionForBank,
  computeReconciliationSummary,
  autoMatchStatementLines,
} = require('../services/bankingService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Shared Lookups ────────────────────────────────────────────────────────────

const getBankingLookups = async (req, res, next) => {
  try {
    const [banks, accounts, companies, customers, suppliers, openInvoices, openBills] = await Promise.all([
      BankMaster.find({})
        .sort({ isDefault: -1, accountName: 1 })
        .populate('ledgerAccount', 'code name accountType')
        .populate('company', 'companyCode name businessName')
        .lean(),
      ChartAccount.find({ isActive: { $ne: false } })
        .select('code name accountType subType balanceType')
        .sort({ code: 1, name: 1 })
        .lean(),
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name businessName isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      Customer.find({})
        .select('name phone gstin ledgerAccount isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      Supplier.find({})
        .select('supplierCode name phone gstin ledgerAccount isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      Sale.find({ saleType: 'invoice', balanceAmount: { $gt: 0 } })
        .select('invoiceNumber customer customerName grandTotal balanceAmount')
        .sort({ invoiceDate: -1 })
        .lean(),
      Purchase.find({ purchaseType: 'bill', balanceAmount: { $gt: 0 } })
        .select('billNumber supplier supplierName grandTotal balanceAmount')
        .sort({ billDate: -1 })
        .lean(),
    ]);

    return successResponse(res, 200, 'Banking lookups retrieved successfully.', {
      banks: banks.map((b) => ({ ...b, accountKind: b.accountKind || b.accountType || 'bank' })),
      accounts,
      companies: companies.map((c) => ({ ...c, name: c.name || c.businessName || 'Company' })),
      customers: customers.map((c) => ({ ...c, isActive: c.isActive !== false })),
      suppliers: suppliers.map((s) => ({
        ...s,
        supplierCode: s.supplierCode || `SUP-${String(s._id).slice(-4).toUpperCase()}`,
        isActive: s.isActive !== false,
      })),
      openInvoices,
      openBills,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Bank Account Management ────────────────────────────────────────────────

const getBankAccounts = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status === 'active') filter.isActive = true;
    if (req.query.status === 'inactive') filter.isActive = false;
    if (req.query.accountKind && req.query.accountKind !== 'all') filter.accountKind = req.query.accountKind;

    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { accountName: rx },
        { accountHolderName: rx },
        { bankName: rx },
        { accountNumber: rx },
        { ifscCode: rx },
      ];
    }

    const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortSpec =
      req.query.sortBy === 'balance'
        ? { currentBalance: sortDir, accountName: 1 }
        : { isDefault: -1, accountName: req.query.sortOrder === 'desc' ? -1 : 1 };

    const [records, total, allBanks] = await Promise.all([
      BankMaster.find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .populate('ledgerAccount', 'code name accountType')
        .populate('company', 'companyCode name businessName')
        .lean(),
      BankMaster.countDocuments(filter),
      BankMaster.find({}).select('currentBalance isActive accountKind').lean(),
    ]);

    let activeCount = 0;
    let totalBalance = 0;
    for (const b of allBanks) {
      if (b.isActive !== false) activeCount += 1;
      totalBalance = round2(totalBalance + Number(b.currentBalance || 0));
    }

    return successResponse(res, 200, 'Bank accounts retrieved successfully.', {
      records: records.map((r) => ({ ...r, accountKind: r.accountKind || r.accountType || 'bank' })),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allBanks.length, activeCount, totalBalance },
    });
  } catch (error) {
    next(error);
  }
};

const createBankAccount = async (req, res, next) => {
  try {
    const body = req.body;
    const kind = body.accountKind || 'bank';
    const opening = round2(body.openingBalance || 0);

    if (body.isDefault) {
      await BankMaster.updateMany({}, { isDefault: false });
    }

    const record = await BankMaster.create({
      accountName: String(body.accountName).trim(),
      accountHolderName: body.accountHolderName || '',
      accountKind: kind,
      accountType: kind,
      bankName: body.bankName || '',
      accountNumber: body.accountNumber || '',
      ifscCode: body.ifscCode || '',
      branchName: body.branchName || '',
      upiId: body.upiId || '',
      openingBalance: opening,
      currentBalance: opening,
      company: body.company || null,
      ledgerAccount: body.ledgerAccount || null,
      isDefault: Boolean(body.isDefault),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      notes: body.notes || '',
      createdBy: req.user._id,
    });

    await logBankingAudit({
      action: 'create',
      voucherType: 'bank_account',
      voucherId: record._id,
      voucherNumber: record.accountName,
      details: `Created ${kind} account (${record.bankName || 'Bank'})`,
      amount: opening,
      userId: req.user._id,
    });

    return successResponse(res, 201, `Bank account ${record.accountName} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateBankAccount = async (req, res, next) => {
  try {
    const existing = await BankMaster.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Bank account not found.');

    if (req.body.isDefault) {
      await BankMaster.updateMany({ _id: { $ne: existing._id } }, { isDefault: false });
    }

    const fields = [
      'accountName',
      'accountHolderName',
      'accountKind',
      'bankName',
      'accountNumber',
      'ifscCode',
      'branchName',
      'upiId',
      'company',
      'ledgerAccount',
      'isDefault',
      'isActive',
      'notes',
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        existing[f] = ['company', 'ledgerAccount'].includes(f) && req.body[f] === '' ? null : req.body[f];
      }
    }
    if (req.body.accountKind !== undefined) existing.accountType = req.body.accountKind;

    await existing.save();
    return successResponse(res, 200, `Bank account ${existing.accountName} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteBankAccount = async (req, res, next) => {
  try {
    const existing = await BankMaster.findById(req.params.id).lean();
    if (!existing) return errorResponse(res, 404, 'Bank account not found.');

    const [txRefs, recRefs, jrnRefs, cpRefs, spRefs] = await Promise.all([
      BankingTransaction.countDocuments({ $or: [{ account: existing._id }, { toAccount: existing._id }] }),
      BankReconciliation.countDocuments({ bankAccount: existing._id }),
      JournalEntry.countDocuments({ $or: [{ bankAccount: existing._id }, { toBankAccount: existing._id }] }),
      CustomerPayment.countDocuments({ bankAccount: existing._id }),
      SupplierPayment.countDocuments({ bankAccountId: existing._id }),
    ]);

    if (txRefs + recRefs + jrnRefs + cpRefs + spRefs > 0) {
      return errorResponse(
        res,
        409,
        `Cannot delete ${existing.accountName} because it has linked transactions, reconciliations, or payments.`
      );
    }

    await BankMaster.findByIdAndDelete(existing._id);
    return successResponse(res, 200, `Bank account ${existing.accountName} deleted.`);
  } catch (error) {
    next(error);
  }
};

// ── 2. Bank Transactions & Module Sync ────────────────────────────────────────

const getTransactions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.accountId && req.query.accountId !== 'all') {
      filter.$or = [{ account: req.query.accountId }, { toAccount: req.query.accountId }];
    }
    if (req.query.type && req.query.type !== 'all') filter.type = req.query.type;
    if (req.query.reconciliationStatus && req.query.reconciliationStatus !== 'all') {
      filter.reconciliationStatus = req.query.reconciliationStatus;
    }
    if (req.query.fromDate || req.query.toDate) {
      filter.transactionDate = {};
      if (req.query.fromDate) filter.transactionDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        filter.transactionDate.$lte = end;
      }
    }

    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$and = [
        ...(filter.$and || []),
        {
          $or: [
            { transactionNumber: rx },
            { referenceNumber: rx },
            { partyName: rx },
            { description: rx },
            { accountName: rx },
            { toAccountName: rx },
          ],
        },
      ];
    }

    const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortSpec =
      req.query.sortBy === 'amount'
        ? { amount: sortDir, createdAt: -1 }
        : { transactionDate: sortDir, createdAt: sortDir };

    const [records, total, summaryDocs] = await Promise.all([
      BankingTransaction.find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .populate('account', 'accountName bankName accountKind')
        .populate('toAccount', 'accountName bankName accountKind')
        .lean(),
      BankingTransaction.countDocuments(filter),
      BankingTransaction.find({ status: 'Posted' })
        .select('type amount reconciliationStatus account toAccount')
        .lean(),
    ]);

    let totalInflows = 0;
    let totalOutflows = 0;
    let unreconciledCount = 0;
    for (const t of summaryDocs) {
      if (t.reconciliationStatus === 'unreconciled') unreconciledCount += 1;
      if (['deposit', 'receipt', 'interest'].includes(t.type)) {
        totalInflows = round2(totalInflows + Number(t.amount || 0));
      } else if (['withdrawal', 'payment', 'bank_charge'].includes(t.type)) {
        totalOutflows = round2(totalOutflows + Number(t.amount || 0));
      }
    }

    return successResponse(res, 200, 'Banking transactions retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: summaryDocs.length, totalInflows, totalOutflows, unreconciledCount },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper to post a BankingTransaction + synchronized BankMaster balance + JournalEntry + LedgerEntry.
 */
const createPostedBankTransactionInternal = async (payload, userId, session = null) => {
  const { type, account: bankId, toAccount: toBankId } = payload;
  const amount = round2(payload.amount);
  const txnDate = payload.transactionDate ? new Date(payload.transactionDate) : new Date();

  if (type === 'transfer') {
    if (!toBankId || String(bankId) === String(toBankId)) {
      const err = new Error('Destination bank account must differ from Source bank account.');
      err.statusCode = 400;
      throw err;
    }
  }

  // Duplicate reference check on same account/type/amount/day when non-empty reference supplied
  const refTrim = String(payload.referenceNumber || '').trim();
  if (refTrim) {
    const dayStart = new Date(txnDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(txnDate);
    dayEnd.setHours(23, 59, 59, 999);
    const dup = await withSession(
      BankingTransaction.findOne({
        account: bankId,
        type,
        amount,
        referenceNumber: refTrim,
        status: 'Posted',
        transactionDate: { $gte: dayStart, $lte: dayEnd },
      }).lean(),
      session
    );
    if (dup) {
      const err = new Error(`Duplicate transaction blocked: ${dup.transactionNumber} with reference ${refTrim} already exists.`);
      err.statusCode = 409;
      throw err;
    }
  }

  const srcResolved = await resolveBankAndLedger(bankId, userId, session);
  const bnkNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);

  let dstResolved = null;
  let customerDoc = null;
  let supplierDoc = null;
  let partyName = String(payload.partyName || '').trim();
  let partyType = payload.partyType || 'none';
  let counterLedger = null;

  if (payload.counterAccount) {
    counterLedger = await withSession(ChartAccount.findById(payload.counterAccount).lean(), session);
  }

  if (type === 'transfer') {
    dstResolved = await resolveBankAndLedger(toBankId, userId, session);
    partyType = 'internal';
    partyName = `${srcResolved.bank.accountName} → ${dstResolved.bank.accountName}`;
  } else if (type === 'receipt' && payload.customer) {
    customerDoc = await withSession(Customer.findById(payload.customer).lean(), session);
    if (!customerDoc) {
      const err = new Error('Selected customer was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }
    partyType = 'customer';
    partyName = customerDoc.name;
    if (!counterLedger && customerDoc.ledgerAccount) {
      counterLedger = await withSession(ChartAccount.findById(customerDoc.ledgerAccount).lean(), session);
    }
    if (!counterLedger) counterLedger = await ensureBankingControlAccount('RECEIVABLE', userId, session);
  } else if (type === 'payment' && payload.supplier) {
    supplierDoc = await withSession(Supplier.findById(payload.supplier).lean(), session);
    if (!supplierDoc) {
      const err = new Error('Selected supplier was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }
    partyType = 'supplier';
    partyName = supplierDoc.name;
    if (!counterLedger && supplierDoc.ledgerAccount) {
      counterLedger = await withSession(ChartAccount.findById(supplierDoc.ledgerAccount).lean(), session);
    }
    if (!counterLedger) counterLedger = await ensureBankingControlAccount('PAYABLE', userId, session);
  } else if (type === 'bank_charge') {
    partyName = partyName || 'Bank Charges';
    if (!counterLedger) counterLedger = await ensureBankingControlAccount('BANK_CHARGES', userId, session);
  } else if (type === 'interest') {
    partyName = partyName || 'Bank Interest';
    if (!counterLedger) counterLedger = await ensureBankingControlAccount('INTEREST_INCOME', userId, session);
  } else if (['deposit', 'receipt'].includes(type)) {
    partyName = partyName || 'Bank Deposit';
    if (!counterLedger) {
      counterLedger = await ensureBankingControlAccount(type === 'deposit' ? 'CAPITAL_DRAWINGS' : 'OTHER_INCOME', userId, session);
    }
  } else {
    partyName = partyName || 'Bank Withdrawal';
    if (!counterLedger) counterLedger = await ensureBankingControlAccount('OTHER_EXPENSE', userId, session);
  }

  // Handle allocations on Receipt/Payment
  const allocatedInvoices = [];
  const allocatedBills = [];
  if (type === 'receipt' && customerDoc && Array.isArray(payload.allocatedInvoices) && payload.allocatedInvoices.length > 0) {
    let allocSum = 0;
    for (const a of payload.allocatedInvoices) {
      const amt = round2(a.amountAllocated || 0);
      if (amt <= 0) continue;
      const inv = await withSession(Sale.findOne({ _id: a.invoice, saleType: 'invoice' }), session);
      if (!inv) {
        const err = new Error('Allocated sales invoice not found.');
        err.statusCode = 404;
        throw err;
      }
      if (amt > round2(inv.balanceAmount ?? inv.grandTotal) + 0.01) {
        const err = new Error(`Receipt allocation exceeds pending balance on ${inv.invoiceNumber}.`);
        err.statusCode = 400;
        throw err;
      }
      allocSum = round2(allocSum + amt);
      inv.paidAmount = round2(Number(inv.paidAmount || 0) + amt);
      inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
      inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : 'partially_paid';
      await inv.save(session ? { session } : undefined);
      allocatedInvoices.push({ invoice: inv._id, invoiceNumber: inv.invoiceNumber, amountAllocated: amt });
    }
    if (allocSum > amount + 0.01) {
      const err = new Error('Total invoice allocations cannot exceed transaction amount.');
      err.statusCode = 400;
      throw err;
    }
  }

  if (type === 'payment' && supplierDoc && Array.isArray(payload.allocatedBills) && payload.allocatedBills.length > 0) {
    let allocSum = 0;
    for (const a of payload.allocatedBills) {
      const amt = round2(a.amountAllocated || 0);
      if (amt <= 0) continue;
      const bill = await withSession(Purchase.findOne({ _id: a.purchase, purchaseType: 'bill' }), session);
      if (!bill) {
        const err = new Error('Allocated purchase bill not found.');
        err.statusCode = 404;
        throw err;
      }
      if (amt > round2(bill.balanceAmount ?? bill.grandTotal) + 0.01) {
        const err = new Error(`Payment allocation exceeds pending payable on ${bill.billNumber}.`);
        err.statusCode = 400;
        throw err;
      }
      allocSum = round2(allocSum + amt);
      bill.paidAmount = round2(Number(bill.paidAmount || 0) + amt);
      bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
      bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : 'partially_paid';
      await bill.save(session ? { session } : undefined);
      allocatedBills.push({ purchase: bill._id, billNumber: bill.billNumber, amountAllocated: amt });
    }
    if (allocSum > amount + 0.01) {
      const err = new Error('Total bill allocations cannot exceed transaction amount.');
      err.statusCode = 400;
      throw err;
    }
  }

  // Update BankMaster current balances
  const isInflow = ['deposit', 'receipt', 'interest'].includes(type);
  if (type === 'transfer') {
    await BankMaster.findByIdAndUpdate(srcResolved.bank._id, { $inc: { currentBalance: -amount } }, session ? { session } : undefined);
    await BankMaster.findByIdAndUpdate(dstResolved.bank._id, { $inc: { currentBalance: amount } }, session ? { session } : undefined);
  } else {
    const delta = isInflow ? amount : -amount;
    await BankMaster.findByIdAndUpdate(srcResolved.bank._id, { $inc: { currentBalance: delta } }, session ? { session } : undefined);
  }

  // Create synced JournalEntry & LedgerEntry so Accounting stays 100% consistent
  const voucherType =
    type === 'transfer' ? 'contra' : type === 'receipt' ? 'receipt' : type === 'payment' ? 'payment' : 'journal';
  const prefixMap = { contra: 'CTR-2627-', receipt: 'RCPT-2627-', payment: 'PMT-2627-', journal: 'JRN-2627-' };
  const entryNumber = await generateVoucherNumber(prefixMap[voucherType], session);

  let lines;
  if (type === 'transfer') {
    lines = [
      {
        account: dstResolved.ledgerAcc._id,
        accountCode: dstResolved.ledgerAcc.code,
        accountName: dstResolved.ledgerAcc.name,
        bankAccount: dstResolved.bank._id,
        partyType: 'none',
        partyName: dstResolved.bank.accountName,
        debit: amount,
        credit: 0,
        lineNarration: `Transfer In from ${srcResolved.bank.accountName}`,
      },
      {
        account: srcResolved.ledgerAcc._id,
        accountCode: srcResolved.ledgerAcc.code,
        accountName: srcResolved.ledgerAcc.name,
        bankAccount: srcResolved.bank._id,
        partyType: 'none',
        partyName: srcResolved.bank.accountName,
        debit: 0,
        credit: amount,
        lineNarration: `Transfer Out to ${dstResolved.bank.accountName}`,
      },
    ];
  } else if (isInflow) {
    lines = [
      {
        account: srcResolved.ledgerAcc._id,
        accountCode: srcResolved.ledgerAcc.code,
        accountName: srcResolved.ledgerAcc.name,
        bankAccount: srcResolved.bank._id,
        partyType: 'none',
        partyName: srcResolved.bank.accountName,
        debit: amount,
        credit: 0,
        lineNarration: `${type} (${bnkNumber})`,
      },
      {
        account: counterLedger._id,
        accountCode: counterLedger.code,
        accountName: counterLedger.name,
        partyType: customerDoc ? 'customer' : 'none',
        partyId: customerDoc?._id || null,
        partyName,
        debit: 0,
        credit: amount,
        lineNarration: payload.description || `${type} from ${partyName}`,
      },
    ];
  } else {
    lines = [
      {
        account: counterLedger._id,
        accountCode: counterLedger.code,
        accountName: counterLedger.name,
        partyType: supplierDoc ? 'supplier' : 'none',
        partyId: supplierDoc?._id || null,
        partyName,
        debit: amount,
        credit: 0,
        lineNarration: payload.description || `${type} to ${partyName}`,
      },
      {
        account: srcResolved.ledgerAcc._id,
        accountCode: srcResolved.ledgerAcc.code,
        accountName: srcResolved.ledgerAcc.name,
        bankAccount: srcResolved.bank._id,
        partyType: 'none',
        partyName: srcResolved.bank.accountName,
        debit: 0,
        credit: amount,
        lineNarration: `${type} (${bnkNumber})`,
      },
    ];
  }

  let linkedCustomerPaymentId = null;
  let linkedSupplierPaymentId = null;

  if (type === 'receipt' && customerDoc) {
    const [cp] = await CustomerPayment.create(
      [
        {
          receiptNumber: entryNumber,
          customer: customerDoc._id,
          customerName: customerDoc.name,
          paymentDate: txnDate,
          amount,
          paymentMode: payload.paymentMode || 'Bank Transfer (NEFT/RTGS)',
          reference: refTrim,
          bankAccount: srcResolved.bank._id,
          depositAccount: srcResolved.bank.accountName,
          allocatedInvoices,
          notes: payload.description || `Banking receipt ${bnkNumber}`,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );
    linkedCustomerPaymentId = cp._id;
  }

  if (type === 'payment' && supplierDoc) {
    await Supplier.findByIdAndUpdate(
      supplierDoc._id,
      { $inc: { outstandingBalance: -amount } },
      session ? { session } : undefined
    );
    const [sp] = await SupplierPayment.create(
      [
        {
          paymentNumber: entryNumber,
          supplier: supplierDoc._id,
          supplierName: supplierDoc.name,
          paymentDate: txnDate,
          amount,
          paymentMode: payload.paymentMode || 'Bank Transfer (NEFT/RTGS)',
          reference: refTrim,
          bankAccount: srcResolved.bank.accountName,
          bankAccountId: srcResolved.bank._id,
          allocatedInvoices: allocatedBills,
          notes: payload.description || `Banking payment ${bnkNumber}`,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );
    linkedSupplierPaymentId = sp._id;
  }

  const [jrn] = await JournalEntry.create(
    [
      {
        entryNumber,
        voucherType,
        entryDate: txnDate,
        reference: refTrim || bnkNumber,
        narration: payload.description || `${type} (${bnkNumber})`,
        status: 'Posted',
        lines,
        totalDebit: amount,
        totalCredit: amount,
        amount,
        partyType,
        customer: customerDoc?._id || null,
        supplier: supplierDoc?._id || null,
        partyName,
        paymentMode: payload.paymentMode || 'Bank Transfer (NEFT/RTGS)',
        bankAccount: srcResolved.bank._id,
        bankAccountName: srcResolved.bank.accountName,
        toBankAccount: dstResolved?.bank?._id || null,
        toBankAccountName: dstResolved?.bank?.accountName || '',
        contraType: type === 'transfer' ? 'bank_to_bank' : '',
        counterAccount: counterLedger?._id || null,
        allocatedInvoices,
        allocatedBills,
        linkedCustomerPaymentId,
        linkedSupplierPaymentId,
        postedAt: new Date(),
        postedBy: userId,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );

  await postToLedger(jrn, userId, 'post', session);

  const [bnkTxn] = await BankingTransaction.create(
    [
      {
        transactionNumber: bnkNumber,
        transactionDate: txnDate,
        type,
        account: srcResolved.bank._id,
        accountName: srcResolved.bank.accountName,
        toAccount: dstResolved?.bank?._id || null,
        toAccountName: dstResolved?.bank?.accountName || '',
        amount,
        partyType,
        customer: customerDoc?._id || null,
        supplier: supplierDoc?._id || null,
        partyName,
        counterAccount: counterLedger?._id || null,
        paymentMode: payload.paymentMode || (type === 'transfer' ? 'Internal Transfer' : 'Bank Transfer (NEFT/RTGS)'),
        referenceNumber: refTrim,
        category: payload.category || type,
        description: payload.description || '',
        status: 'Posted',
        reconciliationStatus: 'unreconciled',
        linkedJournalEntryId: jrn._id,
        linkedJournalEntryNumber: jrn.entryNumber,
        linkedCustomerPaymentId,
        linkedSupplierPaymentId,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );

  await logBankingAudit({
    action: 'post',
    voucherType: type,
    voucherId: bnkTxn._id,
    voucherNumber: bnkTxn.transactionNumber,
    details: `${type} ₹${amount} on ${srcResolved.bank.accountName}`,
    amount,
    userId,
    session,
  });

  return bnkTxn;
};

const createTransaction = async (req, res, next) => {
  try {
    const record = await runInTransaction((session) =>
      createPostedBankTransactionInternal(req.body, req.user._id, session)
    );
    return successResponse(res, 201, `Bank transaction ${record.transactionNumber} posted.`, { record });
  } catch (error) {
    next(error);
  }
};

const reverseTransaction = async (req, res, next) => {
  try {
    const existing = await BankingTransaction.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Banking transaction not found.');
    if (existing.status === 'Reversed') {
      return errorResponse(res, 409, `Transaction ${existing.transactionNumber} is already reversed.`);
    }
    if (existing.reconciliationStatus === 'reconciled') {
      return errorResponse(res, 409, 'Reconciled transactions cannot be reversed directly.');
    }

    const result = await runInTransaction(async (session) => {
      const amt = round2(existing.amount);
      if (existing.type === 'transfer') {
        await BankMaster.findByIdAndUpdate(existing.account, { $inc: { currentBalance: amt } }, session ? { session } : undefined);
        await BankMaster.findByIdAndUpdate(existing.toAccount, { $inc: { currentBalance: -amt } }, session ? { session } : undefined);
      } else {
        const isInflow = ['deposit', 'receipt', 'interest'].includes(existing.type);
        await BankMaster.findByIdAndUpdate(
          existing.account,
          { $inc: { currentBalance: isInflow ? -amt : amt } },
          session ? { session } : undefined
        );
      }

      if (existing.linkedJournalEntryId) {
        const origJrn = await withSession(JournalEntry.findById(existing.linkedJournalEntryId), session);
        if (origJrn && origJrn.status === 'Posted') {
          const revNumber = await generateVoucherNumber('REV-2627-', session);
          const revLines = (origJrn.lines || []).map((l) => ({
            account: l.account,
            accountCode: l.accountCode,
            accountName: l.accountName,
            bankAccount: l.bankAccount || null,
            partyType: l.partyType || 'none',
            partyId: l.partyId || null,
            partyName: l.partyName || '',
            debit: round2(l.credit),
            credit: round2(l.debit),
            lineNarration: `Reversal of ${existing.transactionNumber}`,
          }));
          const [revDoc] = await JournalEntry.create(
            [
              {
                entryNumber: revNumber,
                voucherType: 'reversal',
                entryDate: new Date(),
                reference: origJrn.entryNumber,
                narration: req.body?.reason || `Reversal of ${existing.transactionNumber}`,
                status: 'Posted',
                lines: revLines,
                totalDebit: origJrn.totalCredit,
                totalCredit: origJrn.totalDebit,
                amount: origJrn.totalDebit,
                reversedEntryId: origJrn._id,
                reversedEntryNumber: origJrn.entryNumber,
                postedAt: new Date(),
                postedBy: req.user._id,
                createdBy: req.user._id,
              },
            ],
            session ? { session } : undefined
          );
          await postToLedger(revDoc, req.user._id, 'reverse', session);

          for (const alloc of origJrn.allocatedInvoices || []) {
            const inv = await withSession(Sale.findById(alloc.invoice), session);
            if (inv) {
              inv.paidAmount = Math.max(0, round2(Number(inv.paidAmount || 0) - Number(alloc.amountAllocated)));
              inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
              inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : inv.paidAmount > 0 ? 'partially_paid' : 'unpaid';
              await inv.save(session ? { session } : undefined);
            }
          }
          for (const alloc of origJrn.allocatedBills || []) {
            const bill = await withSession(Purchase.findById(alloc.purchase), session);
            if (bill) {
              bill.paidAmount = Math.max(0, round2(Number(bill.paidAmount || 0) - Number(alloc.amountAllocated)));
              bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
              bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : bill.paidAmount > 0 ? 'partially_paid' : 'unpaid';
              await bill.save(session ? { session } : undefined);
            }
          }
          if (origJrn.linkedCustomerPaymentId) {
            await withSession(CustomerPayment.findByIdAndDelete(origJrn.linkedCustomerPaymentId), session);
          }
          if (origJrn.linkedSupplierPaymentId) {
            await withSession(SupplierPayment.findByIdAndDelete(origJrn.linkedSupplierPaymentId), session);
            if (origJrn.supplier) {
              await Supplier.findByIdAndUpdate(origJrn.supplier, { $inc: { outstandingBalance: amt } }, session ? { session } : undefined);
            }
          }

          origJrn.status = 'Reversed';
          origJrn.reversedByEntryId = revDoc._id;
          origJrn.reversedByEntryNumber = revDoc.entryNumber;
          await origJrn.save(session ? { session } : undefined);
        }
      }

      existing.status = 'Reversed';
      await existing.save(session ? { session } : undefined);

      await logBankingAudit({
        action: 'reverse',
        voucherType: existing.type,
        voucherId: existing._id,
        voucherNumber: existing.transactionNumber,
        details: req.body?.reason || `Reversed ${existing.transactionNumber}`,
        amount: existing.amount,
        userId: req.user._id,
        session,
      });

      return existing;
    });

    return successResponse(res, 200, `Transaction ${result.transactionNumber} reversed cleanly.`, { record: result });
  } catch (error) {
    next(error);
  }
};

const syncTransactionsFromModules = async (req, res, next) => {
  try {
    const result = await runInTransaction(async (session) => {
      const [custPmts, supPmts, contras, existingTxns] = await Promise.all([
        withSession(CustomerPayment.find({ bankAccount: { $ne: null } }).lean(), session),
        withSession(SupplierPayment.find({ bankAccountId: { $ne: null } }).lean(), session),
        withSession(JournalEntry.find({ voucherType: 'contra', status: 'Posted', bankAccount: { $ne: null } }).lean(), session),
        withSession(
          BankingTransaction.find({}).select('linkedCustomerPaymentId linkedSupplierPaymentId linkedJournalEntryId').lean(),
          session
        ),
      ]);

      const seenCp = new Set(existingTxns.map((x) => String(x.linkedCustomerPaymentId || '')).filter(Boolean));
      const seenSp = new Set(existingTxns.map((x) => String(x.linkedSupplierPaymentId || '')).filter(Boolean));
      const seenJrn = new Set(existingTxns.map((x) => String(x.linkedJournalEntryId || '')).filter(Boolean));

      let synced = 0;

      for (const cp of custPmts) {
        if (seenCp.has(String(cp._id))) continue;
        const b = await withSession(BankMaster.findById(cp.bankAccount).select('accountName').lean(), session);
        if (!b) continue;
        const jrn = await withSession(JournalEntry.findOne({ linkedCustomerPaymentId: cp._id }).select('_id entryNumber').lean(), session);
        if (jrn && seenJrn.has(String(jrn._id))) continue;

        const txNum = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
        await BankingTransaction.create(
          [
            {
              transactionNumber: txNum,
              transactionDate: cp.paymentDate || cp.createdAt,
              type: 'receipt',
              account: b._id,
              accountName: b.accountName,
              amount: round2(cp.amount),
              partyType: 'customer',
              customer: cp.customer,
              partyName: cp.customerName,
              paymentMode: cp.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              referenceNumber: cp.reference || cp.receiptNumber,
              category: 'Sales Receipt',
              description: cp.notes || `Synced Sales Receipt ${cp.receiptNumber}`,
              linkedCustomerPaymentId: cp._id,
              linkedJournalEntryId: jrn?._id || null,
              linkedJournalEntryNumber: jrn?.entryNumber || cp.receiptNumber,
              createdBy: cp.createdBy || req.user._id,
            },
          ],
          session ? { session } : undefined
        );
        seenCp.add(String(cp._id));
        synced += 1;
      }

      for (const sp of supPmts) {
        if (seenSp.has(String(sp._id))) continue;
        const b = await withSession(BankMaster.findById(sp.bankAccountId).select('accountName').lean(), session);
        if (!b) continue;
        const jrn = await withSession(JournalEntry.findOne({ linkedSupplierPaymentId: sp._id }).select('_id entryNumber').lean(), session);
        if (jrn && seenJrn.has(String(jrn._id))) continue;

        const txNum = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
        await BankingTransaction.create(
          [
            {
              transactionNumber: txNum,
              transactionDate: sp.paymentDate || sp.createdAt,
              type: 'payment',
              account: b._id,
              accountName: b.accountName,
              amount: round2(sp.amount),
              partyType: 'supplier',
              supplier: sp.supplier,
              partyName: sp.supplierName,
              paymentMode: sp.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              referenceNumber: sp.reference || sp.paymentNumber,
              category: 'Supplier Payment',
              description: sp.notes || `Synced Supplier Payment ${sp.paymentNumber}`,
              linkedSupplierPaymentId: sp._id,
              linkedJournalEntryId: jrn?._id || null,
              linkedJournalEntryNumber: jrn?.entryNumber || sp.paymentNumber,
              createdBy: sp.createdBy || req.user._id,
            },
          ],
          session ? { session } : undefined
        );
        seenSp.add(String(sp._id));
        synced += 1;
      }

      for (const cj of contras) {
        if (seenJrn.has(String(cj._id))) continue;
        const txNum = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
        await BankingTransaction.create(
          [
            {
              transactionNumber: txNum,
              transactionDate: cj.entryDate || cj.createdAt,
              type: 'transfer',
              account: cj.bankAccount,
              accountName: cj.bankAccountName || 'Source Account',
              toAccount: cj.toBankAccount,
              toAccountName: cj.toBankAccountName || 'Destination Account',
              amount: round2(cj.amount),
              partyType: 'internal',
              partyName: cj.partyName,
              paymentMode: 'Internal Transfer',
              referenceNumber: cj.reference || cj.entryNumber,
              category: 'Contra Transfer',
              description: cj.narration || `Synced Accounting Contra ${cj.entryNumber}`,
              linkedJournalEntryId: cj._id,
              linkedJournalEntryNumber: cj.entryNumber,
              createdBy: cj.createdBy || req.user._id,
            },
          ],
          session ? { session } : undefined
        );
        seenJrn.add(String(cj._id));
        synced += 1;
      }

      return synced;
    });

    return successResponse(
      res,
      200,
      result > 0
        ? `Synced ${result} bank transaction(s) from Sales, Purchase & Accounting without duplicates.`
        : 'All Sales, Purchase & Accounting bank entries are already synced.'
    );
  } catch (error) {
    next(error);
  }
};

// ── 3. Bank Reconciliation & CSV Import ───────────────────────────────────────

const getReconciliations = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.bankAccount && req.query.bankAccount !== 'all') filter.bankAccount = req.query.bankAccount;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;

    const [records, total] = await Promise.all([
      BankReconciliation.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('bankAccount', 'accountName bankName accountNumber currentBalance')
        .lean(),
      BankReconciliation.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Reconciliations retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const getReconciliationById = async (req, res, next) => {
  try {
    const rec = await BankReconciliation.findById(req.params.id)
      .populate('bankAccount', 'accountName bankName accountNumber ifscCode currentBalance openingBalance')
      .lean();
    if (!rec) return errorResponse(res, 404, 'Reconciliation session not found.');

    const candidateTxns = await BankingTransaction.find({
      status: 'Posted',
      reconciliationStatus: { $in: ['unreconciled', 'partially_matched', 'matched'] },
      $or: [{ account: rec.bankAccount._id || rec.bankAccount }, { toAccount: rec.bankAccount._id || rec.bankAccount }],
    })
      .sort({ transactionDate: -1 })
      .limit(200)
      .lean();

    return successResponse(res, 200, 'Reconciliation details retrieved.', {
      record: rec,
      candidateTransactions: candidateTxns,
    });
  } catch (error) {
    next(error);
  }
};

const importCsvStatement = async (req, res, next) => {
  try {
    const { bankAccount: bankId, csvContent, fileName, statementOpeningBalance, statementClosingBalance } = req.body;
    const parsed = parseBankStatementCsv(csvContent);

    const dupImport = await BankReconciliation.findOne({ bankAccount: bankId, fileHash: parsed.fileHash }).lean();
    if (dupImport) {
      return errorResponse(
        res,
        409,
        `Duplicate statement blocked: this exact CSV file was already imported in ${dupImport.reconciliationNumber}.`
      );
    }

    const record = await runInTransaction(async (session) => {
      const bank = await withSession(BankMaster.findById(bankId).lean(), session);
      if (!bank) {
        const err = new Error('Selected bank account was not found.');
        err.statusCode = 404;
        throw err;
      }

      const matchRes = await autoMatchStatementLines(bank._id, parsed.rows, parsed.fromDate, parsed.toDate, session);
      const recNum = await generateBankingNumber(BankReconciliation, 'reconciliationNumber', 'REC-2627-', session);

      const finalStmtClose =
        statementClosingBalance !== undefined && statementClosingBalance !== ''
          ? round2(statementClosingBalance)
          : parsed.statementClosingBalance || round2(bank.currentBalance || 0);
      const bookClose = round2(bank.currentBalance || 0);

      const [recDoc] = await BankReconciliation.create(
        [
          {
            reconciliationNumber: recNum,
            bankAccount: bank._id,
            bankAccountName: `${bank.accountName}${bank.bankName ? ` (${bank.bankName})` : ''}`,
            fromDate: parsed.fromDate,
            toDate: parsed.toDate,
            fileName: fileName || 'statement.csv',
            fileHash: parsed.fileHash,
            statementOpeningBalance: round2(statementOpeningBalance || bank.openingBalance || 0),
            statementClosingBalance: finalStmtClose,
            bookClosingBalance: bookClose,
            difference: round2(finalStmtClose - bookClose),
            status: 'In Progress',
            lines: matchRes.lines,
            summary: matchRes.summary,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      for (const u of matchRes.matchedTxnUpdates) {
        await BankingTransaction.findByIdAndUpdate(
          u.txnId,
          {
            reconciliationStatus: u.status,
            clearedDate: u.clearedDate,
            statementReference: u.ref || '',
            reconciliationId: recDoc._id,
          },
          session ? { session } : undefined
        );
      }

      await logBankingAudit({
        action: 'import',
        voucherType: 'reconciliation',
        voucherId: recDoc._id,
        voucherNumber: recDoc.reconciliationNumber,
        details: `Imported ${matchRes.lines.length} statement rows (${matchRes.summary.matchedCount} auto-matched)`,
        amount: finalStmtClose,
        userId: req.user._id,
        session,
      });

      return recDoc;
    });

    return successResponse(res, 201, `Imported ${record.lines.length} statement rows into ${record.reconciliationNumber}.`, {
      record,
    });
  } catch (error) {
    next(error);
  }
};

const manualMatchLine = async (req, res, next) => {
  try {
    const rec = await BankReconciliation.findById(req.params.id);
    if (!rec) return errorResponse(res, 404, 'Reconciliation session not found.');
    if (rec.status === 'Completed') return errorResponse(res, 409, 'Completed reconciliations cannot be modified.');

    const line = rec.lines.id(req.body.lineId);
    if (!line) return errorResponse(res, 404, 'Statement line not found.');
    if (line.matchStatus === 'duplicate') {
      return errorResponse(res, 409, 'Duplicate statement lines cannot be matched to ERP transactions.');
    }

    const txns = await BankingTransaction.find({
      _id: { $in: req.body.transactionIds },
      status: 'Posted',
      $or: [{ account: rec.bankAccount }, { toAccount: rec.bankAccount }],
    });
    if (txns.length === 0) {
      return errorResponse(res, 400, 'No valid posted transactions found for this bank account.');
    }

    for (const t of txns) {
      if (getErpDirectionForBank(t, rec.bankAccount) !== line.direction) {
        return errorResponse(
          res,
          400,
          `Direction mismatch: ${t.transactionNumber} cannot match a statement ${line.direction}.`
        );
      }
    }

    const sumMatched = round2(txns.reduce((s, t) => s + Number(t.amount || 0), 0));
    const exactMatch = Math.abs(sumMatched - Number(line.amount || 0)) <= 0.05;
    const status = exactMatch ? 'matched' : 'partially_matched';

    // Release any previously linked txns on this line first
    if ((line.matchedTransactionIds || []).length > 0) {
      await BankingTransaction.updateMany(
        { _id: { $in: line.matchedTransactionIds } },
        { reconciliationStatus: 'unreconciled', clearedDate: null, reconciliationId: null }
      );
    }

    await BankingTransaction.updateMany(
      { _id: { $in: txns.map((t) => t._id) } },
      {
        reconciliationStatus: status,
        clearedDate: line.txnDate,
        statementReference: line.reference || '',
        reconciliationId: rec._id,
      }
    );

    line.matchStatus = status;
    line.matchScore = exactMatch ? 100 : 75;
    line.matchedTransactionId = txns[0]._id;
    line.matchedTransactionIds = txns.map((t) => t._id);
    line.matchedTransactionNumber = txns.map((t) => t.transactionNumber).join(', ');
    line.matchedAmount = sumMatched;
    line.notes = exactMatch ? 'Manually matched' : `Partial match (diff ₹${round2(Math.abs(line.amount - sumMatched))})`;

    rec.summary = computeReconciliationSummary(rec.lines);
    await rec.save();

    await logBankingAudit({
      action: 'match',
      voucherType: 'reconciliation',
      voucherId: rec._id,
      voucherNumber: rec.reconciliationNumber,
      details: `Manually matched line #${line.lineNumber} -> ${line.matchedTransactionNumber} (${status})`,
      amount: sumMatched,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Line #${line.lineNumber} marked ${status}.`, { record: rec });
  } catch (error) {
    next(error);
  }
};

const unmatchLine = async (req, res, next) => {
  try {
    const rec = await BankReconciliation.findById(req.params.id);
    if (!rec) return errorResponse(res, 404, 'Reconciliation session not found.');
    if (rec.status === 'Completed') return errorResponse(res, 409, 'Completed reconciliations cannot be modified.');

    const line = rec.lines.id(req.body.lineId);
    if (!line) return errorResponse(res, 404, 'Statement line not found.');

    const idsToReset = [...(line.matchedTransactionIds || [])];
    if (line.matchedTransactionId && !idsToReset.some((x) => String(x) === String(line.matchedTransactionId))) {
      idsToReset.push(line.matchedTransactionId);
    }

    if (idsToReset.length > 0) {
      await BankingTransaction.updateMany(
        { _id: { $in: idsToReset } },
        { reconciliationStatus: 'unreconciled', clearedDate: null, statementReference: '', reconciliationId: null }
      );
    }

    line.matchStatus = 'unmatched';
    line.matchScore = 0;
    line.matchedTransactionId = null;
    line.matchedTransactionIds = [];
    line.matchedTransactionNumber = '';
    line.matchedAmount = 0;
    line.notes = '';

    rec.summary = computeReconciliationSummary(rec.lines);
    await rec.save();

    return successResponse(res, 200, `Line #${line.lineNumber} unmatched.`, { record: rec });
  } catch (error) {
    next(error);
  }
};

const createAdjustmentFromLine = async (req, res, next) => {
  try {
    const result = await runInTransaction(async (session) => {
      const rec = await withSession(BankReconciliation.findById(req.params.id), session);
      if (!rec) {
        const err = new Error('Reconciliation session not found.');
        err.statusCode = 404;
        throw err;
      }
      if (rec.status === 'Completed') {
        const err = new Error('Cannot adjust a Completed reconciliation.');
        err.statusCode = 409;
        throw err;
      }

      const line = rec.lines.id(req.body.lineId);
      if (!line) {
        const err = new Error('Statement line not found.');
        err.statusCode = 404;
        throw err;
      }
      if (line.matchStatus === 'matched') {
        const err = new Error('This statement line is already matched.');
        err.statusCode = 409;
        throw err;
      }

      const type =
        req.body.type || (line.direction === 'debit' ? 'bank_charge' : 'interest');

      const bnkTxn = await createPostedBankTransactionInternal(
        {
          type,
          account: rec.bankAccount,
          amount: line.amount,
          transactionDate: line.txnDate,
          referenceNumber: line.reference || `REC-${line.lineNumber}`,
          counterAccount: req.body.counterAccount || undefined,
          description: req.body.description || line.description || `${type} from statement reconciliation`,
        },
        req.user._id,
        session
      );

      bnkTxn.reconciliationStatus = 'matched';
      bnkTxn.clearedDate = line.txnDate;
      bnkTxn.statementReference = line.reference || '';
      bnkTxn.reconciliationId = rec._id;
      await bnkTxn.save(session ? { session } : undefined);

      line.matchStatus = 'matched';
      line.matchScore = 100;
      line.matchedTransactionId = bnkTxn._id;
      line.matchedTransactionIds = [bnkTxn._id];
      line.matchedTransactionNumber = bnkTxn.transactionNumber;
      line.matchedAmount = bnkTxn.amount;
      line.notes = `Recorded & matched (${type})`;

      const bank = await withSession(BankMaster.findById(rec.bankAccount).select('currentBalance').lean(), session);
      rec.bookClosingBalance = round2(bank?.currentBalance || rec.bookClosingBalance);
      rec.difference = round2(Number(rec.statementClosingBalance || 0) - rec.bookClosingBalance);
      rec.summary = computeReconciliationSummary(rec.lines);
      await rec.save(session ? { session } : undefined);

      return { reconciliation: rec, transaction: bnkTxn };
    });

    return successResponse(
      res,
      201,
      `Recorded ${result.transaction.transactionNumber} and matched statement line.`,
      result
    );
  } catch (error) {
    next(error);
  }
};

const completeReconciliation = async (req, res, next) => {
  try {
    const rec = await runInTransaction(async (session) => {
      const doc = await withSession(BankReconciliation.findById(req.params.id), session);
      if (!doc) {
        const err = new Error('Reconciliation session not found.');
        err.statusCode = 404;
        throw err;
      }
      if (doc.status === 'Completed') {
        const err = new Error(`Reconciliation ${doc.reconciliationNumber} is already Completed.`);
        err.statusCode = 409;
        throw err;
      }

      const matchedIds = [];
      for (const l of doc.lines) {
        if (l.matchStatus === 'matched') {
          if (l.matchedTransactionIds?.length) matchedIds.push(...l.matchedTransactionIds);
          else if (l.matchedTransactionId) matchedIds.push(l.matchedTransactionId);
        }
      }

      if (matchedIds.length > 0) {
        await BankingTransaction.updateMany(
          { _id: { $in: matchedIds } },
          { reconciliationStatus: 'reconciled', reconciliationId: doc._id },
          session ? { session } : undefined
        );
      }

      const bank = await withSession(BankMaster.findById(doc.bankAccount).select('currentBalance').lean(), session);
      doc.bookClosingBalance = round2(bank?.currentBalance || 0);
      doc.difference = round2(Number(doc.statementClosingBalance || 0) - doc.bookClosingBalance);
      doc.summary = computeReconciliationSummary(doc.lines);
      doc.status = 'Completed';
      doc.completedBy = req.user._id;
      doc.completedAt = new Date();
      await doc.save(session ? { session } : undefined);

      await logBankingAudit({
        action: 'reconcile',
        voucherType: 'reconciliation',
        voucherId: doc._id,
        voucherNumber: doc.reconciliationNumber,
        details: `Completed reconciliation (${doc.summary.matchedCount} matched, diff ₹${doc.difference})`,
        amount: doc.statementClosingBalance,
        userId: req.user._id,
        session,
      });

      return doc;
    });

    return successResponse(res, 200, `Reconciliation ${rec.reconciliationNumber} completed.`, { record: rec });
  } catch (error) {
    next(error);
  }
};

const deleteReconciliation = async (req, res, next) => {
  try {
    const rec = await BankReconciliation.findById(req.params.id).lean();
    if (!rec) return errorResponse(res, 404, 'Reconciliation session not found.');
    if (rec.status === 'Completed') {
      return errorResponse(res, 409, 'Completed reconciliations cannot be deleted.');
    }

    await BankingTransaction.updateMany(
      { reconciliationId: rec._id, reconciliationStatus: { $ne: 'reconciled' } },
      { reconciliationStatus: 'unreconciled', clearedDate: null, statementReference: '', reconciliationId: null }
    );
    await BankReconciliation.findByIdAndDelete(rec._id);

    return successResponse(res, 200, `Reconciliation ${rec.reconciliationNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

const getBankingAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'banking' })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Banking audit logs retrieved.', { logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getBankingLookups,
  getBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
  getTransactions,
  createTransaction,
  reverseTransaction,
  syncTransactionsFromModules,
  getReconciliations,
  getReconciliationById,
  importCsvStatement,
  manualMatchLine,
  unmatchLine,
  createAdjustmentFromLine,
  completeReconciliation,
  deleteReconciliation,
  getBankingAuditLogs,
};

