const Customer = require('../models/Customer');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const JournalEntry = require('../models/JournalEntry');
const BankingTransaction = require('../models/BankingTransaction');
const CollectionFollowUp = require('../models/CollectionFollowUp');
const AuditLog = require('../models/AuditLog');
const { round2 } = require('./salesCalculator');
const {
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  resolveBankAndLedger,
  postToLedger,
} = require('./accountingService');
const { generateBankingNumber } = require('./bankingService');

const AGEING_BUCKETS = [
  { key: 'current', label: 'Current / Not Due' },
  { key: '1_30', label: '1–30 Days' },
  { key: '31_60', label: '31–60 Days' },
  { key: '61_90', label: '61–90 Days' },
  { key: '90_plus', label: 'Above 90 Days' },
];

const toUtcDayStart = (d) => {
  const dt = new Date(d);
  return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
};

/**
 * Compute overdue days and ageing bucket from invoice due date (or invoiceDate if dueDate missing).
 */
const computeOverdueInfo = (dueDate, invoiceDate, asOfDate = new Date()) => {
  const effDue = dueDate || invoiceDate;
  if (!effDue) {
    return { overdueDays: 0, bucket: 'current', bucketLabel: 'Current / Not Due', isOverdue: false };
  }

  const diffDays = Math.floor((toUtcDayStart(asOfDate) - toUtcDayStart(effDue)) / 86400000);
  const overdueDays = Math.max(0, diffDays);

  let bucket = 'current';
  let bucketLabel = 'Current / Not Due';
  if (overdueDays > 90) {
    bucket = '90_plus';
    bucketLabel = 'Above 90 Days';
  } else if (overdueDays > 60) {
    bucket = '61_90';
    bucketLabel = '61–90 Days';
  } else if (overdueDays > 30) {
    bucket = '31_60';
    bucketLabel = '31–60 Days';
  } else if (overdueDays >= 1) {
    bucket = '1_30';
    bucketLabel = '1–30 Days';
  }

  return {
    overdueDays,
    bucket,
    bucketLabel,
    isOverdue: overdueDays > 0,
  };
};

const generateFollowUpNumber = async (session = null) => {
  const prefix = 'FU-2627-';
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(
    CollectionFollowUp.find({ followUpNumber: regex }).select('followUpNumber').lean(),
    session
  );
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.followUpNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const logReceivablesAudit = async ({ action, voucherType = 'collection', voucherId, voucherNumber, details = '', amount = 0, userId, session = null }) => {
  await AuditLog.create(
    [
      {
        module: 'receivables',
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

/**
 * Normalize Customer invoice payment status label consistently with Sales.
 */
const normalizeInvoicePaymentLabel = (inv) => {
  const bal = Number(inv.balanceAmount ?? inv.grandTotal ?? 0);
  const paid = Number(inv.paidAmount || 0);
  if (bal <= 0 || String(inv.paymentStatus || '').toLowerCase() === 'paid') return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Unpaid';
};

/**
 * Record Customer Payment Collection atomically across Sales, Accounting, and Banking.
 */
const recordCustomerCollection = async (payload, userId) =>
  runInTransaction(async (session) => {
    const amount = round2(payload.amount);
    if (!amount || amount <= 0) {
      const err = new Error('Collection amount must be greater than 0.');
      err.statusCode = 400;
      throw err;
    }

    const customer = await withSession(Customer.findById(payload.customer).lean(), session);
    if (!customer) {
      const err = new Error('Selected customer was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }

    const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date();
    const refTrim = String(payload.reference || '').trim();

    if (refTrim) {
      const dayStart = new Date(paymentDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(paymentDate);
      dayEnd.setHours(23, 59, 59, 999);
      const dup = await withSession(
        CustomerPayment.findOne({
          customer: customer._id,
          amount,
          reference: refTrim,
          paymentDate: { $gte: dayStart, $lte: dayEnd },
        }).lean(),
        session
      );
      if (dup) {
        const err = new Error(
          `Duplicate payment blocked: receipt ${dup.receiptNumber} with reference "${refTrim}" already exists.`
        );
        err.statusCode = 409;
        throw err;
      }
    }

    // Validate & apply allocations to Sales Invoices
    const allocatedInvoices = [];
    if (Array.isArray(payload.allocatedInvoices) && payload.allocatedInvoices.length > 0) {
      let totalAlloc = 0;
      for (const alloc of payload.allocatedInvoices) {
        const allocAmt = round2(alloc.amountAllocated || 0);
        if (allocAmt <= 0) continue;

        const inv = await withSession(Sale.findOne({ _id: alloc.invoice, saleType: 'invoice' }), session);
        if (!inv) {
          const err = new Error('Selected sales invoice was not found.');
          err.statusCode = 404;
          throw err;
        }
        if (String(inv.customer) !== String(customer._id)) {
          const err = new Error(`Invoice ${inv.invoiceNumber} does not belong to customer ${customer.name}.`);
          err.statusCode = 400;
          throw err;
        }
        const pending = round2(inv.balanceAmount ?? inv.grandTotal);
        if (pending <= 0) {
          const err = new Error(`Invoice ${inv.invoiceNumber} is already fully paid.`);
          err.statusCode = 409;
          throw err;
        }
        if (allocAmt > pending + 0.01) {
          const err = new Error(
            `Collection amount (₹${allocAmt}) exceeds pending balance (₹${pending}) on invoice ${inv.invoiceNumber}.`
          );
          err.statusCode = 400;
          throw err;
        }

        totalAlloc = round2(totalAlloc + allocAmt);
        inv.paidAmount = round2(Number(inv.paidAmount || 0) + allocAmt);
        inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
        inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : 'partially_paid';
        await inv.save(session ? { session } : undefined);

        allocatedInvoices.push({
          invoice: inv._id,
          invoiceNumber: inv.invoiceNumber,
          amountAllocated: allocAmt,
        });
      }

      if (totalAlloc > amount + 0.01) {
        const err = new Error(
          `Total invoice allocations (₹${totalAlloc}) cannot exceed collection amount (₹${amount}).`
        );
        err.statusCode = 400;
        throw err;
      }
    }

    // Resolve Bank / Cash Master & ChartAccount ledgers
    let bankDoc = null;
    let debitLedger = null;
    let depositLabel = payload.depositAccount || 'Cash in Hand';

    if (payload.bankAccount) {
      const resolved = await resolveBankAndLedger(payload.bankAccount, userId, session);
      bankDoc = resolved.bank;
      debitLedger = resolved.ledgerAcc;
      depositLabel = bankDoc.accountName;
      await BankMaster.findByIdAndUpdate(
        bankDoc._id,
        { $inc: { currentBalance: amount } },
        session ? { session } : undefined
      );
    } else {
      debitLedger = await ensureControlAccount('CASH', userId, session);
    }

    let creditLedger = null;
    if (customer.ledgerAccount) {
      creditLedger = await withSession(ChartAccount.findById(customer.ledgerAccount).lean(), session);
    }
    if (!creditLedger) {
      creditLedger = await ensureControlAccount('RECEIVABLE', userId, session);
    }

    const receiptNumber = await generateVoucherNumber('RCPT-2627-', session);

    const [paymentDoc] = await CustomerPayment.create(
      [
        {
          receiptNumber,
          customer: customer._id,
          customerName: customer.name,
          paymentDate,
          amount,
          paymentMode: payload.paymentMode || (bankDoc?.accountKind === 'cash' ? 'Cash' : 'Bank Transfer (NEFT/RTGS)'),
          reference: refTrim,
          bankAccount: bankDoc?._id || null,
          depositAccount: depositLabel,
          allocatedInvoices,
          notes: payload.notes || `Collection from ${customer.name}`,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );

    // Post synced double-entry Receipt in Accounting Ledger
    const [jrnDoc] = await JournalEntry.create(
      [
        {
          entryNumber: receiptNumber,
          voucherType: 'receipt',
          entryDate: paymentDate,
          reference: refTrim || receiptNumber,
          narration: payload.notes || `Receivables collection from ${customer.name}`,
          status: 'Posted',
          lines: [
            {
              account: debitLedger._id,
              accountCode: debitLedger.code,
              accountName: debitLedger.name,
              bankAccount: bankDoc?._id || null,
              partyType: 'none',
              partyName: depositLabel,
              debit: amount,
              credit: 0,
              lineNarration: `${paymentDoc.paymentMode} into ${depositLabel}`,
            },
            {
              account: creditLedger._id,
              accountCode: creditLedger.code,
              accountName: creditLedger.name,
              partyType: 'customer',
              partyId: customer._id,
              partyName: customer.name,
              debit: 0,
              credit: amount,
              lineNarration: `Collection ${receiptNumber} (${customer.name})`,
            },
          ],
          totalDebit: amount,
          totalCredit: amount,
          amount,
          partyType: 'customer',
          customer: customer._id,
          partyName: customer.name,
          paymentMode: paymentDoc.paymentMode,
          bankAccount: bankDoc?._id || null,
          bankAccountName: depositLabel,
          counterAccount: creditLedger._id,
          allocatedInvoices,
          linkedCustomerPaymentId: paymentDoc._id,
          postedAt: new Date(),
          postedBy: userId,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );
    await postToLedger(jrnDoc, userId, 'post', session);

    // Post synced BankingTransaction if deposited to a BankMaster account
    if (bankDoc) {
      const bnkNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
      await BankingTransaction.create(
        [
          {
            transactionNumber: bnkNumber,
            transactionDate: paymentDate,
            type: 'receipt',
            account: bankDoc._id,
            accountName: bankDoc.accountName,
            amount,
            partyType: 'customer',
            customer: customer._id,
            partyName: customer.name,
            counterAccount: creditLedger._id,
            paymentMode: paymentDoc.paymentMode,
            referenceNumber: refTrim || receiptNumber,
            category: 'Customer Collection',
            description: payload.notes || `Collection ${receiptNumber}`,
            status: 'Posted',
            reconciliationStatus: 'unreconciled',
            linkedJournalEntryId: jrnDoc._id,
            linkedJournalEntryNumber: jrnDoc.entryNumber,
            linkedCustomerPaymentId: paymentDoc._id,
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
    }

    await logReceivablesAudit({
      action: 'collect',
      voucherType: 'receipt',
      voucherId: paymentDoc._id,
      voucherNumber: receiptNumber,
      details: `Collected ₹${amount} from ${customer.name} (${allocatedInvoices.length} invoice(s) allocated)`,
      amount,
      userId,
      session,
    });

    return { payment: paymentDoc, journal: jrnDoc };
  });

/**
 * Reverse a customer collection receipt across Sales, Accounting, and Banking.
 */
const reverseCustomerCollection = async (paymentId, reason, userId) =>
  runInTransaction(async (session) => {
    const payment = await withSession(CustomerPayment.findById(paymentId), session);
    if (!payment) {
      const err = new Error('Collection receipt not found.');
      err.statusCode = 404;
      throw err;
    }

    const linkedBankTxn = await withSession(
      BankingTransaction.findOne({ linkedCustomerPaymentId: payment._id }),
      session
    );
    if (linkedBankTxn && linkedBankTxn.reconciliationStatus === 'reconciled') {
      const err = new Error('Cannot reverse a receipt that is already Bank Reconciled.');
      err.statusCode = 409;
      throw err;
    }

    // Restore invoice balances
    for (const alloc of payment.allocatedInvoices || []) {
      const inv = await withSession(Sale.findOne({ _id: alloc.invoice, saleType: 'invoice' }), session);
      if (!inv) continue;
      inv.paidAmount = Math.max(0, round2(Number(inv.paidAmount || 0) - Number(alloc.amountAllocated || 0)));
      inv.balanceAmount = Math.max(0, round2(Number(inv.grandTotal || 0) - inv.paidAmount));
      inv.paymentStatus = inv.balanceAmount <= 0 ? 'paid' : inv.paidAmount > 0 ? 'partially_paid' : 'unpaid';
      await inv.save(session ? { session } : undefined);
    }

    // Reverse BankMaster balance
    if (payment.bankAccount) {
      await BankMaster.findByIdAndUpdate(
        payment.bankAccount,
        { $inc: { currentBalance: -round2(payment.amount) } },
        session ? { session } : undefined
      );
    }

    // Mark BankingTransaction Reversed
    if (linkedBankTxn && linkedBankTxn.status !== 'Reversed') {
      linkedBankTxn.status = 'Reversed';
      await linkedBankTxn.save(session ? { session } : undefined);
    }

    // Create Reversal JournalEntry if linked Accounting Journal exists
    const origJrn = await withSession(
      JournalEntry.findOne({
        $or: [{ linkedCustomerPaymentId: payment._id }, { entryNumber: payment.receiptNumber }],
        status: 'Posted',
      }),
      session
    );
    if (origJrn) {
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
        lineNarration: `Reversal of ${payment.receiptNumber}`,
      }));
      const [revDoc] = await JournalEntry.create(
        [
          {
            entryNumber: revNumber,
            voucherType: 'reversal',
            entryDate: new Date(),
            reference: origJrn.entryNumber,
            narration: reason || `Reversal of ${payment.receiptNumber}`,
            status: 'Posted',
            lines: revLines,
            totalDebit: origJrn.totalCredit,
            totalCredit: origJrn.totalDebit,
            amount: origJrn.totalDebit,
            reversedEntryId: origJrn._id,
            reversedEntryNumber: origJrn.entryNumber,
            postedAt: new Date(),
            postedBy: userId,
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
      await postToLedger(revDoc, userId, 'reverse', session);

      origJrn.status = 'Reversed';
      origJrn.reversedByEntryId = revDoc._id;
      origJrn.reversedByEntryNumber = revDoc.entryNumber;
      origJrn.linkedCustomerPaymentId = null;
      await origJrn.save(session ? { session } : undefined);
    }

    await CustomerPayment.findByIdAndDelete(payment._id, session ? { session } : undefined);

    await logReceivablesAudit({
      action: 'reverse',
      voucherType: 'receipt',
      voucherId: payment._id,
      voucherNumber: payment.receiptNumber,
      details: reason || `Reversed collection ${payment.receiptNumber}`,
      amount: payment.amount,
      userId,
      session,
    });

    return payment;
  });

module.exports = {
  AGEING_BUCKETS,
  round2,
  computeOverdueInfo,
  generateFollowUpNumber,
  logReceivablesAudit,
  normalizeInvoicePaymentLabel,
  recordCustomerCollection,
  reverseCustomerCollection,
};
