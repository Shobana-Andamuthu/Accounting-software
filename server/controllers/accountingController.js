const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const Company = require('../models/Company');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const CustomerPayment = require('../models/CustomerPayment');
const SupplierPayment = require('../models/SupplierPayment');
const JournalEntry = require('../models/JournalEntry');
const LedgerEntry = require('../models/LedgerEntry');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const { round2 } = require('../services/salesCalculator');
const {
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  resolveBankAndLedger,
  buildAndValidateJournalLines,
  postToLedger,
  computeAccountLedgerReport,
} = require('../services/accountingService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

const buildSort = (query) => {
  const dir = query.sortOrder === 'asc' ? 1 : -1;
  switch (query.sortBy) {
    case 'amount':
      return { totalDebit: dir, createdAt: -1 };
    case 'number':
      return { entryNumber: dir };
    default:
      return { entryDate: dir, createdAt: dir };
  }
};

const VOUCHER_PREFIX = {
  journal: 'JRN-2627-',
  payment: 'PMT-2627-',
  receipt: 'RCPT-2627-',
  contra: 'CTR-2627-',
  reversal: 'REV-2627-',
};

const buildVoucherFilter = (voucherType, q = {}) => {
  const filter = {};
  if (voucherType === 'journal') {
    filter.voucherType = { $in: ['journal', 'reversal'] };
  } else {
    filter.voucherType = voucherType;
  }

  if (q.status && q.status !== 'all') {
    filter.status = q.status;
  }

  if (q.fromDate || q.toDate) {
    filter.entryDate = {};
    if (q.fromDate) {
      const start = new Date(q.fromDate);
      start.setHours(0, 0, 0, 0);
      filter.entryDate.$gte = start;
    }
    if (q.toDate) {
      const end = new Date(q.toDate);
      end.setHours(23, 59, 59, 999);
      filter.entryDate.$lte = end;
    }
  }

  const search = (q.search || '').trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { entryNumber: rx },
      { reference: rx },
      { narration: rx },
      { partyName: rx },
      { bankAccountName: rx },
      { toBankAccountName: rx },
    ];
  }

  return filter;
};

/**
 * Resolve debit/credit lines + operational linkage for Payment, Receipt, or Contra vouchers.
 */
const prepareOperationalVoucher = async (voucherType, payload, userId, session = null) => {
  const amount = round2(payload.amount);
  if (!amount || amount <= 0) {
    const err = new Error('Voucher amount must be greater than 0.');
    err.statusCode = 400;
    throw err;
  }

  if (voucherType === 'contra') {
    if (String(payload.bankAccount) === String(payload.toBankAccount)) {
      const err = new Error('Source and destination Cash/Bank accounts must be different for Contra.');
      err.statusCode = 400;
      throw err;
    }
    const [src, dst] = await Promise.all([
      resolveBankAndLedger(payload.bankAccount, userId, session),
      resolveBankAndLedger(payload.toBankAccount, userId, session),
    ]);

    const srcKind = src.bank.accountKind === 'cash' ? 'cash' : 'bank';
    const dstKind = dst.bank.accountKind === 'cash' ? 'cash' : 'bank';
    const contraType =
      payload.contraType ||
      (srcKind === 'cash' && dstKind === 'bank'
        ? 'cash_to_bank'
        : srcKind === 'bank' && dstKind === 'cash'
        ? 'bank_to_cash'
        : 'bank_to_bank');

    const lines = [
      {
        account: dst.ledgerAcc._id,
        accountCode: dst.ledgerAcc.code,
        accountName: dst.ledgerAcc.name,
        bankAccount: dst.bank._id,
        partyType: 'none',
        partyName: dst.bank.accountName,
        debit: amount,
        credit: 0,
        lineNarration: `Transfer In from ${src.bank.accountName}`,
      },
      {
        account: src.ledgerAcc._id,
        accountCode: src.ledgerAcc.code,
        accountName: src.ledgerAcc.name,
        bankAccount: src.bank._id,
        partyType: 'none',
        partyName: src.bank.accountName,
        debit: 0,
        credit: amount,
        lineNarration: `Transfer Out to ${dst.bank.accountName}`,
      },
    ];

    return {
      amount,
      totalDebit: amount,
      totalCredit: amount,
      lines,
      partyType: 'internal',
      partyName: `${src.bank.accountName} → ${dst.bank.accountName}`,
      paymentMode: payload.paymentMode || 'Internal Transfer',
      contraType,
      bankAccount: src.bank._id,
      bankAccountName: src.bank.accountName,
      toBankAccount: dst.bank._id,
      toBankAccountName: dst.bank.accountName,
      allocatedInvoices: [],
      allocatedBills: [],
    };
  }

  const { bank, ledgerAcc: bankLedger } = await resolveBankAndLedger(payload.bankAccount, userId, session);
  const partyType = payload.partyType || (voucherType === 'payment' ? 'supplier' : 'customer');
  let counterAccountDoc = null;
  let customerDoc = null;
  let supplierDoc = null;
  let partyName = (payload.partyName || '').trim();

  if (payload.counterAccount) {
    counterAccountDoc = await withSession(ChartAccount.findById(payload.counterAccount).lean(), session);
    if (!counterAccountDoc) {
      const err = new Error('Selected counter ledger account does not exist in Masters.');
      err.statusCode = 404;
      throw err;
    }
  }

  if (partyType === 'customer') {
    if (!payload.customer) {
      const err = new Error('Select a Customer from Masters.');
      err.statusCode = 400;
      throw err;
    }
    customerDoc = await withSession(Customer.findById(payload.customer).lean(), session);
    if (!customerDoc) {
      const err = new Error('Selected Customer was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }
    partyName = customerDoc.name;
    if (!counterAccountDoc && customerDoc.ledgerAccount) {
      counterAccountDoc = await withSession(ChartAccount.findById(customerDoc.ledgerAccount).lean(), session);
    }
    if (!counterAccountDoc) {
      counterAccountDoc = await ensureControlAccount('RECEIVABLE', userId, session);
    }
  } else if (partyType === 'supplier') {
    if (!payload.supplier) {
      const err = new Error('Select a Supplier from Masters.');
      err.statusCode = 400;
      throw err;
    }
    supplierDoc = await withSession(Supplier.findById(payload.supplier).lean(), session);
    if (!supplierDoc) {
      const err = new Error('Selected Supplier was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }
    partyName = supplierDoc.name;
    if (!counterAccountDoc && supplierDoc.ledgerAccount) {
      counterAccountDoc = await withSession(ChartAccount.findById(supplierDoc.ledgerAccount).lean(), session);
    }
    if (!counterAccountDoc) {
      counterAccountDoc = await ensureControlAccount('PAYABLE', userId, session);
    }
  } else {
    if (!partyName) {
      const err = new Error('Party / Payee name is required for Other party vouchers.');
      err.statusCode = 400;
      throw err;
    }
    if (!counterAccountDoc) {
      counterAccountDoc = await ensureControlAccount(
        voucherType === 'payment' ? 'OTHER_EXPENSE' : 'OTHER_INCOME',
        userId,
        session
      );
    }
  }

  // Validate Invoice / Bill Allocations if present
  const allocatedInvoices = [];
  const allocatedBills = [];

  if (voucherType === 'receipt' && Array.isArray(payload.allocatedInvoices) && payload.allocatedInvoices.length > 0) {
    let totalAlloc = 0;
    for (const alloc of payload.allocatedInvoices) {
      const allocAmt = round2(alloc.amountAllocated || 0);
      if (allocAmt <= 0) continue;
      const inv = await withSession(Sale.findOne({ _id: alloc.invoice, saleType: 'invoice' }), session);
      if (!inv) {
        const err = new Error('Allocated Sales Invoice was not found.');
        err.statusCode = 404;
        throw err;
      }
      const pending = round2(inv.balanceAmount ?? inv.grandTotal);
      if (allocAmt > pending + 0.01) {
        const err = new Error(
          `Allocated receipt (₹${allocAmt}) exceeds pending balance (₹${pending}) on invoice ${inv.invoiceNumber}.`
        );
        err.statusCode = 400;
        throw err;
      }
      totalAlloc = round2(totalAlloc + allocAmt);
      allocatedInvoices.push({ invoice: inv._id, invoiceNumber: inv.invoiceNumber, amountAllocated: allocAmt });
    }
    if (totalAlloc > amount + 0.01) {
      const err = new Error(`Total allocated invoice amount (₹${totalAlloc}) cannot exceed receipt amount (₹${amount}).`);
      err.statusCode = 400;
      throw err;
    }
  }

  if (voucherType === 'payment' && Array.isArray(payload.allocatedBills) && payload.allocatedBills.length > 0) {
    let totalAlloc = 0;
    for (const alloc of payload.allocatedBills) {
      const allocAmt = round2(alloc.amountAllocated || 0);
      if (allocAmt <= 0) continue;
      const bill = await withSession(Purchase.findOne({ _id: alloc.purchase, purchaseType: 'bill' }), session);
      if (!bill) {
        const err = new Error('Allocated Purchase Bill was not found.');
        err.statusCode = 404;
        throw err;
      }
      const pending = round2(bill.balanceAmount ?? bill.grandTotal);
      if (allocAmt > pending + 0.01) {
        const err = new Error(
          `Allocated payment (₹${allocAmt}) exceeds pending balance (₹${pending}) on bill ${bill.billNumber}.`
        );
        err.statusCode = 400;
        throw err;
      }
      totalAlloc = round2(totalAlloc + allocAmt);
      allocatedBills.push({ purchase: bill._id, billNumber: bill.billNumber, amountAllocated: allocAmt });
    }
    if (totalAlloc > amount + 0.01) {
      const err = new Error(`Total allocated bill amount (₹${totalAlloc}) cannot exceed payment amount (₹${amount}).`);
      err.statusCode = 400;
      throw err;
    }
  }

  const lines =
    voucherType === 'payment'
      ? [
          {
            account: counterAccountDoc._id,
            accountCode: counterAccountDoc.code,
            accountName: counterAccountDoc.name,
            partyType,
            partyId: supplierDoc?._id || customerDoc?._id || null,
            partyName,
            debit: amount,
            credit: 0,
            lineNarration: payload.narration || `Payment to ${partyName}`,
          },
          {
            account: bankLedger._id,
            accountCode: bankLedger.code,
            accountName: bankLedger.name,
            bankAccount: bank._id,
            partyType: 'none',
            partyName: bank.accountName,
            debit: 0,
            credit: amount,
            lineNarration: `${payload.paymentMode || 'Bank Transfer'} via ${bank.accountName}`,
          },
        ]
      : [
          {
            account: bankLedger._id,
            accountCode: bankLedger.code,
            accountName: bankLedger.name,
            bankAccount: bank._id,
            partyType: 'none',
            partyName: bank.accountName,
            debit: amount,
            credit: 0,
            lineNarration: `${payload.paymentMode || 'Bank Transfer'} into ${bank.accountName}`,
          },
          {
            account: counterAccountDoc._id,
            accountCode: counterAccountDoc.code,
            accountName: counterAccountDoc.name,
            partyType,
            partyId: customerDoc?._id || supplierDoc?._id || null,
            partyName,
            debit: 0,
            credit: amount,
            lineNarration: payload.narration || `Receipt from ${partyName}`,
          },
        ];

  return {
    amount,
    totalDebit: amount,
    totalCredit: amount,
    lines,
    partyType,
    customer: customerDoc?._id || null,
    supplier: supplierDoc?._id || null,
    partyName,
    paymentMode: payload.paymentMode || (bank.accountKind === 'cash' ? 'Cash' : 'Bank Transfer (NEFT/RTGS)'),
    bankAccount: bank._id,
    bankAccountName: bank.accountName,
    counterAccount: counterAccountDoc._id,
    allocatedInvoices,
    allocatedBills,
  };
};

/**
 * Apply real-time Bank, CustomerPayment, SupplierPayment, Invoice, Bill & Ledger side effects on Posting.
 */
const applyPostingSideEffects = async (journalDoc, userId, session = null) => {
  const amount = round2(journalDoc.amount || journalDoc.totalDebit);

  if (journalDoc.voucherType === 'contra') {
    await BankMaster.findByIdAndUpdate(
      journalDoc.bankAccount,
      { $inc: { currentBalance: -amount } },
      session ? { session } : undefined
    );
    await BankMaster.findByIdAndUpdate(
      journalDoc.toBankAccount,
      { $inc: { currentBalance: amount } },
      session ? { session } : undefined
    );
  } else if (journalDoc.voucherType === 'payment') {
    if (journalDoc.bankAccount) {
      await BankMaster.findByIdAndUpdate(
        journalDoc.bankAccount,
        { $inc: { currentBalance: -amount } },
        session ? { session } : undefined
      );
    }

    if (journalDoc.partyType === 'supplier' && journalDoc.supplier) {
      for (const alloc of journalDoc.allocatedBills || []) {
        const bill = await withSession(Purchase.findOne({ _id: alloc.purchase, purchaseType: 'bill' }), session);
        if (!bill) continue;
        const pending = round2(bill.balanceAmount ?? bill.grandTotal);
        if (alloc.amountAllocated > pending + 0.01) {
          const err = new Error(`Payment exceeds pending payable on bill ${bill.billNumber}.`);
          err.statusCode = 400;
          throw err;
        }
        bill.paidAmount = round2(Number(bill.paidAmount || 0) + Number(alloc.amountAllocated));
        bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
        bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : 'partially_paid';
        await bill.save(session ? { session } : undefined);
      }

      await Supplier.findByIdAndUpdate(
        journalDoc.supplier,
        { $inc: { outstandingBalance: -amount } },
        session ? { session } : undefined
      );

      // Sync SupplierPayment record (avoid duplicate entryNumber collisions)
      const existingSupPmt = await withSession(
        SupplierPayment.findOne({ paymentNumber: journalDoc.entryNumber }).lean(),
        session
      );
      if (!existingSupPmt) {
        const [sp] = await SupplierPayment.create(
          [
            {
              paymentNumber: journalDoc.entryNumber,
              supplier: journalDoc.supplier,
              supplierName: journalDoc.partyName,
              paymentDate: journalDoc.entryDate,
              amount,
              paymentMode: journalDoc.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              reference: journalDoc.reference || '',
              bankAccount: journalDoc.bankAccountName || 'Bank / Cash',
              bankAccountId: journalDoc.bankAccount || null,
              allocatedInvoices: journalDoc.allocatedBills || [],
              notes: journalDoc.narration || `Accounting Payment ${journalDoc.entryNumber}`,
              createdBy: userId,
            },
          ],
          session ? { session } : undefined
        );
        journalDoc.linkedSupplierPaymentId = sp._id;
      }
    }
  } else if (journalDoc.voucherType === 'receipt') {
    if (journalDoc.bankAccount) {
      await BankMaster.findByIdAndUpdate(
        journalDoc.bankAccount,
        { $inc: { currentBalance: amount } },
        session ? { session } : undefined
      );
    }

    if (journalDoc.partyType === 'customer' && journalDoc.customer) {
      for (const alloc of journalDoc.allocatedInvoices || []) {
        const inv = await withSession(Sale.findOne({ _id: alloc.invoice, saleType: 'invoice' }), session);
        if (!inv) continue;
        const pending = round2(inv.balanceAmount ?? inv.grandTotal);
        if (alloc.amountAllocated > pending + 0.01) {
          const err = new Error(`Receipt exceeds pending balance on invoice ${inv.invoiceNumber}.`);
          err.statusCode = 400;
          throw err;
        }
        inv.paidAmount = round2(Number(inv.paidAmount || 0) + Number(alloc.amountAllocated));
        inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
        inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : 'partially_paid';
        await inv.save(session ? { session } : undefined);
      }

      const existingCustPmt = await withSession(
        CustomerPayment.findOne({ receiptNumber: journalDoc.entryNumber }).lean(),
        session
      );
      if (!existingCustPmt) {
        const [cp] = await CustomerPayment.create(
          [
            {
              receiptNumber: journalDoc.entryNumber,
              customer: journalDoc.customer,
              customerName: journalDoc.partyName,
              paymentDate: journalDoc.entryDate,
              amount,
              paymentMode: journalDoc.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              reference: journalDoc.reference || '',
              bankAccount: journalDoc.bankAccount || null,
              depositAccount: journalDoc.bankAccountName || 'Cash / Bank',
              allocatedInvoices: journalDoc.allocatedInvoices || [],
              notes: journalDoc.narration || `Accounting Receipt ${journalDoc.entryNumber}`,
              createdBy: userId,
            },
          ],
          session ? { session } : undefined
        );
        journalDoc.linkedCustomerPaymentId = cp._id;
      }
    }
  }

  await postToLedger(journalDoc, userId, 'post', session);
  journalDoc.status = 'Posted';
  journalDoc.postedAt = new Date();
  journalDoc.postedBy = userId;
  await journalDoc.save(session ? { session } : undefined);
};

// ── Shared Lookups ────────────────────────────────────────────────────────────

const getAccountingLookups = async (req, res, next) => {
  try {
    const [accounts, banks, companies, customers, suppliers, openInvoices, openBills] = await Promise.all([
      ChartAccount.find({ isActive: { $ne: false } })
        .select('code name accountType subType openingBalance balanceType isSystem')
        .sort({ code: 1, name: 1 })
        .lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind bankName accountNumber currentBalance ledgerAccount isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name businessName gstin isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      Customer.find({})
        .select('name phone gstin email openingBalance balanceType ledgerAccount isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      Supplier.find({})
        .select('supplierCode name phone gstin email openingBalance outstandingBalance ledgerAccount isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      Sale.find({ saleType: 'invoice', balanceAmount: { $gt: 0 } })
        .select('invoiceNumber customer customerName invoiceDate grandTotal paidAmount balanceAmount')
        .sort({ invoiceDate: -1 })
        .lean(),
      Purchase.find({ purchaseType: 'bill', balanceAmount: { $gt: 0 } })
        .select('billNumber vendorInvoiceNo supplier supplierName billDate grandTotal paidAmount balanceAmount')
        .sort({ billDate: -1 })
        .lean(),
    ]);

    return successResponse(res, 200, 'Accounting lookups retrieved successfully.', {
      accounts,
      banks,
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

// ── Generic Voucher List / Get / Delete / Post / Cancel / Reverse ─────────────

const listVouchersByType = (voucherType) => async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = buildVoucherFilter(voucherType, req.query);
    const summaryFilter = voucherType === 'journal' ? { voucherType: { $in: ['journal', 'reversal'] } } : { voucherType };

    const [records, total, allStage] = await Promise.all([
      JournalEntry.find(filter)
        .sort(buildSort(req.query))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'company', select: 'name businessName companyCode' },
          { path: 'customer', select: 'name phone gstin' },
          { path: 'supplier', select: 'name supplierCode phone gstin' },
          { path: 'bankAccount', select: 'accountName accountKind bankName' },
          { path: 'toBankAccount', select: 'accountName accountKind bankName' },
        ])
        .lean(),
      JournalEntry.countDocuments(filter),
      JournalEntry.find(summaryFilter).select('status totalDebit totalCredit').lean(),
    ]);

    let postedCount = 0;
    let draftCount = 0;
    let totalAmount = 0;
    for (const d of allStage) {
      if (d.status === 'Posted') {
        postedCount += 1;
        totalAmount = round2(totalAmount + Number(d.totalDebit || 0));
      } else if (d.status === 'Draft') {
        draftCount += 1;
      }
    }

    return successResponse(res, 200, 'Vouchers retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allStage.length, postedCount, draftCount, totalAmount },
    });
  } catch (error) {
    next(error);
  }
};

const getVoucherById = async (req, res, next) => {
  try {
    const record = await JournalEntry.findById(req.params.id)
      .populate([
        { path: 'company', select: 'name businessName gstin pan address phone email' },
        { path: 'customer', select: 'name phone gstin email' },
        { path: 'supplier', select: 'name supplierCode phone gstin email' },
        { path: 'bankAccount', select: 'accountName accountKind bankName accountNumber' },
        { path: 'toBankAccount', select: 'accountName accountKind bankName accountNumber' },
        { path: 'createdBy', select: 'name email' },
        { path: 'postedBy', select: 'name email' },
      ])
      .lean();
    if (!record) return errorResponse(res, 404, 'Accounting voucher not found.');

    const auditLogs = await AuditLog.find({ voucherId: record._id })
      .sort({ createdAt: -1 })
      .populate('performedBy', 'name email role')
      .lean();

    return successResponse(res, 200, 'Accounting voucher retrieved successfully.', { record, auditLogs });
  } catch (error) {
    next(error);
  }
};

const deleteDraftVoucher = async (req, res, next) => {
  try {
    const existing = await JournalEntry.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Voucher not found.');
    if (existing.status === 'Posted' || existing.status === 'Reversed') {
      return errorResponse(
        res,
        409,
        `Cannot delete a ${existing.status} financial voucher (${existing.entryNumber}). Use Reverse Entry instead to preserve audit trail.`
      );
    }

    await AuditLog.create({
      module: 'accounting',
      action: 'delete_draft',
      voucherType: existing.voucherType,
      voucherId: existing._id,
      voucherNumber: existing.entryNumber,
      details: `Deleted ${existing.status} voucher`,
      amount: existing.totalDebit,
      performedBy: req.user._id,
    });

    await JournalEntry.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, `Draft voucher ${existing.entryNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

// ── 1. Journal Management CRUD ────────────────────────────────────────────────

const createJournal = async (req, res, next) => {
  try {
    const status = req.body.status === 'Draft' ? 'Draft' : 'Posted';

    const record = await runInTransaction(async (session) => {
      const calc = await buildAndValidateJournalLines(req.body.lines, true, session);
      const entryNumber = req.body.entryNumber
        ? String(req.body.entryNumber).trim().toUpperCase()
        : await generateVoucherNumber(VOUCHER_PREFIX.journal, session);

      const dup = await withSession(JournalEntry.findOne({ entryNumber }).lean(), session);
      if (dup) {
        const err = new Error(`Voucher number ${entryNumber} already exists.`);
        err.statusCode = 409;
        throw err;
      }

      const [doc] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType: 'journal',
            entryDate: req.body.entryDate || new Date(),
            reference: req.body.reference || '',
            narration: req.body.narration || '',
            status,
            company: req.body.company || null,
            ...calc,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      if (status === 'Posted') {
        await applyPostingSideEffects(doc, req.user._id, session);
      } else {
        await AuditLog.create(
          [
            {
              module: 'accounting',
              action: 'create_draft',
              voucherType: 'journal',
              voucherId: doc._id,
              voucherNumber: doc.entryNumber,
              details: doc.narration || 'Saved Journal Draft',
              amount: doc.totalDebit,
              performedBy: req.user._id,
            },
          ],
          session ? { session } : undefined
        );
      }

      return doc;
    });

    return successResponse(
      res,
      201,
      `Journal entry ${record.entryNumber} ${status === 'Posted' ? 'posted to Ledger' : 'saved as Draft'}.`,
      { record }
    );
  } catch (error) {
    next(error);
  }
};

const updateJournal = async (req, res, next) => {
  try {
    const existing = await JournalEntry.findOne({ _id: req.params.id, voucherType: 'journal' });
    if (!existing) return errorResponse(res, 404, 'Journal entry not found.');
    if (existing.status !== 'Draft') {
      return errorResponse(res, 409, 'Only Draft journal entries can be edited. Reverse posted entries instead.');
    }

    const updated = await runInTransaction(async (session) => {
      if (req.body.lines !== undefined) {
        const calc = await buildAndValidateJournalLines(req.body.lines, true, session);
        existing.lines = calc.lines;
        existing.totalDebit = calc.totalDebit;
        existing.totalCredit = calc.totalCredit;
        existing.amount = calc.amount;
      }
      if (req.body.entryDate !== undefined) existing.entryDate = req.body.entryDate;
      if (req.body.reference !== undefined) existing.reference = req.body.reference;
      if (req.body.narration !== undefined) existing.narration = req.body.narration;
      if (req.body.company !== undefined) existing.company = req.body.company || null;

      await existing.save(session ? { session } : undefined);

      if (req.body.status === 'Posted') {
        await applyPostingSideEffects(existing, req.user._id, session);
      } else {
        await AuditLog.create(
          [
            {
              module: 'accounting',
              action: 'update_draft',
              voucherType: 'journal',
              voucherId: existing._id,
              voucherNumber: existing.entryNumber,
              details: existing.narration || 'Updated Journal Draft',
              amount: existing.totalDebit,
              performedBy: req.user._id,
            },
          ],
          session ? { session } : undefined
        );
      }

      return existing;
    });

    return successResponse(res, 200, `Journal ${updated.entryNumber} updated.`, { record: updated });
  } catch (error) {
    next(error);
  }
};

// ── 2, 3, 4. Payment, Receipt & Contra Creation / Draft Update ───────────────

const createOperationalVoucher = (voucherType) => async (req, res, next) => {
  try {
    const status = req.body.status === 'Draft' ? 'Draft' : 'Posted';

    const record = await runInTransaction(async (session) => {
      const prepared = await prepareOperationalVoucher(voucherType, req.body, req.user._id, session);
      const entryNumber = req.body.entryNumber
        ? String(req.body.entryNumber).trim().toUpperCase()
        : await generateVoucherNumber(VOUCHER_PREFIX[voucherType], session);

      const dup = await withSession(JournalEntry.findOne({ entryNumber }).lean(), session);
      if (dup) {
        const err = new Error(`Voucher number ${entryNumber} already exists.`);
        err.statusCode = 409;
        throw err;
      }

      const [doc] = await JournalEntry.create(
        [
          {
            entryNumber,
            voucherType,
            entryDate: req.body.entryDate || new Date(),
            reference: req.body.reference || '',
            narration: req.body.narration || '',
            status,
            company: req.body.company || null,
            ...prepared,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      if (status === 'Posted') {
        await applyPostingSideEffects(doc, req.user._id, session);
      } else {
        await AuditLog.create(
          [
            {
              module: 'accounting',
              action: 'create_draft',
              voucherType,
              voucherId: doc._id,
              voucherNumber: doc.entryNumber,
              details: doc.narration || `Saved ${voucherType} Draft`,
              amount: doc.totalDebit,
              performedBy: req.user._id,
            },
          ],
          session ? { session } : undefined
        );
      }

      return doc;
    });

    return successResponse(
      res,
      201,
      `Voucher ${record.entryNumber} ${status === 'Posted' ? 'posted successfully' : 'saved as Draft'}.`,
      { record }
    );
  } catch (error) {
    next(error);
  }
};

const updateOperationalVoucher = (voucherType) => async (req, res, next) => {
  try {
    const existing = await JournalEntry.findOne({ _id: req.params.id, voucherType });
    if (!existing) return errorResponse(res, 404, 'Voucher not found.');
    if (existing.status !== 'Draft') {
      return errorResponse(res, 409, 'Only Draft vouchers can be edited. Reverse posted vouchers instead.');
    }

    const updated = await runInTransaction(async (session) => {
      const merged = {
        amount: req.body.amount ?? existing.amount,
        bankAccount: req.body.bankAccount ?? existing.bankAccount,
        toBankAccount: req.body.toBankAccount ?? existing.toBankAccount,
        contraType: req.body.contraType ?? existing.contraType,
        partyType: req.body.partyType ?? existing.partyType,
        customer: req.body.customer ?? existing.customer,
        supplier: req.body.supplier ?? existing.supplier,
        partyName: req.body.partyName ?? existing.partyName,
        counterAccount: req.body.counterAccount ?? existing.counterAccount,
        paymentMode: req.body.paymentMode ?? existing.paymentMode,
        reference: req.body.reference ?? existing.reference,
        narration: req.body.narration ?? existing.narration,
        allocatedInvoices: req.body.allocatedInvoices ?? existing.allocatedInvoices,
        allocatedBills: req.body.allocatedBills ?? existing.allocatedBills,
      };
      const prepared = await prepareOperationalVoucher(voucherType, merged, req.user._id, session);
      Object.assign(existing, prepared);
      if (req.body.entryDate !== undefined) existing.entryDate = req.body.entryDate;
      if (req.body.reference !== undefined) existing.reference = req.body.reference;
      if (req.body.narration !== undefined) existing.narration = req.body.narration;
      if (req.body.company !== undefined) existing.company = req.body.company || null;

      await existing.save(session ? { session } : undefined);

      if (req.body.status === 'Posted') {
        await applyPostingSideEffects(existing, req.user._id, session);
      } else {
        await AuditLog.create(
          [
            {
              module: 'accounting',
              action: 'update_draft',
              voucherType,
              voucherId: existing._id,
              voucherNumber: existing.entryNumber,
              details: existing.narration || `Updated ${voucherType} Draft`,
              amount: existing.totalDebit,
              performedBy: req.user._id,
            },
          ],
          session ? { session } : undefined
        );
      }
      return existing;
    });

    return successResponse(res, 200, `Voucher ${updated.entryNumber} updated.`, { record: updated });
  } catch (error) {
    next(error);
  }
};

// ── Post Draft, Cancel Draft, Reverse Posted Entry ────────────────────────────

const postDraftVoucher = async (req, res, next) => {
  try {
    const existing = await JournalEntry.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Voucher not found.');
    if (existing.status === 'Posted') {
      return errorResponse(res, 409, `Voucher ${existing.entryNumber} is already Posted.`);
    }
    if (existing.status !== 'Draft') {
      return errorResponse(res, 409, `Cannot post a ${existing.status} voucher.`);
    }

    const posted = await runInTransaction(async (session) => {
      if (existing.voucherType === 'journal') {
        const calc = await buildAndValidateJournalLines(existing.lines, true, session);
        existing.lines = calc.lines;
        existing.totalDebit = calc.totalDebit;
        existing.totalCredit = calc.totalCredit;
        existing.amount = calc.amount;
      } else {
        const prepared = await prepareOperationalVoucher(
          existing.voucherType,
          existing.toObject(),
          req.user._id,
          session
        );
        Object.assign(existing, prepared);
      }

      await applyPostingSideEffects(existing, req.user._id, session);
      return existing;
    });

    return successResponse(res, 200, `Voucher ${posted.entryNumber} posted to Ledger.`, { record: posted });
  } catch (error) {
    next(error);
  }
};

const cancelDraftVoucher = async (req, res, next) => {
  try {
    const existing = await JournalEntry.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Voucher not found.');
    if (existing.status !== 'Draft') {
      return errorResponse(res, 409, `Only Draft vouchers can be cancelled directly (use Reverse for Posted entries).`);
    }

    existing.status = 'Cancelled';
    existing.reversalReason = req.body?.reason || 'Cancelled while Draft';
    await existing.save();

    await AuditLog.create({
      module: 'accounting',
      action: 'cancel',
      voucherType: existing.voucherType,
      voucherId: existing._id,
      voucherNumber: existing.entryNumber,
      details: existing.reversalReason,
      amount: existing.totalDebit,
      performedBy: req.user._id,
    });

    return successResponse(res, 200, `Draft voucher ${existing.entryNumber} cancelled.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const reversePostedVoucher = async (req, res, next) => {
  try {
    const orig = await JournalEntry.findById(req.params.id);
    if (!orig) return errorResponse(res, 404, 'Voucher not found.');
    if (orig.status === 'Reversed' || orig.reversedByEntryId) {
      return errorResponse(res, 409, `Voucher ${orig.entryNumber} is already reversed (${orig.reversedByEntryNumber}).`);
    }
    if (orig.status !== 'Posted') {
      return errorResponse(res, 409, `Only Posted vouchers can be reversed (current: ${orig.status}).`);
    }
    if (orig.voucherType === 'reversal') {
      return errorResponse(res, 409, 'Reversal entries cannot be reversed again.');
    }

    const reason = (req.body?.reason || `Reversal of ${orig.entryNumber}`).trim();

    const result = await runInTransaction(async (session) => {
      const revNumber = await generateVoucherNumber(VOUCHER_PREFIX.reversal, session);
      const revLines = (orig.lines || []).map((l) => ({
        account: l.account,
        accountCode: l.accountCode,
        accountName: l.accountName,
        bankAccount: l.bankAccount || null,
        partyType: l.partyType || 'none',
        partyId: l.partyId || null,
        partyName: l.partyName || '',
        debit: round2(l.credit),
        credit: round2(l.debit),
        lineNarration: `Reversal: ${l.lineNarration || orig.entryNumber}`,
      }));

      const [revDoc] = await JournalEntry.create(
        [
          {
            entryNumber: revNumber,
            voucherType: 'reversal',
            entryDate: new Date(),
            reference: orig.entryNumber,
            narration: reason,
            status: 'Posted',
            company: orig.company || null,
            lines: revLines,
            totalDebit: orig.totalCredit,
            totalCredit: orig.totalDebit,
            amount: orig.totalDebit,
            partyType: orig.partyType,
            customer: orig.customer || null,
            supplier: orig.supplier || null,
            partyName: orig.partyName || '',
            bankAccount: orig.bankAccount || null,
            bankAccountName: orig.bankAccountName || '',
            toBankAccount: orig.toBankAccount || null,
            toBankAccountName: orig.toBankAccountName || '',
            reversedEntryId: orig._id,
            reversedEntryNumber: orig.entryNumber,
            reversalReason: reason,
            postedAt: new Date(),
            postedBy: req.user._id,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      await postToLedger(revDoc, req.user._id, 'reverse', session);

      // Reverse operational balances safely
      const amt = round2(orig.amount || orig.totalDebit);
      if (orig.voucherType === 'contra') {
        await BankMaster.findByIdAndUpdate(
          orig.bankAccount,
          { $inc: { currentBalance: amt } },
          session ? { session } : undefined
        );
        await BankMaster.findByIdAndUpdate(
          orig.toBankAccount,
          { $inc: { currentBalance: -amt } },
          session ? { session } : undefined
        );
      } else if (orig.voucherType === 'payment') {
        if (orig.bankAccount) {
          await BankMaster.findByIdAndUpdate(
            orig.bankAccount,
            { $inc: { currentBalance: amt } },
            session ? { session } : undefined
          );
        }
        if (orig.partyType === 'supplier' && orig.supplier) {
          await Supplier.findByIdAndUpdate(
            orig.supplier,
            { $inc: { outstandingBalance: amt } },
            session ? { session } : undefined
          );
          for (const alloc of orig.allocatedBills || []) {
            const bill = await withSession(Purchase.findOne({ _id: alloc.purchase, purchaseType: 'bill' }), session);
            if (!bill) continue;
            bill.paidAmount = Math.max(0, round2(Number(bill.paidAmount || 0) - Number(alloc.amountAllocated)));
            bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
            bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : bill.paidAmount > 0 ? 'partially_paid' : 'unpaid';
            await bill.save(session ? { session } : undefined);
          }
          if (orig.linkedSupplierPaymentId) {
            await withSession(SupplierPayment.findByIdAndDelete(orig.linkedSupplierPaymentId), session);
          }
        }
      } else if (orig.voucherType === 'receipt') {
        if (orig.bankAccount) {
          await BankMaster.findByIdAndUpdate(
            orig.bankAccount,
            { $inc: { currentBalance: -amt } },
            session ? { session } : undefined
          );
        }
        if (orig.partyType === 'customer' && orig.customer) {
          for (const alloc of orig.allocatedInvoices || []) {
            const inv = await withSession(Sale.findOne({ _id: alloc.invoice, saleType: 'invoice' }), session);
            if (!inv) continue;
            inv.paidAmount = Math.max(0, round2(Number(inv.paidAmount || 0) - Number(alloc.amountAllocated)));
            inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
            inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : inv.paidAmount > 0 ? 'partially_paid' : 'unpaid';
            await inv.save(session ? { session } : undefined);
          }
          if (orig.linkedCustomerPaymentId) {
            await withSession(CustomerPayment.findByIdAndDelete(orig.linkedCustomerPaymentId), session);
          }
        }
      }

      orig.status = 'Reversed';
      orig.reversedByEntryId = revDoc._id;
      orig.reversedByEntryNumber = revDoc.entryNumber;
      orig.reversalReason = reason;
      await orig.save(session ? { session } : undefined);

      return { original: orig, reversal: revDoc };
    });

    return successResponse(
      res,
      201,
      `Voucher ${orig.entryNumber} reversed via ${result.reversal.entryNumber}.`,
      result
    );
  } catch (error) {
    next(error);
  }
};

// ── 5. Ledger Management & Trial Summary ──────────────────────────────────────

const getAccountLedger = async (req, res, next) => {
  try {
    const { accountId, fromDate, toDate, voucherType, search } = req.query;
    if (!accountId) {
      return errorResponse(res, 400, 'Please select a Ledger Account.');
    }

    const report = await computeAccountLedgerReport({ accountId, fromDate, toDate });
    let entries = report.entries;

    if (voucherType && voucherType !== 'all') {
      entries = entries.filter((e) => e.voucherType === voucherType);
    }
    const q = (search || '').trim().toLowerCase();
    if (q) {
      entries = entries.filter(
        (e) =>
          String(e.entryNumber || '').toLowerCase().includes(q) ||
          String(e.narration || '').toLowerCase().includes(q) ||
          String(e.reference || '').toLowerCase().includes(q) ||
          String(e.partyName || '').toLowerCase().includes(q)
      );
    }

    return successResponse(res, 200, 'Account ledger generated successfully.', {
      ...report,
      entries,
    });
  } catch (error) {
    next(error);
  }
};

const getLedgerSummary = async (req, res, next) => {
  try {
    const { fromDate, toDate } = req.query;
    const accounts = await ChartAccount.find({ isActive: { $ne: false } })
      .select('code name accountType subType openingBalance balanceType')
      .sort({ code: 1, name: 1 })
      .lean();

    const dateFilter = {};
    if (fromDate) {
      const start = new Date(fromDate);
      start.setHours(0, 0, 0, 0);
      dateFilter.$gte = start;
    }
    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.$lte = end;
    }

    const entryFilter = Object.keys(dateFilter).length ? { entryDate: dateFilter } : {};
    const ledgerRows = await LedgerEntry.find(entryFilter).select('account debit credit').lean();

    const agg = new Map();
    for (const r of ledgerRows) {
      const key = String(r.account);
      const cur = agg.get(key) || { debit: 0, credit: 0 };
      cur.debit = round2(cur.debit + Number(r.debit || 0));
      cur.credit = round2(cur.credit + Number(r.credit || 0));
      agg.set(key, cur);
    }

    let grandDebit = 0;
    let grandCredit = 0;
    const rows = accounts.map((a) => {
      const initSigned =
        String(a.balanceType || 'debit').toLowerCase() === 'credit'
          ? -round2(a.openingBalance || 0)
          : round2(a.openingBalance || 0);
      const m = agg.get(String(a._id)) || { debit: 0, credit: 0 };
      const closingSigned = round2(initSigned + m.debit - m.credit);
      grandDebit = round2(grandDebit + m.debit);
      grandCredit = round2(grandCredit + m.credit);

      return {
        _id: a._id,
        code: a.code,
        name: a.name,
        accountType: a.accountType,
        subType: a.subType,
        openingBalance: Math.abs(initSigned),
        openingType: initSigned >= 0 ? 'Dr' : 'Cr',
        totalDebit: m.debit,
        totalCredit: m.credit,
        closingBalance: Math.abs(closingSigned),
        closingType: closingSigned >= 0 ? 'Dr' : 'Cr',
      };
    });

    return successResponse(res, 200, 'Ledger summary retrieved successfully.', {
      accounts: rows,
      totals: { totalDebit: grandDebit, totalCredit: grandCredit },
    });
  } catch (error) {
    next(error);
  }
};

// ── Idempotent Sync of Unlinked Sales Receipts & Purchase Payments ────────────

const syncModuleTransactions = async (req, res, next) => {
  try {
    const result = await runInTransaction(async (session) => {
      const [custPmts, supPmts] = await Promise.all([
        withSession(CustomerPayment.find({}).lean(), session),
        withSession(SupplierPayment.find({}).lean(), session),
      ]);

      const [existingCustLinks, existingSupLinks] = await Promise.all([
        withSession(
          JournalEntry.find({ linkedCustomerPaymentId: { $ne: null } }).select('linkedCustomerPaymentId entryNumber').lean(),
          session
        ),
        withSession(
          JournalEntry.find({ linkedSupplierPaymentId: { $ne: null } }).select('linkedSupplierPaymentId entryNumber').lean(),
          session
        ),
      ]);

      const linkedCustSet = new Set(existingCustLinks.map((d) => String(d.linkedCustomerPaymentId)));
      const linkedSupSet = new Set(existingSupLinks.map((d) => String(d.linkedSupplierPaymentId)));

      let syncedReceipts = 0;
      let syncedPayments = 0;

      const defaultBank = await withSession(
        BankMaster.findOne({ isActive: { $ne: false } }).sort({ isDefault: -1 }).lean(),
        session
      );
      const bankAccCtrl = await ensureControlAccount('BANK', req.user._id, session);
      const recvCtrl = await ensureControlAccount('RECEIVABLE', req.user._id, session);
      const payCtrl = await ensureControlAccount('PAYABLE', req.user._id, session);

      for (const cp of custPmts) {
        if (linkedCustSet.has(String(cp._id))) continue;
        const dupNum = await withSession(
          JournalEntry.findOne({ entryNumber: String(cp.receiptNumber || '').toUpperCase() }).lean(),
          session
        );
        if (dupNum) {
          // If the voucher already exists with the same receiptNumber, link it without duplicating
          await JournalEntry.findByIdAndUpdate(
            dupNum._id,
            { linkedCustomerPaymentId: cp._id },
            session ? { session } : undefined
          );
          continue;
        }

        const amt = round2(cp.amount);
        if (amt <= 0) continue;

        let debitLedger = bankAccCtrl;
        let bankId = cp.bankAccount || defaultBank?._id || null;
        if (cp.bankAccount) {
          const b = await withSession(BankMaster.findById(cp.bankAccount).lean(), session);
          if (b?.ledgerAccount) {
            const la = await withSession(ChartAccount.findById(b.ledgerAccount).lean(), session);
            if (la) debitLedger = la;
          }
        }

        const [doc] = await JournalEntry.create(
          [
            {
              entryNumber: String(cp.receiptNumber || '').toUpperCase(),
              voucherType: 'receipt',
              entryDate: cp.paymentDate || cp.createdAt || new Date(),
              reference: cp.reference || '',
              narration: cp.notes || `Synced customer receipt from ${cp.customerName}`,
              status: 'Posted',
              lines: [
                {
                  account: debitLedger._id,
                  accountCode: debitLedger.code,
                  accountName: debitLedger.name,
                  bankAccount: bankId,
                  partyType: 'none',
                  partyName: cp.depositAccount || debitLedger.name,
                  debit: amt,
                  credit: 0,
                  lineNarration: `Sales receipt ${cp.receiptNumber}`,
                },
                {
                  account: recvCtrl._id,
                  accountCode: recvCtrl.code,
                  accountName: recvCtrl.name,
                  partyType: 'customer',
                  partyId: cp.customer,
                  partyName: cp.customerName,
                  debit: 0,
                  credit: amt,
                  lineNarration: `Receipt from ${cp.customerName}`,
                },
              ],
              totalDebit: amt,
              totalCredit: amt,
              amount: amt,
              partyType: 'customer',
              customer: cp.customer,
              partyName: cp.customerName,
              paymentMode: cp.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              bankAccount: bankId,
              bankAccountName: cp.depositAccount || 'Bank / Cash',
              counterAccount: recvCtrl._id,
              allocatedInvoices: cp.allocatedInvoices || [],
              linkedCustomerPaymentId: cp._id,
              postedAt: new Date(),
              postedBy: req.user._id,
              createdBy: cp.createdBy || req.user._id,
            },
          ],
          session ? { session } : undefined
        );

        await postToLedger(doc, req.user._id, 'post', session);
        syncedReceipts += 1;
      }

      for (const sp of supPmts) {
        if (linkedSupSet.has(String(sp._id))) continue;
        const dupNum = await withSession(
          JournalEntry.findOne({ entryNumber: String(sp.paymentNumber || '').toUpperCase() }).lean(),
          session
        );
        if (dupNum) {
          await JournalEntry.findByIdAndUpdate(
            dupNum._id,
            { linkedSupplierPaymentId: sp._id },
            session ? { session } : undefined
          );
          continue;
        }

        const amt = round2(sp.amount);
        if (amt <= 0) continue;

        let creditLedger = bankAccCtrl;
        let bankId = sp.bankAccountId || defaultBank?._id || null;
        if (sp.bankAccountId) {
          const b = await withSession(BankMaster.findById(sp.bankAccountId).lean(), session);
          if (b?.ledgerAccount) {
            const la = await withSession(ChartAccount.findById(b.ledgerAccount).lean(), session);
            if (la) creditLedger = la;
          }
        }

        const [doc] = await JournalEntry.create(
          [
            {
              entryNumber: String(sp.paymentNumber || '').toUpperCase(),
              voucherType: 'payment',
              entryDate: sp.paymentDate || sp.createdAt || new Date(),
              reference: sp.reference || '',
              narration: sp.notes || `Synced supplier payment to ${sp.supplierName}`,
              status: 'Posted',
              lines: [
                {
                  account: payCtrl._id,
                  accountCode: payCtrl.code,
                  accountName: payCtrl.name,
                  partyType: 'supplier',
                  partyId: sp.supplier,
                  partyName: sp.supplierName,
                  debit: amt,
                  credit: 0,
                  lineNarration: `Payment to ${sp.supplierName}`,
                },
                {
                  account: creditLedger._id,
                  accountCode: creditLedger.code,
                  accountName: creditLedger.name,
                  bankAccount: bankId,
                  partyType: 'none',
                  partyName: sp.bankAccount || creditLedger.name,
                  debit: 0,
                  credit: amt,
                  lineNarration: `Supplier payment ${sp.paymentNumber}`,
                },
              ],
              totalDebit: amt,
              totalCredit: amt,
              amount: amt,
              partyType: 'supplier',
              supplier: sp.supplier,
              partyName: sp.supplierName,
              paymentMode: sp.paymentMode || 'Bank Transfer (NEFT/RTGS)',
              bankAccount: bankId,
              bankAccountName: sp.bankAccount || 'Bank / Cash',
              counterAccount: payCtrl._id,
              allocatedBills: sp.allocatedInvoices || [],
              linkedSupplierPaymentId: sp._id,
              postedAt: new Date(),
              postedBy: req.user._id,
              createdBy: sp.createdBy || req.user._id,
            },
          ],
          session ? { session } : undefined
        );

        await postToLedger(doc, req.user._id, 'post', session);
        syncedPayments += 1;
      }

      return { syncedReceipts, syncedPayments };
    });

    const totalSynced = result.syncedReceipts + result.syncedPayments;
    return successResponse(
      res,
      200,
      totalSynced > 0
        ? `Synced ${result.syncedReceipts} receipt(s) and ${result.syncedPayments} payment(s) into Accounting Ledger.`
        : 'All Sales receipts and Purchase payments are already synced with Accounting.',
      result
    );
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const filter = { module: 'accounting' };
    if (req.query.voucherId) filter.voucherId = req.query.voucherId;
    const logs = await AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Accounting audit logs retrieved.', { logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAccountingLookups,
  listVouchersByType,
  getVoucherById,
  deleteDraftVoucher,
  createJournal,
  updateJournal,
  createOperationalVoucher,
  updateOperationalVoucher,
  postDraftVoucher,
  cancelDraftVoucher,
  reversePostedVoucher,
  getAccountLedger,
  getLedgerSummary,
  syncModuleTransactions,
  getAuditLogs,
};
