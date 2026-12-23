const User = require('../models/User');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const ExpenseCategory = require('../models/ExpenseCategory');
const Expense = require('../models/Expense');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const { round2, getTaxPeriodKey } = require('../services/taxEngineService');
const {
  ensureDefaultExpenseCategories,
  logExpenseAudit,
  saveReceiptAttachment,
  resolveAttachmentFile,
  createExpenseRecord,
  updateExpenseRecord,
  submitForApproval,
  approveExpenseRecord,
  rejectExpenseRecord,
  recordExpensePayment,
  reverseExpensePayment,
  cancelExpenseRecord,
  buildExpenseReports,
} = require('../services/expenseService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Lookups & Summary KPIs ────────────────────────────────────────────────────

const getExpenseLookups = async (req, res, next) => {
  try {
    await ensureDefaultExpenseCategories(req.user._id);

    const [categories, accounts, banks, employees] = await Promise.all([
      ExpenseCategory.find({ isActive: { $ne: false } })
        .populate('defaultLedgerAccount', 'code name')
        .sort({ isSystem: -1, name: 1 })
        .lean(),
      ChartAccount.find({ isActive: { $ne: false } })
        .select('code name accountType subType')
        .sort({ accountType: -1, code: 1 })
        .lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind bankName accountNumber currentBalance isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      User.find({ isActive: true }).select('name email role').sort({ name: 1 }).lean(),
    ]);

    return successResponse(res, 200, 'Expenses lookups retrieved successfully.', {
      categories,
      accounts,
      expenseAccounts: accounts.filter((a) => String(a.accountType || '').toLowerCase() === 'expense'),
      banks,
      employees,
    });
  } catch (error) {
    next(error);
  }
};

const getExpenseKpis = async (req, res, next) => {
  try {
    const scopeFilter = req.user.role === 'staff' ? { employee: req.user._id } : {};
    const allDocs = await Expense.find(scopeFilter)
      .select('recordType amount paidAmount balanceAmount status expenseDate taxPeriod')
      .lean();

    const currentPeriod = getTaxPeriodKey(new Date());
    let totalExpenses = 0;
    let monthlyExpenses = 0;
    let pendingApprovals = 0;
    let approvedExpenses = 0;
    let pendingReimbursements = 0;
    let paidReimbursements = 0;

    for (const d of allDocs) {
      const amt = Number(d.amount || 0);
      const paid = Number(d.paidAmount || 0);
      const bal = Number(d.balanceAmount ?? amt - paid);

      if (['Approved', 'Paid'].includes(d.status)) {
        totalExpenses = round2(totalExpenses + amt);
        if ((d.taxPeriod || getTaxPeriodKey(d.expenseDate)) === currentPeriod) {
          monthlyExpenses = round2(monthlyExpenses + amt);
        }
      }
      if (['Submitted', 'Pending Approval'].includes(d.status)) {
        pendingApprovals += 1;
      }
      if (d.status === 'Approved') {
        approvedExpenses = round2(approvedExpenses + amt);
      }
      if (d.recordType === 'reimbursement') {
        if (['Submitted', 'Pending Approval', 'Approved'].includes(d.status) && bal > 0) {
          pendingReimbursements = round2(pendingReimbursements + bal);
        }
        if (paid > 0) {
          paidReimbursements = round2(paidReimbursements + paid);
        }
      }
    }

    return successResponse(res, 200, 'Expense KPIs retrieved.', {
      kpis: {
        totalExpenses,
        monthlyExpenses,
        pendingApprovals,
        approvedExpenses,
        pendingReimbursements,
        paidReimbursements,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ── List, Filter, Reports ─────────────────────────────────────────────────────

const buildExpenseQuery = (req) => {
  const q = req.query;
  const filter = {};
  if (req.user.role === 'staff') {
    filter.employee = req.user._id;
  } else if (q.employeeId && q.employeeId !== 'all') {
    filter.employee = q.employeeId;
  }

  if (q.recordType && q.recordType !== 'all') filter.recordType = q.recordType;
  if (q.category && q.category !== 'all') filter.category = q.category;

  if (q.status === 'pending_queue') {
    filter.status = { $in: ['Submitted', 'Pending Approval'] };
  } else if (q.status && q.status !== 'all') {
    filter.status = q.status;
  }

  if (q.paymentStatus && q.paymentStatus !== 'all') filter.paymentStatus = q.paymentStatus;

  if (q.minAmount || q.maxAmount) {
    filter.amount = {};
    if (q.minAmount) filter.amount.$gte = Number(q.minAmount);
    if (q.maxAmount) filter.amount.$lte = Number(q.maxAmount);
  }

  if (q.fromDate || q.toDate) {
    filter.expenseDate = {};
    if (q.fromDate) filter.expenseDate.$gte = new Date(q.fromDate);
    if (q.toDate) {
      const end = new Date(q.toDate);
      end.setHours(23, 59, 59, 999);
      filter.expenseDate.$lte = end;
    }
  }

  const search = (q.search || '').trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ expenseNumber: rx }, { title: rx }, { category: rx }, { description: rx }, { employeeName: rx }];
  }
  return filter;
};

const getExpenses = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = buildExpenseQuery(req);
    const dir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortField = req.query.sortBy === 'amount' ? 'amount' : req.query.sortBy === 'status' ? 'status' : 'expenseDate';

    const [records, total] = await Promise.all([
      Expense.find(filter)
        .sort({ [sortField]: dir, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('expenseAccount', 'code name')
        .populate('approvedBy', 'name role')
        .lean(),
      Expense.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Expenses retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const getExpenseById = async (req, res, next) => {
  try {
    const record = await Expense.findById(req.params.id)
      .populate('expenseAccount', 'code name')
      .populate('employee', 'name email role')
      .populate('approvedBy', 'name email role')
      .populate('rejectedBy', 'name email role')
      .lean();
    if (!record) return errorResponse(res, 404, 'Expense record not found.');
    if (req.user.role === 'staff' && String(record.employee?._id || record.employee) !== String(req.user._id)) {
      return errorResponse(res, 403, 'Permission denied.');
    }
    return successResponse(res, 200, 'Expense retrieved.', { record });
  } catch (error) {
    next(error);
  }
};

const getExpenseReports = async (req, res, next) => {
  try {
    const filter = buildExpenseQuery(req);
    const docs = await Expense.find(filter).sort({ expenseDate: -1 }).lean();
    const reports = buildExpenseReports(docs);
    return successResponse(res, 200, 'Expense reports generated.', { reports, transactions: docs });
  } catch (error) {
    next(error);
  }
};

// ── CRUD & Receipt Attachments ────────────────────────────────────────────────

const createExpense = async (req, res, next) => {
  try {
    const record = await createExpenseRecord(req.body, req.user);
    return successResponse(res, 201, `${record.expenseNumber} created (${record.status}).`, { record });
  } catch (error) {
    next(error);
  }
};

const updateExpense = async (req, res, next) => {
  try {
    const record = await updateExpenseRecord(req.params.id, req.body, req.user);
    return successResponse(res, 200, `${record.expenseNumber} updated.`, { record });
  } catch (error) {
    next(error);
  }
};

const uploadReceipt = async (req, res, next) => {
  try {
    const record = await saveReceiptAttachment(req.params.id, req.body, req.user);
    return successResponse(res, 201, `Receipt uploaded cleanly to ${record.expenseNumber}.`, { record });
  } catch (error) {
    next(error);
  }
};

const downloadReceipt = async (req, res, next) => {
  try {
    const record = await Expense.findById(req.params.id).lean();
    if (!record) return errorResponse(res, 404, 'Expense record not found.');
    if (req.user.role === 'staff' && String(record.employee) !== String(req.user._id)) {
      return errorResponse(res, 403, 'Permission denied.');
    }
    const { fullPath, mimeType, originalName } = resolveAttachmentFile(record, req.params.fileId);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${originalName}"`);
    return res.sendFile(fullPath);
  } catch (error) {
    next(error);
  }
};

// ── Approval & Payment Workflow ───────────────────────────────────────────────

const submitExpense = async (req, res, next) => {
  try {
    const record = await submitForApproval(req.params.id, req.user);
    return successResponse(res, 200, `${record.expenseNumber} submitted for approval.`, { record });
  } catch (error) {
    next(error);
  }
};

const approveExpense = async (req, res, next) => {
  try {
    const record = await approveExpenseRecord(req.params.id, req.body || {}, req.user);
    return successResponse(res, 200, `${record.expenseNumber} approved.`, { record });
  } catch (error) {
    next(error);
  }
};

const rejectExpense = async (req, res, next) => {
  try {
    const record = await rejectExpenseRecord(req.params.id, req.body || {}, req.user);
    return successResponse(res, 200, `${record.expenseNumber} rejected.`, { record });
  } catch (error) {
    next(error);
  }
};

const payExpense = async (req, res, next) => {
  try {
    const result = await recordExpensePayment(req.params.id, req.body, req.user);
    return successResponse(
      res,
      200,
      `Payment recorded for ${result.expense.expenseNumber} (Paid: ₹${result.expense.paidAmount}).`,
      result
    );
  } catch (error) {
    next(error);
  }
};

const reversePayment = async (req, res, next) => {
  try {
    const record = await reverseExpensePayment(
      req.params.id,
      req.params.paymentId,
      req.body?.reason,
      req.user
    );
    return successResponse(res, 200, `Payment reversed cleanly on ${record.expenseNumber}.`, { record });
  } catch (error) {
    next(error);
  }
};

const cancelExpense = async (req, res, next) => {
  try {
    const record = await cancelExpenseRecord(req.params.id, req.body?.reason, req.user);
    return successResponse(res, 200, `${record.expenseNumber} cancelled.`, { record });
  } catch (error) {
    next(error);
  }
};

// ── Configurable Categories & Audit Logs ──────────────────────────────────────

const getCategories = async (req, res, next) => {
  try {
    await ensureDefaultExpenseCategories(req.user._id);
    const records = await ExpenseCategory.find({})
      .populate('defaultLedgerAccount', 'code name')
      .sort({ isSystem: -1, name: 1 })
      .lean();
    return successResponse(res, 200, 'Expense categories retrieved.', { records });
  } catch (error) {
    next(error);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const existing = await ExpenseCategory.findOne({
      $or: [{ code: String(req.body.code).toUpperCase().trim() }, { name: String(req.body.name).trim() }],
    }).lean();
    if (existing) return errorResponse(res, 409, `Expense category "${existing.name}" already exists.`);

    const record = await ExpenseCategory.create({
      ...req.body,
      defaultLedgerAccount: req.body.defaultLedgerAccount || null,
      createdBy: req.user._id,
    });
    await logExpenseAudit({
      action: 'create',
      voucherType: 'expense_category',
      voucherId: record._id,
      voucherNumber: record.code,
      details: `Created expense category ${record.name}`,
      amount: 0,
      userId: req.user._id,
    });
    return successResponse(res, 201, `Expense category "${record.name}" added.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    const updates = { ...req.body };
    if (updates.defaultLedgerAccount === '') updates.defaultLedgerAccount = null;
    const record = await ExpenseCategory.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!record) return errorResponse(res, 404, 'Expense category not found.');
    return successResponse(res, 200, `Category "${record.name}" updated.`, { record });
  } catch (error) {
    next(error);
  }
};

const getExpenseAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'expenses' })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Expense audit logs retrieved.', { records: logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getExpenseLookups,
  getExpenseKpis,
  getExpenses,
  getExpenseById,
  getExpenseReports,
  createExpense,
  updateExpense,
  uploadReceipt,
  downloadReceipt,
  submitExpense,
  approveExpense,
  rejectExpense,
  payExpense,
  reversePayment,
  cancelExpense,
  getCategories,
  createCategory,
  updateCategory,
  getExpenseAuditLogs,
};
