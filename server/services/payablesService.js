const Supplier = require('../models/Supplier');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const JournalEntry = require('../models/JournalEntry');
const BankingTransaction = require('../models/BankingTransaction');
const PayableFollowUp = require('../models/PayableFollowUp');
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

const NON_ACTIVE_BILL_STATUSES = ['draft', 'cancelled', 'reversed'];

const toUtcDayStart = (d) => {
  const dt = new Date(d);
  return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
};

/**
 * Compute supplier bill due timing, upcoming / due_today / overdue state, and ageing bucket.
 */
const computeBillDueInfo = (dueDate, billDate, asOfDate = new Date()) => {
  const effDue = dueDate || billDate;
  if (!effDue) {
    return {
      daysUntilDue: 0,
      overdueDays: 0,
      dueBucket: 'due_today',
      dueBucketLabel: 'Due Today',
      ageBucket: 'current',
      ageBucketLabel: 'Current / Not Due',
      isOverdue: false,
      isDueToday: true,
      isUpcoming: false,
    };
  }

  const diffDays = Math.floor((toUtcDayStart(effDue) - toUtcDayStart(asOfDate)) / 86400000);
  const overdueDays = Math.max(0, -diffDays);

  let dueBucket = 'upcoming';
  let dueBucketLabel = 'Upcoming';
  if (diffDays < 0) {
    dueBucket = 'overdue';
    dueBucketLabel = `Overdue (${overdueDays}d)`;
  } else if (diffDays === 0) {
    dueBucket = 'due_today';
    dueBucketLabel = 'Due Today';
  }

  let ageBucket = 'current';
  let ageBucketLabel = 'Current / Not Due';
  if (overdueDays > 90) {
    ageBucket = '90_plus';
    ageBucketLabel = 'Above 90 Days';
  } else if (overdueDays > 60) {
    ageBucket = '61_90';
    ageBucketLabel = '61–90 Days';
  } else if (overdueDays > 30) {
    ageBucket = '31_60';
    ageBucketLabel = '31–60 Days';
  } else if (overdueDays >= 1) {
    ageBucket = '1_30';
    ageBucketLabel = '1–30 Days';
  }

  return {
    daysUntilDue: diffDays,
    overdueDays,
    dueBucket,
    dueBucketLabel,
    ageBucket,
    ageBucketLabel,
    isOverdue: diffDays < 0,
    isDueToday: diffDays === 0,
    isUpcoming: diffDays > 0,
  };
};

/**
 * Normalize Purchase bill payment status label for Payables views.
 */
const normalizeBillPaymentLabel = (bill) => {
  const statusLower = String(bill?.status || '').toLowerCase();
  if (statusLower === 'cancelled') return 'Cancelled';
  if (statusLower === 'reversed') return 'Reversed';

  const bal = Number(bill?.balanceAmount ?? bill?.grandTotal ?? 0);
  const paid = Number(bill?.paidAmount || 0);
  if (bal <= 0 || String(bill?.paymentStatus || '').toLowerCase() === 'paid') return 'Fully Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Pending';
};

const generatePayableFollowUpNumber = async (session = null) => {
  const prefix = 'PFU-2627-';
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(
    PayableFollowUp.find({ followUpNumber: regex }).select('followUpNumber').lean(),
    session
  );
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.followUpNumber || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const logPayablesAudit = async ({
  action,
  voucherType = 'payment',
  voucherId,
  voucherNumber,
  details = '',
  amount = 0,
  userId,
  session = null,
}) => {
  await AuditLog.create(
    [
      {
        module: 'payables',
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
 * Record Supplier Bill Payment atomically across Purchase, Suppliers, Accounting Ledger, and Banking.
 */
const recordSupplierBillPayment = async (payload, userId) =>
  runInTransaction(async (session) => {
    const amount = round2(payload.amount);
    if (!amount || amount <= 0) {
      const err = new Error('Payment amount must be greater than 0.');
      err.statusCode = 400;
      throw err;
    }

    const supplier = await withSession(Supplier.findById(payload.supplier).lean(), session);
    if (!supplier) {
      const err = new Error('Selected supplier was not found in Masters.');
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
        SupplierPayment.findOne({
          supplier: supplier._id,
          amount,
          reference: refTrim,
          paymentDate: { $gte: dayStart, $lte: dayEnd },
        }).lean(),
        session
      );
      if (dup) {
        const err = new Error(
          `Duplicate payment blocked: voucher ${dup.paymentNumber} with reference "${refTrim}" already exists.`
        );
        err.statusCode = 409;
        throw err;
      }
    }

    // Normalize allocated bills from payload (supports allocatedBills or allocatedInvoices alias)
    const rawAllocations = Array.isArray(payload.allocatedBills)
      ? payload.allocatedBills
      : Array.isArray(payload.allocatedInvoices)
        ? payload.allocatedInvoices
        : [];

    const allocatedBills = [];
    if (rawAllocations.length > 0) {
      let totalAlloc = 0;
      for (const alloc of rawAllocations) {
        const allocAmt = round2(alloc.amountAllocated || 0);
        if (allocAmt <= 0) continue;

        const billId = alloc.purchase || alloc.bill;
        const bill = await withSession(Purchase.findOne({ _id: billId, purchaseType: 'bill' }), session);
        if (!bill) {
          const err = new Error('Selected supplier bill was not found.');
          err.statusCode = 404;
          throw err;
        }
        if (NON_ACTIVE_BILL_STATUSES.includes(String(bill.status || '').toLowerCase())) {
          const err = new Error(`Bill ${bill.billNumber} is ${bill.status} and cannot receive payments.`);
          err.statusCode = 409;
          throw err;
        }
        if (String(bill.supplier) !== String(supplier._id)) {
          const err = new Error(`Bill ${bill.billNumber} does not belong to supplier ${supplier.name}.`);
          err.statusCode = 400;
          throw err;
        }

        const pending = round2(bill.balanceAmount ?? bill.grandTotal);
        if (pending <= 0) {
          const err = new Error(`Bill ${bill.billNumber} is already fully paid.`);
          err.statusCode = 409;
          throw err;
        }
        if (allocAmt > pending + 0.01) {
          const err = new Error(
            `Payment amount (₹${allocAmt}) exceeds pending balance (₹${pending}) on bill ${bill.billNumber}.`
          );
          err.statusCode = 400;
          throw err;
        }

        totalAlloc = round2(totalAlloc + allocAmt);
        bill.paidAmount = round2(Number(bill.paidAmount || 0) + allocAmt);
        bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
        bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : 'partially_paid';
        await bill.save(session ? { session } : undefined);

        allocatedBills.push({
          purchase: bill._id,
          billNumber: bill.billNumber,
          amountAllocated: allocAmt,
        });
      }

      if (totalAlloc > amount + 0.01) {
        const err = new Error(
          `Total bill allocations (₹${totalAlloc}) cannot exceed payment amount (₹${amount}).`
        );
        err.statusCode = 400;
        throw err;
      }
      if (allocatedBills.length > 0 && amount > totalAlloc + 0.01) {
        const err = new Error(
          `Payment amount (₹${amount}) exceeds total allocated bill amount (₹${totalAlloc}). Overpayments above bill pending balances are not permitted.`
        );
        err.statusCode = 400;
        throw err;
      }
    } else {
      // Unallocated lump-sum payment: do not allow exceeding total supplier open bills + opening payable
      const openBills = await withSession(
        Purchase.find({
          purchaseType: 'bill',
          supplier: supplier._id,
          status: { $nin: NON_ACTIVE_BILL_STATUSES },
          balanceAmount: { $gt: 0 },
        })
          .select('balanceAmount')
          .lean(),
        session
      );
      const billPendingTotal = round2(openBills.reduce((s, b) => s + Number(b.balanceAmount || 0), 0));
      const openingPayable = supplier.balanceType === 'payable' ? round2(supplier.openingBalance || 0) : 0;
      const maxPayable = Math.max(billPendingTotal, round2(supplier.outstandingBalance || 0), openingPayable);
      if (amount > maxPayable + 0.01) {
        const err = new Error(
          `Payment amount (₹${amount}) exceeds supplier ${supplier.name} outstanding balance (₹${maxPayable}).`
        );
        err.statusCode = 400;
        throw err;
      }
    }

    // Resolve Bank / Cash Master & ChartAccount ledgers
    const chosenBankId = payload.bankAccountId || payload.bankAccount || null;
    let bankDoc = null;
    let creditLedger = null;
    let bankLabel = payload.bankAccountLabel || payload.paymentMode || 'Cash in Hand';

    if (chosenBankId && /^[0-9a-fA-F]{24}$/.test(String(chosenBankId))) {
      const resolved = await resolveBankAndLedger(chosenBankId, userId, session);
      bankDoc = resolved.bank;
      creditLedger = resolved.ledgerAcc;
      bankLabel = bankDoc.accountName;
      await BankMaster.findByIdAndUpdate(
        bankDoc._id,
        { $inc: { currentBalance: -amount } },
        session ? { session } : undefined
      );
    } else {
      creditLedger = await ensureControlAccount('CASH', userId, session);
    }

    let debitLedger = null;
    if (supplier.ledgerAccount) {
      debitLedger = await withSession(ChartAccount.findById(supplier.ledgerAccount).lean(), session);
    }
    if (!debitLedger) {
      debitLedger = await ensureControlAccount('PAYABLE', userId, session);
    }

    await Supplier.findByIdAndUpdate(
      supplier._id,
      { $inc: { outstandingBalance: -amount } },
      session ? { session } : undefined
    );

    const paymentNumber = await generateVoucherNumber('PMT-2627-', session);

    const [paymentDoc] = await SupplierPayment.create(
      [
        {
          paymentNumber,
          supplier: supplier._id,
          supplierName: supplier.name,
          paymentDate,
          amount,
          paymentMode: payload.paymentMode || (bankDoc?.accountKind === 'cash' ? 'Cash' : 'Bank Transfer (NEFT/RTGS)'),
          reference: refTrim,
          bankAccount: bankLabel,
          bankAccountId: bankDoc?._id || null,
          allocatedInvoices: allocatedBills,
          notes: payload.notes || `Supplier payment to ${supplier.name}`,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );

    // Post synced double-entry Payment in Accounting Ledger: Debit Accounts Payable / Supplier, Credit Bank/Cash
    const [jrnDoc] = await JournalEntry.create(
      [
        {
          entryNumber: paymentNumber,
          voucherType: 'payment',
          entryDate: paymentDate,
          reference: refTrim || paymentNumber,
          narration: payload.notes || `Payables payment to ${supplier.name}`,
          status: 'Posted',
          lines: [
            {
              account: debitLedger._id,
              accountCode: debitLedger.code,
              accountName: debitLedger.name,
              partyType: 'supplier',
              partyId: supplier._id,
              partyName: supplier.name,
              debit: amount,
              credit: 0,
              lineNarration: `Payment ${paymentNumber} (${supplier.name})`,
            },
            {
              account: creditLedger._id,
              accountCode: creditLedger.code,
              accountName: creditLedger.name,
              bankAccount: bankDoc?._id || null,
              partyType: 'none',
              partyName: bankLabel,
              debit: 0,
              credit: amount,
              lineNarration: `${paymentDoc.paymentMode} from ${bankLabel}`,
            },
          ],
          totalDebit: amount,
          totalCredit: amount,
          amount,
          partyType: 'supplier',
          supplier: supplier._id,
          partyName: supplier.name,
          paymentMode: paymentDoc.paymentMode,
          bankAccount: bankDoc?._id || null,
          bankAccountName: bankLabel,
          counterAccount: debitLedger._id,
          allocatedBills,
          linkedSupplierPaymentId: paymentDoc._id,
          postedAt: new Date(),
          postedBy: userId,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );
    await postToLedger(jrnDoc, userId, 'post', session);

    // Post synced BankingTransaction if paid from a BankMaster account
    if (bankDoc) {
      const bnkNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BNK-2627-', session);
      await BankingTransaction.create(
        [
          {
            transactionNumber: bnkNumber,
            transactionDate: paymentDate,
            type: 'payment',
            account: bankDoc._id,
            accountName: bankDoc.accountName,
            amount,
            partyType: 'supplier',
            supplier: supplier._id,
            partyName: supplier.name,
            counterAccount: debitLedger._id,
            paymentMode: paymentDoc.paymentMode,
            referenceNumber: refTrim || paymentNumber,
            category: 'Supplier Payment',
            description: payload.notes || `Payment ${paymentNumber} to ${supplier.name}`,
            status: 'Posted',
            reconciliationStatus: 'unreconciled',
            linkedJournalEntryId: jrnDoc._id,
            linkedJournalEntryNumber: jrnDoc.entryNumber,
            linkedSupplierPaymentId: paymentDoc._id,
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
    }

    await logPayablesAudit({
      action: 'pay',
      voucherType: 'payment',
      voucherId: paymentDoc._id,
      voucherNumber: paymentNumber,
      details: `Paid ₹${amount} to ${supplier.name} (${allocatedBills.length} bill(s) allocated)`,
      amount,
      userId,
      session,
    });

    return { payment: paymentDoc, journal: jrnDoc };
  });

/**
 * Reverse a supplier payment voucher across Purchase, Suppliers, Accounting, and Banking.
 */
const reverseSupplierBillPayment = async (paymentId, reason, userId) =>
  runInTransaction(async (session) => {
    const payment = await withSession(SupplierPayment.findById(paymentId), session);
    if (!payment) {
      const err = new Error('Supplier payment voucher not found.');
      err.statusCode = 404;
      throw err;
    }

    const linkedBankTxn = await withSession(
      BankingTransaction.findOne({ linkedSupplierPaymentId: payment._id }),
      session
    );
    if (linkedBankTxn && linkedBankTxn.reconciliationStatus === 'reconciled') {
      const err = new Error('Cannot reverse a payment that is already Bank Reconciled.');
      err.statusCode = 409;
      throw err;
    }

    // Restore bill balances
    for (const alloc of payment.allocatedInvoices || []) {
      const bill = await withSession(Purchase.findOne({ _id: alloc.purchase, purchaseType: 'bill' }), session);
      if (!bill) continue;
      bill.paidAmount = Math.max(0, round2(Number(bill.paidAmount || 0) - Number(alloc.amountAllocated || 0)));
      bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
      bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : bill.paidAmount > 0 ? 'partially_paid' : 'unpaid';
      await bill.save(session ? { session } : undefined);
    }

    // Restore Supplier outstanding balance & BankMaster balance
    await Supplier.findByIdAndUpdate(
      payment.supplier,
      { $inc: { outstandingBalance: round2(payment.amount) } },
      session ? { session } : undefined
    );

    if (payment.bankAccountId) {
      await BankMaster.findByIdAndUpdate(
        payment.bankAccountId,
        { $inc: { currentBalance: round2(payment.amount) } },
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
        $or: [{ linkedSupplierPaymentId: payment._id }, { entryNumber: payment.paymentNumber }],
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
        lineNarration: `Reversal of ${payment.paymentNumber}`,
      }));
      const [revDoc] = await JournalEntry.create(
        [
          {
            entryNumber: revNumber,
            voucherType: 'reversal',
            entryDate: new Date(),
            reference: origJrn.entryNumber,
            narration: reason || `Reversal of ${payment.paymentNumber}`,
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
      origJrn.linkedSupplierPaymentId = null;
      await origJrn.save(session ? { session } : undefined);
    }

    await SupplierPayment.findByIdAndDelete(payment._id, session ? { session } : undefined);

    await logPayablesAudit({
      action: 'reverse',
      voucherType: 'payment',
      voucherId: payment._id,
      voucherNumber: payment.paymentNumber,
      details: reason || `Reversed supplier payment ${payment.paymentNumber}`,
      amount: payment.amount,
      userId,
      session,
    });

    return payment;
  });

module.exports = {
  NON_ACTIVE_BILL_STATUSES,
  round2,
  computeBillDueInfo,
  normalizeBillPaymentLabel,
  generatePayableFollowUpNumber,
  logPayablesAudit,
  recordSupplierBillPayment,
  reverseSupplierBillPayment,
};
