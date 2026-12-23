const Customer = require('../models/Customer');
const BankMaster = require('../models/BankMaster');
const ChartAccount = require('../models/ChartAccount');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const CollectionFollowUp = require('../models/CollectionFollowUp');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  round2,
  computeOverdueInfo,
  generateFollowUpNumber,
  logReceivablesAudit,
  normalizeInvoicePaymentLabel,
  recordCustomerCollection,
  reverseCustomerCollection,
} = require('../services/receivablesService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Shared Lookups ────────────────────────────────────────────────────────────

const getReceivablesLookups = async (req, res, next) => {
  try {
    const [customers, banks, accounts, openInvoices] = await Promise.all([
      Customer.find({})
        .select('name phone email gstin creditLimit openingBalance balanceType paymentTermsDays ledgerAccount isActive')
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
      Sale.find({ saleType: 'invoice', status: { $ne: 'draft' }, balanceAmount: { $gt: 0 } })
        .select('invoiceNumber customer customerName invoiceDate dueDate grandTotal paidAmount balanceAmount')
        .sort({ dueDate: 1, invoiceDate: 1 })
        .lean(),
    ]);

    return successResponse(res, 200, 'Receivables lookups retrieved successfully.', {
      customers: customers.map((c) => ({ ...c, isActive: c.isActive !== false })),
      banks: banks.map((b) => ({ ...b, accountKind: b.accountKind || b.accountType || 'bank' })),
      accounts,
      openInvoices,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Customer Outstanding & Invoice Tracking ────────────────────────────────

const getCustomerOutstanding = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim().toLowerCase();
    const filterType = req.query.filter || 'all';
    const asOfDate = req.query.asOfDate ? new Date(req.query.asOfDate) : new Date();

    const [customers, invoices, payments, followUps] = await Promise.all([
      Customer.find({})
        .select('name phone email gstin creditLimit openingBalance balanceType paymentTermsDays isActive')
        .sort({ name: 1 })
        .lean(),
      Sale.find({ saleType: 'invoice', status: { $ne: 'draft' } })
        .select('invoiceNumber customer customerName invoiceDate dueDate grandTotal paidAmount balanceAmount paymentStatus')
        .lean(),
      CustomerPayment.find({}).select('customer amount allocatedInvoices').lean(),
      CollectionFollowUp.find({ status: { $in: ['Scheduled', 'Reminded', 'Promised', 'Escalated'] } })
        .select('customer nextReminderDate followUpDate')
        .lean(),
    ]);

    const invByCust = new Map();
    for (const inv of invoices) {
      const cid = String(inv.customer);
      if (!invByCust.has(cid)) invByCust.set(cid, []);
      invByCust.get(cid).push(inv);
    }

    const unallocByCust = new Map();
    for (const p of payments) {
      const cid = String(p.customer);
      const allocated = (p.allocatedInvoices || []).reduce((s, a) => s + Number(a.amountAllocated || 0), 0);
      const unalloc = Math.max(0, round2(Number(p.amount || 0) - allocated));
      unallocByCust.set(cid, round2((unallocByCust.get(cid) || 0) + unalloc));
    }

    const nextFollowByCust = new Map();
    for (const f of followUps) {
      const cid = String(f.customer);
      const dt = f.nextReminderDate || f.followUpDate;
      if (dt && (!nextFollowByCust.has(cid) || new Date(dt) < new Date(nextFollowByCust.get(cid)))) {
        nextFollowByCust.set(cid, dt);
      }
    }

    let summaryBilled = 0;
    let summaryCollected = 0;
    let summaryInvoiceDue = 0;
    let summaryOverdue = 0;
    let summaryOpening = 0;

    let rows = customers.map((c) => {
      const cid = String(c._id);
      const custInvoices = invByCust.get(cid) || [];
      const openingReceivable = c.balanceType === 'receivable' ? round2(c.openingBalance || 0) : 0;

      let totalBilled = 0;
      let totalPaid = 0;
      let invoiceOutstanding = 0;
      let overdueAmount = 0;
      let unpaidCount = 0;
      let overdueCount = 0;
      let maxOverdueDays = 0;

      for (const inv of custInvoices) {
        const gt = round2(inv.grandTotal || 0);
        const paid = round2(inv.paidAmount || 0);
        const bal = Math.max(0, round2(inv.balanceAmount ?? gt - paid));
        totalBilled = round2(totalBilled + gt);
        totalPaid = round2(totalPaid + paid);
        invoiceOutstanding = round2(invoiceOutstanding + bal);

        if (bal > 0) {
          unpaidCount += 1;
          const age = computeOverdueInfo(inv.dueDate, inv.invoiceDate, asOfDate);
          if (age.isOverdue) {
            overdueCount += 1;
            overdueAmount = round2(overdueAmount + bal);
            if (age.overdueDays > maxOverdueDays) maxOverdueDays = age.overdueDays;
          }
        }
      }

      const creditLimit = round2(c.creditLimit || 0);
      const creditUtilizationPct = creditLimit > 0 ? round2((invoiceOutstanding / creditLimit) * 100) : 0;

      summaryBilled = round2(summaryBilled + totalBilled);
      summaryCollected = round2(summaryCollected + totalPaid);
      summaryInvoiceDue = round2(summaryInvoiceDue + invoiceOutstanding);
      summaryOverdue = round2(summaryOverdue + overdueAmount);
      summaryOpening = round2(summaryOpening + openingReceivable);

      return {
        _id: c._id,
        name: c.name,
        phone: c.phone,
        email: c.email,
        gstin: c.gstin,
        isActive: c.isActive !== false,
        paymentTermsDays: c.paymentTermsDays || 30,
        creditLimit,
        creditUtilizationPct,
        openingReceivable,
        invoiceCount: custInvoices.length,
        unpaidCount,
        overdueCount,
        totalBilled,
        totalPaid,
        invoiceOutstanding,
        unallocatedReceipts: unallocByCust.get(cid) || 0,
        overdueAmount,
        maxOverdueDays,
        nextFollowUpDate: nextFollowByCust.get(cid) || null,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          String(r.name || '').toLowerCase().includes(search) ||
          String(r.phone || '').toLowerCase().includes(search) ||
          String(r.gstin || '').toLowerCase().includes(search)
      );
    }

    if (filterType === 'with_due') rows = rows.filter((r) => r.invoiceOutstanding > 0);
    else if (filterType === 'overdue') rows = rows.filter((r) => r.overdueAmount > 0);
    else if (filterType === 'over_limit') rows = rows.filter((r) => r.creditLimit > 0 && r.invoiceOutstanding >= r.creditLimit);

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
        rows.sort((a, b) => (a.invoiceOutstanding - b.invoiceOutstanding) * dir || a.name.localeCompare(b.name));
    }

    const total = rows.length;
    const records = rows.slice(skip, skip + limit);

    return successResponse(res, 200, 'Customer outstanding retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        totalCustomers: customers.length,
        totalBilled: summaryBilled,
        totalCollected: summaryCollected,
        totalInvoiceOutstanding: summaryInvoiceDue,
        totalOverdue: summaryOverdue,
        totalOpeningReceivable: summaryOpening,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getCustomerReceivablesHistory = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) return errorResponse(res, 404, 'Customer not found in Masters.');

    const [invoicesRaw, payments, followUps] = await Promise.all([
      Sale.find({ saleType: 'invoice', customer: customer._id, status: { $ne: 'draft' } })
        .sort({ invoiceDate: -1 })
        .lean(),
      CustomerPayment.find({ customer: customer._id })
        .sort({ paymentDate: -1, createdAt: -1 })
        .populate('bankAccount', 'accountName bankName')
        .lean(),
      CollectionFollowUp.find({ customer: customer._id }).sort({ followUpDate: -1, createdAt: -1 }).lean(),
    ]);

    const invoices = invoicesRaw.map((inv) => {
      const bal = Math.max(0, round2(inv.balanceAmount ?? inv.grandTotal));
      const age = bal > 0 ? computeOverdueInfo(inv.dueDate, inv.invoiceDate) : { overdueDays: 0, bucket: 'current', bucketLabel: 'Paid', isOverdue: false };
      return {
        ...inv,
        displayStatus: normalizeInvoicePaymentLabel(inv),
        ...age,
      };
    });

    return successResponse(res, 200, 'Customer receivables history retrieved.', {
      customer,
      invoices,
      payments,
      followUps,
    });
  } catch (error) {
    next(error);
  }
};

const getReceivableInvoices = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim().toLowerCase();
    const statusFilter = req.query.status || 'all';
    const customerId = req.query.customerId && req.query.customerId !== 'all' ? req.query.customerId : null;
    const asOfDate = req.query.asOfDate ? new Date(req.query.asOfDate) : new Date();

    const filter = { saleType: 'invoice', status: { $ne: 'draft' } };
    if (customerId) filter.customer = customerId;
    if (req.query.fromDate || req.query.toDate) {
      filter.invoiceDate = {};
      if (req.query.fromDate) filter.invoiceDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        filter.invoiceDate.$lte = end;
      }
    }

    const invoices = await Sale.find(filter)
      .sort({ dueDate: 1, invoiceDate: -1 })
      .populate('customer', 'name phone email gstin')
      .lean();

    let rows = invoices.map((inv) => {
      const bal = Math.max(0, round2(inv.balanceAmount ?? inv.grandTotal));
      const displayStatus = normalizeInvoicePaymentLabel(inv);
      const age = bal > 0 ? computeOverdueInfo(inv.dueDate, inv.invoiceDate, asOfDate) : { overdueDays: 0, bucket: 'current', bucketLabel: 'Settled', isOverdue: false };
      return {
        ...inv,
        balanceAmount: bal,
        displayStatus,
        ...age,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          String(r.invoiceNumber || '').toLowerCase().includes(search) ||
          String(r.customerName || '').toLowerCase().includes(search)
      );
    }
    if (statusFilter !== 'all') {
      if (statusFilter === 'Overdue') rows = rows.filter((r) => r.balanceAmount > 0 && r.isOverdue);
      else rows = rows.filter((r) => r.displayStatus === statusFilter);
    }

    const dir = req.query.sortOrder === 'asc' ? 1 : -1;
    switch (req.query.sortBy) {
      case 'overdueDays':
        rows.sort((a, b) => (a.overdueDays - b.overdueDays) * dir);
        break;
      case 'balance':
        rows.sort((a, b) => (a.balanceAmount - b.balanceAmount) * dir);
        break;
      case 'amount':
        rows.sort((a, b) => (a.grandTotal - b.grandTotal) * dir);
        break;
      default:
        rows.sort((a, b) => (new Date(a.dueDate || a.invoiceDate) - new Date(b.dueDate || b.invoiceDate)) * (req.query.sortOrder === 'desc' ? -1 : 1));
    }

    const total = rows.length;
    return successResponse(res, 200, 'Receivable invoices retrieved successfully.', {
      records: rows.slice(skip, skip + limit),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

// ── 2. Receivables Ageing Analysis ────────────────────────────────────────────

const getAgeingAnalysis = async (req, res, next) => {
  try {
    const asOfDate = req.query.asOfDate ? new Date(req.query.asOfDate) : new Date();
    const customerId = req.query.customerId && req.query.customerId !== 'all' ? req.query.customerId : null;
    const bucketFilter = req.query.bucket && req.query.bucket !== 'all' ? req.query.bucket : null;
    const search = (req.query.search || '').trim().toLowerCase();

    const invFilter = { saleType: 'invoice', status: { $ne: 'draft' }, balanceAmount: { $gt: 0 } };
    if (customerId) invFilter.customer = customerId;

    const openInvoices = await Sale.find(invFilter)
      .sort({ dueDate: 1, invoiceDate: 1 })
      .populate('customer', 'name phone email gstin paymentTermsDays creditLimit')
      .lean();

    const totals = {
      current: 0,
      '1_30': 0,
      '31_60': 0,
      '61_90': 0,
      '90_plus': 0,
      totalOutstanding: 0,
      overdueTotal: 0,
      overdueInvoiceCount: 0,
    };

    const byCustomer = new Map();
    const invoiceDetails = [];

    for (const inv of openInvoices) {
      const bal = round2(inv.balanceAmount || 0);
      if (bal <= 0) continue;

      const custName = inv.customer?.name || inv.customerName;
      if (search && !String(custName || '').toLowerCase().includes(search) && !String(inv.invoiceNumber || '').toLowerCase().includes(search)) {
        continue;
      }

      const age = computeOverdueInfo(inv.dueDate, inv.invoiceDate, asOfDate);
      if (bucketFilter && age.bucket !== bucketFilter) continue;

      totals[age.bucket] = round2(totals[age.bucket] + bal);
      totals.totalOutstanding = round2(totals.totalOutstanding + bal);
      if (age.isOverdue) {
        totals.overdueTotal = round2(totals.overdueTotal + bal);
        totals.overdueInvoiceCount += 1;
      }

      const cid = String(inv.customer?._id || inv.customer);
      if (!byCustomer.has(cid)) {
        byCustomer.set(cid, {
          customerId: cid,
          customerName: custName,
          phone: inv.customer?.phone || '',
          current: 0,
          '1_30': 0,
          '31_60': 0,
          '61_90': 0,
          '90_plus': 0,
          totalOutstanding: 0,
          overdueTotal: 0,
          maxOverdueDays: 0,
          invoiceCount: 0,
        });
      }

      const cRow = byCustomer.get(cid);
      cRow[age.bucket] = round2(cRow[age.bucket] + bal);
      cRow.totalOutstanding = round2(cRow.totalOutstanding + bal);
      cRow.invoiceCount += 1;
      if (age.isOverdue) {
        cRow.overdueTotal = round2(cRow.overdueTotal + bal);
        if (age.overdueDays > cRow.maxOverdueDays) cRow.maxOverdueDays = age.overdueDays;
      }

      invoiceDetails.push({
        _id: inv._id,
        invoiceNumber: inv.invoiceNumber,
        customerId: cid,
        customerName: custName,
        invoiceDate: inv.invoiceDate,
        dueDate: inv.dueDate || inv.invoiceDate,
        grandTotal: round2(inv.grandTotal),
        paidAmount: round2(inv.paidAmount),
        balanceAmount: bal,
        displayStatus: normalizeInvoicePaymentLabel(inv),
        ...age,
      });
    }

    const customerBreakdown = Array.from(byCustomer.values()).sort(
      (a, b) => b.totalOutstanding - a.totalOutstanding
    );

    return successResponse(res, 200, 'Receivables ageing report generated.', {
      asOfDate,
      totals,
      customerBreakdown,
      invoiceDetails,
    });
  } catch (error) {
    next(error);
  }
};

// ── 3. Payment Collections & History ──────────────────────────────────────────

const getCollections = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.customerId && req.query.customerId !== 'all') filter.customer = req.query.customerId;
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
        { receiptNumber: rx },
        { customerName: rx },
        { reference: rx },
        { depositAccount: rx },
        { 'allocatedInvoices.invoiceNumber': rx },
      ];
    }

    const [records, total, allPmts] = await Promise.all([
      CustomerPayment.find(filter)
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('customer', 'name phone')
        .populate('bankAccount', 'accountName bankName')
        .lean(),
      CustomerPayment.countDocuments(filter),
      CustomerPayment.find({}).select('amount allocatedInvoices').lean(),
    ]);

    let totalCollected = 0;
    let allocatedTotal = 0;
    for (const p of allPmts) {
      totalCollected = round2(totalCollected + Number(p.amount || 0));
      const aSum = (p.allocatedInvoices || []).reduce((s, a) => s + Number(a.amountAllocated || 0), 0);
      allocatedTotal = round2(allocatedTotal + aSum);
    }

    return successResponse(res, 200, 'Customer collections retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allPmts.length, totalCollected, allocatedTotal },
    });
  } catch (error) {
    next(error);
  }
};

const createCollection = async (req, res, next) => {
  try {
    const result = await recordCustomerCollection(req.body, req.user._id);
    return successResponse(
      res,
      201,
      `Recorded collection ${result.payment.receiptNumber} (₹${result.payment.amount}).`,
      result
    );
  } catch (error) {
    next(error);
  }
};

const reverseCollection = async (req, res, next) => {
  try {
    const payment = await reverseCustomerCollection(
      req.params.id,
      req.body?.reason || 'Reversed in Receivables Collections',
      req.user._id
    );
    return successResponse(res, 200, `Collection ${payment.receiptNumber} reversed cleanly.`, { record: payment });
  } catch (error) {
    next(error);
  }
};

// ── 4. Collection Follow-ups & Reminders ──────────────────────────────────────

const getFollowUps = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.customerId && req.query.customerId !== 'all') filter.customer = req.query.customerId;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ followUpNumber: rx }, { customerName: rx }, { invoiceNumber: rx }, { notes: rx }];
    }

    const [records, total, allFollows] = await Promise.all([
      CollectionFollowUp.find(filter)
        .sort({ nextReminderDate: 1, followUpDate: -1 })
        .skip(skip)
        .limit(limit)
        .populate('customer', 'name phone email')
        .populate('invoice', 'invoiceNumber balanceAmount dueDate')
        .lean(),
      CollectionFollowUp.countDocuments(filter),
      CollectionFollowUp.find({}).select('status promisedAmount reminderSent').lean(),
    ]);

    let pendingCount = 0;
    let promisedTotal = 0;
    for (const f of allFollows) {
      if (['Scheduled', 'Reminded', 'Promised', 'Escalated'].includes(f.status)) {
        pendingCount += 1;
        promisedTotal = round2(promisedTotal + Number(f.promisedAmount || 0));
      }
    }

    return successResponse(res, 200, 'Collection follow-ups retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allFollows.length, pendingCount, promisedTotal },
    });
  } catch (error) {
    next(error);
  }
};

const createFollowUp = async (req, res, next) => {
  try {
    const cust = await Customer.findById(req.body.customer).lean();
    if (!cust) return errorResponse(res, 404, 'Customer not found in Masters.');

    let invNumber = '';
    if (req.body.invoice) {
      const inv = await Sale.findOne({ _id: req.body.invoice, saleType: 'invoice' }).select('invoiceNumber').lean();
      if (!inv) return errorResponse(res, 404, 'Invoice not found.');
      invNumber = inv.invoiceNumber;
    }

    const followUpNumber = await generateFollowUpNumber();
    const record = await CollectionFollowUp.create({
      followUpNumber,
      customer: cust._id,
      customerName: cust.name,
      invoice: req.body.invoice || null,
      invoiceNumber: invNumber,
      followUpDate: req.body.followUpDate || new Date(),
      nextReminderDate: req.body.nextReminderDate || null,
      channel: req.body.channel || 'Phone Call',
      status: req.body.status || 'Scheduled',
      priority: req.body.priority || 'Medium',
      promisedAmount: round2(req.body.promisedAmount || 0),
      promisedDate: req.body.promisedDate || null,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    await logReceivablesAudit({
      action: 'followup',
      voucherType: 'followup',
      voucherId: record._id,
      voucherNumber: record.followUpNumber,
      details: `Scheduled ${record.channel} follow-up for ${cust.name}${invNumber ? ` (${invNumber})` : ''}`,
      amount: record.promisedAmount,
      userId: req.user._id,
    });

    return successResponse(res, 201, `Follow-up ${record.followUpNumber} scheduled.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateFollowUp = async (req, res, next) => {
  try {
    const existing = await CollectionFollowUp.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Follow-up record not found.');

    for (const f of ['followUpDate', 'nextReminderDate', 'channel', 'status', 'priority', 'promisedAmount', 'promisedDate', 'notes']) {
      if (req.body[f] !== undefined) existing[f] = req.body[f];
    }
    await existing.save();

    return successResponse(res, 200, `Follow-up ${existing.followUpNumber} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const sendReminder = async (req, res, next) => {
  try {
    const existing = await CollectionFollowUp.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Follow-up record not found.');

    existing.reminderSent = true;
    existing.reminderSentAt = new Date();
    if (existing.status === 'Scheduled') existing.status = 'Reminded';
    await existing.save();

    await logReceivablesAudit({
      action: 'reminder',
      voucherType: 'followup',
      voucherId: existing._id,
      voucherNumber: existing.followUpNumber,
      details: `Payment reminder logged via ${existing.channel} to ${existing.customerName}`,
      amount: existing.promisedAmount,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Reminder marked sent for ${existing.followUpNumber}.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteFollowUp = async (req, res, next) => {
  try {
    const deleted = await CollectionFollowUp.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 404, 'Follow-up record not found.');
    return successResponse(res, 200, `Follow-up ${deleted.followUpNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

const getReceivablesAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'receivables' })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Receivables audit logs retrieved.', { logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReceivablesLookups,
  getCustomerOutstanding,
  getCustomerReceivablesHistory,
  getReceivableInvoices,
  getAgeingAnalysis,
  getCollections,
  createCollection,
  reverseCollection,
  getFollowUps,
  createFollowUp,
  updateFollowUp,
  sendReminder,
  deleteFollowUp,
  getReceivablesAuditLogs,
};
