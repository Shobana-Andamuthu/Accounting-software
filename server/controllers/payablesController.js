const Supplier = require('../models/Supplier');
const BankMaster = require('../models/BankMaster');
const ChartAccount = require('../models/ChartAccount');
const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const PayableFollowUp = require('../models/PayableFollowUp');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  NON_ACTIVE_BILL_STATUSES,
  round2,
  computeBillDueInfo,
  normalizeBillPaymentLabel,
  generatePayableFollowUpNumber,
  logPayablesAudit,
  recordSupplierBillPayment,
  reverseSupplierBillPayment,
} = require('../services/payablesService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Shared Lookups ────────────────────────────────────────────────────────────

const getPayablesLookups = async (req, res, next) => {
  try {
    const [suppliers, banks, accounts, openBills] = await Promise.all([
      Supplier.find({})
        .select('supplierCode name contactPerson phone email gstin creditLimit openingBalance outstandingBalance balanceType paymentTermsDays ledgerAccount isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind bankName accountNumber currentBalance isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      ChartAccount.find({ isActive: { $ne: false } })
        .select('code name accountType')
        .sort({ code: 1 })
        .lean(),
      Purchase.find({
        purchaseType: 'bill',
        status: { $nin: NON_ACTIVE_BILL_STATUSES },
        balanceAmount: { $gt: 0 },
      })
        .select('billNumber vendorInvoiceNo supplier supplierName billDate dueDate grandTotal paidAmount balanceAmount paymentStatus status')
        .sort({ dueDate: 1, billDate: 1 })
        .lean(),
    ]);

    return successResponse(res, 200, 'Payables lookups retrieved successfully.', {
      suppliers: suppliers.map((s) => ({ ...s, isActive: s.isActive !== false })),
      banks: banks.map((b) => ({ ...b, accountKind: b.accountKind || b.accountType || 'bank' })),
      accounts,
      openBills,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Supplier Outstanding ───────────────────────────────────────────────────

const getSupplierOutstanding = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim().toLowerCase();
    const filterStatus = req.query.status || req.query.filter || 'all';
    const supplierFilterId = req.query.supplierId && req.query.supplierId !== 'all' ? req.query.supplierId : null;
    const asOfDate = req.query.asOfDate ? new Date(req.query.asOfDate) : new Date();

    const billQuery = {
      purchaseType: 'bill',
      status: { $nin: NON_ACTIVE_BILL_STATUSES },
    };
    if (supplierFilterId) billQuery.supplier = supplierFilterId;
    if (req.query.fromDate || req.query.toDate) {
      billQuery.billDate = {};
      if (req.query.fromDate) billQuery.billDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        billQuery.billDate.$lte = end;
      }
    }

    const supQuery = supplierFilterId ? { _id: supplierFilterId } : {};

    const [suppliers, bills, payments, followUps] = await Promise.all([
      Supplier.find(supQuery)
        .select('supplierCode name contactPerson phone email gstin billingAddress creditLimit openingBalance outstandingBalance balanceType paymentTermsDays isActive')
        .sort({ name: 1 })
        .lean(),
      Purchase.find(billQuery)
        .select('billNumber vendorInvoiceNo supplier supplierName billDate dueDate grandTotal paidAmount balanceAmount paymentStatus status')
        .lean(),
      SupplierPayment.find({}).select('supplier amount allocatedInvoices').lean(),
      PayableFollowUp.find({ status: { $in: ['Scheduled', 'Reminded', 'Promised', 'Escalated'] } })
        .select('supplier nextReminderDate followUpDate')
        .lean(),
    ]);

    const billsBySup = new Map();
    for (const b of bills) {
      const sid = String(b.supplier);
      if (!billsBySup.has(sid)) billsBySup.set(sid, []);
      billsBySup.get(sid).push(b);
    }

    const unallocBySup = new Map();
    for (const p of payments) {
      const sid = String(p.supplier);
      const allocated = (p.allocatedInvoices || []).reduce((sum, a) => sum + Number(a.amountAllocated || 0), 0);
      const unalloc = Math.max(0, round2(Number(p.amount || 0) - allocated));
      unallocBySup.set(sid, round2((unallocBySup.get(sid) || 0) + unalloc));
    }

    const nextFollowBySup = new Map();
    for (const f of followUps) {
      const sid = String(f.supplier);
      const dt = f.nextReminderDate || f.followUpDate;
      if (!dt) continue;
      if (!nextFollowBySup.has(sid) || new Date(dt) < new Date(nextFollowBySup.get(sid))) {
        nextFollowBySup.set(sid, dt);
      }
    }

    let summaryTotalBilled = 0;
    let summaryTotalPaid = 0;
    let summaryTotalOutstanding = 0;
    let summaryOpeningPayable = 0;
    let unpaidBillCount = 0;
    let partiallyPaidBillCount = 0;
    let paidBillCount = 0;
    let overdueBillCount = 0;
    let overdueAmountTotal = 0;
    let dueTodayAmountTotal = 0;
    let upcomingAmountTotal = 0;

    let rows = suppliers.map((s) => {
      const sid = String(s._id);
      const supBills = billsBySup.get(sid) || [];

      let totalBilled = 0;
      let totalPaid = 0;
      let billOutstanding = 0;
      let overdueAmount = 0;
      let dueTodayAmount = 0;
      let upcomingAmount = 0;
      let openBills = 0;
      let supOverdueBills = 0;
      let supPartialBills = 0;
      let supPendingBills = 0;
      let maxOverdueDays = 0;

      for (const b of supBills) {
        const gt = round2(b.grandTotal);
        const paid = round2(b.paidAmount);
        const bal = Math.max(0, round2(b.balanceAmount ?? gt - paid));

        totalBilled = round2(totalBilled + gt);
        totalPaid = round2(totalPaid + paid);
        billOutstanding = round2(billOutstanding + bal);

        const label = normalizeBillPaymentLabel(b);
        if (label === 'Fully Paid') {
          paidBillCount += 1;
        } else if (label === 'Partially Paid') {
          partiallyPaidBillCount += 1;
          supPartialBills += 1;
        } else {
          unpaidBillCount += 1;
          supPendingBills += 1;
        }

        if (bal > 0) {
          openBills += 1;
          const due = computeBillDueInfo(b.dueDate, b.billDate, asOfDate);
          if (due.isOverdue) {
            overdueAmount = round2(overdueAmount + bal);
            overdueAmountTotal = round2(overdueAmountTotal + bal);
            supOverdueBills += 1;
            overdueBillCount += 1;
            if (due.overdueDays > maxOverdueDays) maxOverdueDays = due.overdueDays;
          } else if (due.isDueToday) {
            dueTodayAmount = round2(dueTodayAmount + bal);
            dueTodayAmountTotal = round2(dueTodayAmountTotal + bal);
          } else {
            upcomingAmount = round2(upcomingAmount + bal);
            upcomingAmountTotal = round2(upcomingAmountTotal + bal);
          }
        }
      }

      const openingPayable = s.balanceType === 'payable' ? round2(s.openingBalance) : 0;
      const unallocatedPayments = unallocBySup.get(sid) || 0;
      const netOutstanding = Math.max(0, round2(billOutstanding + openingPayable - unallocatedPayments));
      const creditLimit = round2(s.creditLimit);
      const utilizationPct = creditLimit > 0 ? Math.min(999, Math.round((netOutstanding / creditLimit) * 100)) : 0;

      let statusLabel = 'Settled';
      if (overdueAmount > 0) statusLabel = 'Overdue';
      else if (dueTodayAmount > 0) statusLabel = 'Due Today';
      else if (supPartialBills > 0) statusLabel = 'Partially Paid';
      else if (netOutstanding > 0) statusLabel = 'Pending';

      summaryTotalBilled = round2(summaryTotalBilled + totalBilled);
      summaryTotalPaid = round2(summaryTotalPaid + totalPaid);
      summaryTotalOutstanding = round2(summaryTotalOutstanding + netOutstanding);
      summaryOpeningPayable = round2(summaryOpeningPayable + openingPayable);

      return {
        _id: s._id,
        supplierCode: s.supplierCode || '',
        name: s.name,
        contactPerson: s.contactPerson || '',
        phone: s.phone || '',
        email: s.email || '',
        gstin: s.gstin || '',
        city: s.billingAddress?.city || '',
        state: s.billingAddress?.state || '',
        paymentTermsDays: Number(s.paymentTermsDays || 30),
        creditLimit,
        openingPayable,
        unallocatedPayments,
        totalBills: supBills.length,
        openBills,
        pendingBills: supPendingBills,
        partiallyPaidBills: supPartialBills,
        overdueBills: supOverdueBills,
        totalBilled,
        totalPaid,
        billOutstanding,
        netOutstanding,
        overdueAmount,
        dueTodayAmount,
        upcomingAmount,
        maxOverdueDays,
        utilizationPct,
        statusLabel,
        nextFollowUpDate: nextFollowBySup.get(sid) || null,
        billNumbers: supBills.map((b) => b.billNumber),
        isActive: s.isActive !== false,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          String(r.name || '').toLowerCase().includes(search) ||
          String(r.supplierCode || '').toLowerCase().includes(search) ||
          String(r.phone || '').toLowerCase().includes(search) ||
          String(r.gstin || '').toLowerCase().includes(search) ||
          (r.billNumbers || []).some((bn) => String(bn).toLowerCase().includes(search))
      );
    }

    if (filterStatus !== 'all') {
      if (filterStatus === 'with_due') rows = rows.filter((r) => r.netOutstanding > 0);
      else if (filterStatus === 'Overdue') rows = rows.filter((r) => r.overdueAmount > 0);
      else if (filterStatus === 'Due Today') rows = rows.filter((r) => r.dueTodayAmount > 0);
      else if (filterStatus === 'Partially Paid') rows = rows.filter((r) => r.partiallyPaidBills > 0);
      else if (filterStatus === 'Pending') rows = rows.filter((r) => r.netOutstanding > 0);
      else if (filterStatus === 'Fully Paid') rows = rows.filter((r) => r.netOutstanding <= 0 && r.totalBills > 0);
    }

    const dir = req.query.sortOrder === 'asc' ? 1 : -1;
    switch (req.query.sortBy) {
      case 'overdue':
        rows.sort((a, b) => (a.overdueAmount - b.overdueAmount) * dir);
        break;
      case 'billed':
        rows.sort((a, b) => (a.totalBilled - b.totalBilled) * dir);
        break;
      case 'name':
        rows.sort((a, b) => a.name.localeCompare(b.name) * (req.query.sortOrder === 'desc' ? -1 : 1));
        break;
      default:
        rows.sort((a, b) => (a.netOutstanding - b.netOutstanding) * dir || a.name.localeCompare(b.name));
    }

    const total = rows.length;
    return successResponse(res, 200, 'Supplier outstanding retrieved successfully.', {
      records: rows.slice(skip, skip + limit),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        totalSuppliers: suppliers.length,
        totalBilled: summaryTotalBilled,
        totalPaid: summaryTotalPaid,
        totalOutstanding: summaryTotalOutstanding,
        openingPayable: summaryOpeningPayable,
        unpaidBillCount,
        partiallyPaidBillCount,
        paidBillCount,
        overdueBillCount,
        overdueAmount: overdueAmountTotal,
        dueTodayAmount: dueTodayAmountTotal,
        upcomingAmount: upcomingAmountTotal,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getSupplierPayablesHistory = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id).lean();
    if (!supplier) return errorResponse(res, 404, 'Supplier not found in Masters.');

    const [billsRaw, payments, followUps] = await Promise.all([
      Purchase.find({
        purchaseType: 'bill',
        supplier: supplier._id,
        status: { $nin: NON_ACTIVE_BILL_STATUSES },
      })
        .sort({ billDate: -1 })
        .lean(),
      SupplierPayment.find({ supplier: supplier._id }).sort({ paymentDate: -1, createdAt: -1 }).lean(),
      PayableFollowUp.find({ supplier: supplier._id }).sort({ followUpDate: -1, createdAt: -1 }).lean(),
    ]);

    const bills = billsRaw.map((b) => {
      const bal = Math.max(0, round2(b.balanceAmount ?? b.grandTotal));
      const due =
        bal > 0
          ? computeBillDueInfo(b.dueDate, b.billDate)
          : {
              daysUntilDue: 0,
              overdueDays: 0,
              dueBucket: 'settled',
              dueBucketLabel: 'Fully Paid',
              ageBucket: 'current',
              ageBucketLabel: 'Fully Paid',
              isOverdue: false,
              isDueToday: false,
              isUpcoming: false,
            };
      return {
        ...b,
        balanceAmount: bal,
        displayStatus: normalizeBillPaymentLabel(b),
        ...due,
      };
    });

    return successResponse(res, 200, 'Supplier payables history retrieved.', {
      supplier,
      bills,
      payments,
      followUps,
    });
  } catch (error) {
    next(error);
  }
};

// ── 2. Payable Bills & Due Payments ───────────────────────────────────────────

const getDuePayments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim().toLowerCase();
    const statusFilter = req.query.status || 'all';
    const dueBucketFilter = req.query.dueBucket || 'all';
    const supplierId = req.query.supplierId && req.query.supplierId !== 'all' ? req.query.supplierId : null;
    const asOfDate = req.query.asOfDate ? new Date(req.query.asOfDate) : new Date();

    const filter = {
      purchaseType: 'bill',
      status: { $nin: NON_ACTIVE_BILL_STATUSES },
    };
    if (supplierId) filter.supplier = supplierId;

    if (req.query.fromDate || req.query.toDate) {
      filter.dueDate = {};
      if (req.query.fromDate) filter.dueDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        filter.dueDate.$lte = end;
      }
    }

    const bills = await Purchase.find(filter)
      .sort({ dueDate: 1, billDate: -1 })
      .populate('supplier', 'supplierCode name contactPerson phone email gstin paymentTermsDays')
      .lean();

    const summary = {
      totalBills: 0,
      totalOutstanding: 0,
      dueTodayAmount: 0,
      dueTodayCount: 0,
      upcomingAmount: 0,
      upcomingCount: 0,
      overdueAmount: 0,
      overdueCount: 0,
      partiallyPaidCount: 0,
      pendingCount: 0,
      fullyPaidCount: 0,
    };

    let rows = bills.map((b) => {
      const gt = round2(b.grandTotal);
      const paid = round2(b.paidAmount);
      const bal = Math.max(0, round2(b.balanceAmount ?? gt - paid));
      const displayStatus = normalizeBillPaymentLabel(b);
      const due =
        bal > 0
          ? computeBillDueInfo(b.dueDate, b.billDate, asOfDate)
          : {
              daysUntilDue: 0,
              overdueDays: 0,
              dueBucket: 'settled',
              dueBucketLabel: 'Fully Paid',
              ageBucket: 'current',
              ageBucketLabel: 'Fully Paid',
              isOverdue: false,
              isDueToday: false,
              isUpcoming: false,
            };

      summary.totalBills += 1;
      summary.totalOutstanding = round2(summary.totalOutstanding + bal);

      if (displayStatus === 'Fully Paid') summary.fullyPaidCount += 1;
      else if (displayStatus === 'Partially Paid') summary.partiallyPaidCount += 1;
      else summary.pendingCount += 1;

      if (bal > 0) {
        if (due.isOverdue) {
          summary.overdueAmount = round2(summary.overdueAmount + bal);
          summary.overdueCount += 1;
        } else if (due.isDueToday) {
          summary.dueTodayAmount = round2(summary.dueTodayAmount + bal);
          summary.dueTodayCount += 1;
        } else {
          summary.upcomingAmount = round2(summary.upcomingAmount + bal);
          summary.upcomingCount += 1;
        }
      }

      return {
        ...b,
        supplierName: b.supplier?.name || b.supplierName,
        supplierPhone: b.supplier?.phone || '',
        supplierEmail: b.supplier?.email || '',
        supplierCode: b.supplier?.supplierCode || '',
        grandTotal: gt,
        paidAmount: paid,
        balanceAmount: bal,
        displayStatus,
        ...due,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          String(r.billNumber || '').toLowerCase().includes(search) ||
          String(r.vendorInvoiceNo || '').toLowerCase().includes(search) ||
          String(r.supplierName || '').toLowerCase().includes(search) ||
          String(r.supplierCode || '').toLowerCase().includes(search)
      );
    }

    if (dueBucketFilter !== 'all') {
      if (dueBucketFilter === 'open') rows = rows.filter((r) => r.balanceAmount > 0);
      else rows = rows.filter((r) => r.balanceAmount > 0 && r.dueBucket === dueBucketFilter);
    }

    if (statusFilter !== 'all') {
      if (statusFilter === 'Overdue') rows = rows.filter((r) => r.balanceAmount > 0 && r.isOverdue);
      else if (statusFilter === 'Due Today') rows = rows.filter((r) => r.balanceAmount > 0 && r.isDueToday);
      else if (statusFilter === 'Upcoming') rows = rows.filter((r) => r.balanceAmount > 0 && r.isUpcoming);
      else rows = rows.filter((r) => r.displayStatus === statusFilter);
    }

    const dir = req.query.sortOrder === 'desc' ? -1 : 1;
    switch (req.query.sortBy) {
      case 'balance':
        rows.sort((a, b) => (a.balanceAmount - b.balanceAmount) * dir);
        break;
      case 'amount':
        rows.sort((a, b) => (a.grandTotal - b.grandTotal) * dir);
        break;
      case 'billDate':
        rows.sort((a, b) => (new Date(a.billDate) - new Date(b.billDate)) * dir);
        break;
      case 'supplier':
        rows.sort((a, b) => String(a.supplierName || '').localeCompare(String(b.supplierName || '')) * dir);
        break;
      default:
        rows.sort((a, b) => (new Date(a.dueDate || a.billDate) - new Date(b.dueDate || b.billDate)) * dir);
    }

    const total = rows.length;
    return successResponse(res, 200, 'Due payments retrieved successfully.', {
      records: rows.slice(skip, skip + limit),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary,
      asOfDate,
    });
  } catch (error) {
    next(error);
  }
};

// ── 3. Supplier Payment Vouchers & History ────────────────────────────────────

const getPaymentVouchers = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.supplierId && req.query.supplierId !== 'all') filter.supplier = req.query.supplierId;
    if (req.query.paymentMode && req.query.paymentMode !== 'all') filter.paymentMode = req.query.paymentMode;
    if (req.query.fromDate || req.query.toDate) {
      filter.paymentDate = {};
      if (req.query.fromDate) filter.paymentDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        filter.paymentDate.$lte = end;
      }
    }

    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { paymentNumber: rx },
        { supplierName: rx },
        { reference: rx },
        { bankAccount: rx },
        { 'allocatedInvoices.billNumber': rx },
      ];
    }

    const [records, total, allPayments] = await Promise.all([
      SupplierPayment.find(filter)
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('supplier', 'supplierCode name phone email gstin')
        .populate('bankAccountId', 'accountName bankName accountNumber accountKind')
        .lean(),
      SupplierPayment.countDocuments(filter),
      SupplierPayment.find({}).select('amount paymentMode').lean(),
    ]);

    const totalPaidAmount = round2(allPayments.reduce((s, p) => s + Number(p.amount || 0), 0));

    return successResponse(res, 200, 'Supplier payment vouchers retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { totalVouchers: allPayments.length, totalPaidAmount },
    });
  } catch (error) {
    next(error);
  }
};

const getPaymentVoucherById = async (req, res, next) => {
  try {
    const record = await SupplierPayment.findById(req.params.id)
      .populate('supplier', 'supplierCode name contactPerson phone email gstin billingAddress')
      .populate('bankAccountId', 'accountName bankName accountNumber ifscCode accountKind')
      .populate('allocatedInvoices.purchase', 'billNumber vendorInvoiceNo billDate dueDate grandTotal balanceAmount')
      .lean();
    if (!record) return errorResponse(res, 404, 'Payment voucher not found.');
    return successResponse(res, 200, 'Payment voucher retrieved.', { record });
  } catch (error) {
    next(error);
  }
};

const createSupplierPayment = async (req, res, next) => {
  try {
    const result = await recordSupplierBillPayment(req.body, req.user._id);
    return successResponse(
      res,
      201,
      `Recorded supplier payment ${result.payment.paymentNumber} (₹${result.payment.amount}).`,
      result
    );
  } catch (error) {
    next(error);
  }
};

const reverseSupplierPayment = async (req, res, next) => {
  try {
    const payment = await reverseSupplierBillPayment(
      req.params.id,
      req.body?.reason || 'Reversed in Payables Due Payments',
      req.user._id
    );
    return successResponse(res, 200, `Payment ${payment.paymentNumber} reversed cleanly.`, { record: payment });
  } catch (error) {
    next(error);
  }
};

// ── 4. Payable Follow-ups & Reminders ─────────────────────────────────────────

const getPayableFollowUps = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.supplierId && req.query.supplierId !== 'all') filter.supplier = req.query.supplierId;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ followUpNumber: rx }, { supplierName: rx }, { billNumber: rx }, { notes: rx }];
    }

    const [records, total, allFollows] = await Promise.all([
      PayableFollowUp.find(filter)
        .sort({ nextReminderDate: 1, followUpDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('supplier', 'name supplierCode phone email')
        .populate('purchase', 'billNumber balanceAmount dueDate')
        .lean(),
      PayableFollowUp.countDocuments(filter),
      PayableFollowUp.find({}).select('status plannedAmount reminderSent').lean(),
    ]);

    let pendingCount = 0;
    let plannedTotal = 0;
    for (const f of allFollows) {
      if (['Scheduled', 'Reminded', 'Promised', 'Escalated'].includes(f.status)) {
        pendingCount += 1;
        plannedTotal = round2(plannedTotal + Number(f.plannedAmount || 0));
      }
    }

    return successResponse(res, 200, 'Payable follow-ups retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allFollows.length, pendingCount, plannedTotal },
    });
  } catch (error) {
    next(error);
  }
};

const createPayableFollowUp = async (req, res, next) => {
  try {
    const sup = await Supplier.findById(req.body.supplier).lean();
    if (!sup) return errorResponse(res, 404, 'Supplier not found in Masters.');

    let billNum = '';
    if (req.body.purchase) {
      const bill = await Purchase.findOne({ _id: req.body.purchase, purchaseType: 'bill' }).select('billNumber').lean();
      if (!bill) return errorResponse(res, 404, 'Supplier bill not found.');
      billNum = bill.billNumber;
    }

    const followUpNumber = await generatePayableFollowUpNumber();
    const record = await PayableFollowUp.create({
      followUpNumber,
      supplier: sup._id,
      supplierName: sup.name,
      purchase: req.body.purchase || null,
      billNumber: billNum,
      followUpDate: req.body.followUpDate || new Date(),
      nextReminderDate: req.body.nextReminderDate || null,
      channel: req.body.channel || 'Phone Call',
      status: req.body.status || 'Scheduled',
      priority: req.body.priority || 'Medium',
      plannedAmount: round2(req.body.plannedAmount || 0),
      plannedPaymentDate: req.body.plannedPaymentDate || null,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    await logPayablesAudit({
      action: 'followup',
      voucherType: 'followup',
      voucherId: record._id,
      voucherNumber: record.followUpNumber,
      details: `Scheduled ${record.channel} payable follow-up for ${sup.name}${billNum ? ` (${billNum})` : ''}`,
      amount: record.plannedAmount,
      userId: req.user._id,
    });

    return successResponse(res, 201, `Follow-up ${record.followUpNumber} scheduled.`, { record });
  } catch (error) {
    next(error);
  }
};

const updatePayableFollowUp = async (req, res, next) => {
  try {
    const existing = await PayableFollowUp.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Follow-up record not found.');

    for (const f of [
      'followUpDate',
      'nextReminderDate',
      'channel',
      'status',
      'priority',
      'plannedAmount',
      'plannedPaymentDate',
      'notes',
    ]) {
      if (req.body[f] !== undefined) existing[f] = req.body[f];
    }
    await existing.save();

    await logPayablesAudit({
      action: 'update',
      voucherType: 'followup',
      voucherId: existing._id,
      voucherNumber: existing.followUpNumber,
      details: `Updated follow-up ${existing.followUpNumber} (${existing.status})`,
      amount: existing.plannedAmount,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Follow-up ${existing.followUpNumber} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const sendPayableReminder = async (req, res, next) => {
  try {
    const existing = await PayableFollowUp.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Follow-up record not found.');

    existing.reminderSent = true;
    existing.reminderSentAt = new Date();
    if (existing.status === 'Scheduled') existing.status = 'Reminded';
    await existing.save();

    await logPayablesAudit({
      action: 'reminder',
      voucherType: 'followup',
      voucherId: existing._id,
      voucherNumber: existing.followUpNumber,
      details: `Payable reminder logged via ${existing.channel} for ${existing.supplierName}`,
      amount: existing.plannedAmount,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Reminder marked sent for ${existing.followUpNumber}.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deletePayableFollowUp = async (req, res, next) => {
  try {
    const existing = await PayableFollowUp.findByIdAndDelete(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Follow-up record not found.');
    await logPayablesAudit({
      action: 'cancel',
      voucherType: 'followup',
      voucherId: existing._id,
      voucherNumber: existing.followUpNumber,
      details: `Deleted payable follow-up ${existing.followUpNumber}`,
      amount: existing.plannedAmount,
      userId: req.user._id,
    });
    return successResponse(res, 200, `Follow-up ${existing.followUpNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

const getPayablesAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'payables' })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Payables audit logs retrieved.', { records: logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPayablesLookups,
  getSupplierOutstanding,
  getSupplierPayablesHistory,
  getDuePayments,
  getPaymentVouchers,
  getPaymentVoucherById,
  createSupplierPayment,
  reverseSupplierPayment,
  getPayableFollowUps,
  createPayableFollowUp,
  updatePayableFollowUp,
  sendPayableReminder,
  deletePayableFollowUp,
  getPayablesAuditLogs,
};
