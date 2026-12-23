const CostCentre = require('../models/CostCentre');
const Budget = require('../models/Budget');
const ChartAccount = require('../models/ChartAccount');
const Company = require('../models/Company');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  ensureBudgetSystemAccounts,
  listCostCentres,
  getCostCentreById,
  createCostCentre,
  updateCostCentre,
  deactivateOrDeleteCostCentre,
  createBudget,
  updateBudget,
  deleteDraftBudget,
  submitBudget,
  approveBudget,
  rejectBudget,
  transitionBudgetState,
  reviseApprovedBudget,
  enrichBudgetWithActuals,
  buildCostAnalysis,
} = require('../services/budgetCostingService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Lookups & Cost Analysis ──────────────────────────────────────────────────

const getLookups = async (req, res, next) => {
  try {
    await ensureBudgetSystemAccounts(req.user._id);

    const [costCentres, accounts, companies, employees] = await Promise.all([
      CostCentre.find({ isActive: { $ne: false } }).select('code name department branch manager parentCostCentre').sort({ code: 1 }).lean(),
      ChartAccount.find({ isActive: { $ne: false } }).select('code name accountType subType').sort({ code: 1 }).lean(),
      Company.find({ isActive: { $ne: false } }).select('companyCode name').sort({ isDefault: -1, name: 1 }).lean(),
      User.find({ isActive: true }).select('name email role').sort({ name: 1 }).lean(),
    ]);

    return successResponse(res, 200, 'Budget & Costing lookups retrieved.', {
      costCentres,
      accounts,
      expenseAccounts: accounts.filter((a) => String(a.accountType || '').toLowerCase() === 'expense'),
      incomeAccounts: accounts.filter((a) => ['income', 'revenue'].includes(String(a.accountType || '').toLowerCase())),
      companies,
      employees,
    });
  } catch (error) {
    next(error);
  }
};

const getCostAnalysis = async (req, res, next) => {
  try {
    const { financialYear, periodType, month, quarter, fromDate, toDate, costCentreId, accountId } = req.query;
    const analysis = await buildCostAnalysis(
      { financialYear, periodType, month, quarter, fromDate, toDate, costCentreId, accountId },
      req.user._id
    );
    return successResponse(res, 200, 'Cost analysis computed successfully.', analysis);
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { module: 'budget_costing' };
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).populate('performedBy', 'name email role').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);
    return successResponse(res, 200, 'Budget & Costing audit logs retrieved.', {
      logs,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

// ── Cost Centres ─────────────────────────────────────────────────────────────

const getCostCentres = async (req, res, next) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const { search, isActive } = req.query;
    const data = await listCostCentres({ search, isActive, page, limit }, req.user._id);
    return successResponse(res, 200, 'Cost Centres retrieved successfully.', data);
  } catch (error) {
    next(error);
  }
};

const getCostCentreDetail = async (req, res, next) => {
  try {
    const data = await getCostCentreById(req.params.id, req.user._id);
    return successResponse(res, 200, 'Cost Centre details retrieved.', data);
  } catch (error) {
    next(error);
  }
};

const postCostCentre = async (req, res, next) => {
  try {
    const record = await createCostCentre(req.body, req.user);
    return successResponse(res, 201, `Cost Centre ${record.code} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const putCostCentre = async (req, res, next) => {
  try {
    const record = await updateCostCentre(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Cost Centre ${record.code} updated.`, { record });
  } catch (error) {
    next(error);
  }
};

const deleteCostCentre = async (req, res, next) => {
  try {
    const forceDeactivate = req.query.mode === 'deactivate';
    const result = await deactivateOrDeleteCostCentre(req.params.id, req.user, { forceDeactivate });
    return successResponse(
      res,
      200,
      result.mode === 'deactivated' ? `Cost Centre ${result.record.code} deactivated.` : `Cost Centre ${result.record.code} deleted.`,
      result
    );
  } catch (error) {
    next(error);
  }
};

// ── Budgets CRUD & Workflow ──────────────────────────────────────────────────

const getBudgets = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, financialYear, periodType, status, costCentreId, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const filter = {};
    if (financialYear && financialYear !== 'all') filter.financialYear = financialYear;
    if (periodType && periodType !== 'all') filter.periodType = periodType;
    if (status && status !== 'all') filter.status = status;
    if (costCentreId && costCentreId !== 'all') {
      filter.$or = [{ costCentre: costCentreId }, { 'lines.costCentre': costCentreId }];
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [{ budgetCode: rx }, { name: rx }, { costCentreName: rx }, { department: rx }, { periodKey: rx }];
    }

    const allowedSort = new Set(['createdAt', 'budgetCode', 'name', 'totalAllocatedBudget', 'periodStart']);
    const sortField = allowedSort.has(sortBy) ? sortBy : 'createdAt';
    const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

    const [docs, total] = await Promise.all([
      Budget.find(filter)
        .populate('costCentre', 'code name')
        .populate('company', 'companyCode name')
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Budget.countDocuments(filter),
    ]);

    const records = [];
    for (const d of docs) {
      records.push(await enrichBudgetWithActuals(d, req.user._id));
    }

    return successResponse(res, 200, 'Budgets retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const getBudgetById = async (req, res, next) => {
  try {
    const doc = await Budget.findById(req.params.id)
      .populate('costCentre', 'code name department')
      .populate('company', 'companyCode name')
      .populate('approvedBy', 'name email')
      .lean();
    if (!doc) {
      return errorResponse(res, 404, 'Budget not found.');
    }
    const record = await enrichBudgetWithActuals(doc, req.user._id);
    return successResponse(res, 200, 'Budget details retrieved.', { record });
  } catch (error) {
    next(error);
  }
};

const postBudget = async (req, res, next) => {
  try {
    const record = await createBudget(req.body, req.user);
    return successResponse(res, 201, `Budget ${record.budgetCode} created as Draft.`, { record });
  } catch (error) {
    next(error);
  }
};

const putBudget = async (req, res, next) => {
  try {
    const record = await updateBudget(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} updated.`, { record });
  } catch (error) {
    next(error);
  }
};

const deleteBudget = async (req, res, next) => {
  try {
    const removed = await deleteDraftBudget(req.params.id, req.user);
    return successResponse(res, 200, `Draft budget ${removed.budgetCode} deleted.`, { deletedId: removed._id });
  } catch (error) {
    next(error);
  }
};

const postSubmitBudget = async (req, res, next) => {
  try {
    const record = await submitBudget(req.params.id, req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} submitted for approval.`, { record });
  } catch (error) {
    next(error);
  }
};

const postApproveBudget = async (req, res, next) => {
  try {
    const record = await approveBudget(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} approved (${record.status}).`, { record });
  } catch (error) {
    next(error);
  }
};

const postRejectBudget = async (req, res, next) => {
  try {
    const record = await rejectBudget(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} rejected.`, { record });
  } catch (error) {
    next(error);
  }
};

const postActivateBudget = async (req, res, next) => {
  try {
    const record = await transitionBudgetState(req.params.id, 'Active', req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} is now Active.`, { record });
  } catch (error) {
    next(error);
  }
};

const postCloseBudget = async (req, res, next) => {
  try {
    const record = await transitionBudgetState(req.params.id, 'Closed', req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} closed.`, { record });
  } catch (error) {
    next(error);
  }
};

const postReviseBudget = async (req, res, next) => {
  try {
    const record = await reviseApprovedBudget(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Budget ${record.budgetCode} revised to version ${record.version}.`, { record });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLookups,
  getCostAnalysis,
  getAuditLogs,
  getCostCentres,
  getCostCentreDetail,
  postCostCentre,
  putCostCentre,
  deleteCostCentre,
  getBudgets,
  getBudgetById,
  postBudget,
  putBudget,
  deleteBudget,
  postSubmitBudget,
  postApproveBudget,
  postRejectBudget,
  postActivateBudget,
  postCloseBudget,
  postReviseBudget,
};
