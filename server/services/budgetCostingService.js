const CostCentre = require('../models/CostCentre');
const Budget = require('../models/Budget');
const ChartAccount = require('../models/ChartAccount');
const Company = require('../models/Company');
const User = require('../models/User');
const JournalEntry = require('../models/JournalEntry');
const LedgerEntry = require('../models/LedgerEntry');
const Expense = require('../models/Expense');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const FixedAsset = require('../models/FixedAsset');
const AuditLog = require('../models/AuditLog');
const { round2, getFinancialYear } = require('./taxEngineService');
const { withSession, runInTransaction, ensureControlAccount } = require('./accountingService');

const BUDGET_CONTROL_ACCOUNTS = {
  PURCHASE_COGS: {
    code: '5002',
    name: 'Cost of Goods & Purchases',
    accountType: 'Expense',
    subType: 'Direct Expense',
    balanceType: 'debit',
  },
  SALES_REVENUE: {
    code: '4000',
    name: 'Sales Revenue',
    accountType: 'Income',
    subType: 'Operating Revenue',
    balanceType: 'credit',
  },
};

const ensureBudgetControlAccount = async (key, userId, session = null) => {
  const cfg = BUDGET_CONTROL_ACCOUNTS[key];
  if (!cfg) return ensureControlAccount(key, userId, session);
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
        description: `System costing account: ${cfg.name}`,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );
  return created.toObject ? created.toObject() : created;
};

const ensureBudgetSystemAccounts = async (userId) => {
  if (!userId) return {};
  const [operatingExp, purchaseCogs, salesRev] = await Promise.all([
    ensureControlAccount('OTHER_EXPENSE', userId),
    ensureBudgetControlAccount('PURCHASE_COGS', userId),
    ensureBudgetControlAccount('SALES_REVENUE', userId),
  ]);
  return { operatingExp, purchaseCogs, salesRev };
};

const generateSequentialCode = async (Model, field, prefix, session = null) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(Model.find({ [field]: regex }).select(field).lean(), session);
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d[field] || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const logBudgetAudit = async ({
  action,
  voucherType = 'budget',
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
        module: 'budget_costing',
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

// ── Financial Year & Period Bounds ───────────────────────────────────────────

const resolveBudgetPeriod = ({ periodType = 'yearly', financialYear, month, quarter }) => {
  const cleanFY = String(financialYear || getFinancialYear(new Date())).trim();
  const fyMatch = cleanFY.match(/^(\d{4})-(\d{2})$/);

  if (periodType === 'monthly') {
    const targetMonth = String(month || new Date().toISOString().slice(0, 7)).trim();
    const m = targetMonth.match(/^(\d{4})-(\d{2})$/);
    if (!m) {
      const err = new Error('Monthly budget period must use YYYY-MM format (e.g., 2026-12).');
      err.statusCode = 400;
      throw err;
    }
    const yr = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const periodStart = new Date(Date.UTC(yr, mo, 1, 0, 0, 0, 0));
    const periodEnd = new Date(Date.UTC(yr, mo + 1, 0, 23, 59, 59, 999));
    return {
      periodType: 'monthly',
      periodKey: targetMonth,
      financialYear: getFinancialYear(periodStart),
      periodStart,
      periodEnd,
    };
  }

  if (!fyMatch) {
    const err = new Error('Financial year must use YYYY-YY format (e.g., 2026-27).');
    err.statusCode = 400;
    throw err;
  }
  const startYr = parseInt(fyMatch[1], 10);

  if (periodType === 'quarterly') {
    const q = String(quarter || 'Q1').toUpperCase().trim();
    const qRanges = {
      Q1: { sm: 3, sy: startYr, em: 5, ey: startYr, ed: 30 },
      Q2: { sm: 6, sy: startYr, em: 8, ey: startYr, ed: 30 },
      Q3: { sm: 9, sy: startYr, em: 11, ey: startYr, ed: 31 },
      Q4: { sm: 0, sy: startYr + 1, em: 2, ey: startYr + 1, ed: 31 },
    };
    const cfg = qRanges[q];
    if (!cfg) {
      const err = new Error('Quarterly period must specify Q1, Q2, Q3, or Q4.');
      err.statusCode = 400;
      throw err;
    }
    const periodStart = new Date(Date.UTC(cfg.sy, cfg.sm, 1, 0, 0, 0, 0));
    const periodEnd = new Date(Date.UTC(cfg.ey, cfg.em, cfg.ed, 23, 59, 59, 999));
    return {
      periodType: 'quarterly',
      periodKey: `${q}-${cleanFY}`,
      financialYear: cleanFY,
      periodStart,
      periodEnd,
    };
  }

  const periodStart = new Date(Date.UTC(startYr, 3, 1, 0, 0, 0, 0)); // Apr 1
  const periodEnd = new Date(Date.UTC(startYr + 1, 2, 31, 23, 59, 59, 999)); // Mar 31
  return {
    periodType: 'yearly',
    periodKey: `FY${cleanFY}`,
    financialYear: cleanFY,
    periodStart,
    periodEnd,
  };
};

// ── Math Helpers (Zero-Division Safe) ────────────────────────────────────────

const computeMetrics = (plannedAmount, actualAmount, mode = 'expense') => {
  const planned = round2(plannedAmount || 0);
  const actual = round2(actualAmount || 0);
  const remaining = round2(planned - actual);
  const variance = round2(actual - planned);
  const utilizationPct = planned > 0 ? round2((actual / planned) * 100) : 0;
  const variancePct = planned > 0 ? round2((variance / planned) * 100) : 0;

  let budgetState = 'Within Budget';
  if (planned <= 0) {
    budgetState = actual > 0 ? 'Unbudgeted Spend' : 'No Budget';
  } else if (mode === 'income') {
    budgetState = actual >= planned ? 'Target Achieved' : utilizationPct >= 75 ? 'On Track' : 'Below Target';
  } else if (actual > planned) {
    budgetState = 'Over Budget';
  } else if (utilizationPct >= 85) {
    budgetState = 'Near Limit';
  } else {
    budgetState = 'Under Budget';
  }

  return {
    plannedAmount: planned,
    actualAmount: actual,
    remainingBudget: remaining,
    utilizationPct,
    variance,
    variancePct,
    budgetState,
  };
};

// ── Deduplicated Genuine Actual Cost & Income Engine ─────────────────────────
// Zero Double-Counting Architecture:
// 1) Posted Journal/Ledger entries (LedgerEntry where JournalEntry.status === 'Posted')
//    -> Captures Direct Journals, Paid Expenses, Accrued Expenses, Fixed Asset Depreciation (5300), Asset Disposal (4200)
// 2) Approved Unpaid Expenses WITHOUT accrualJournalEntryId (counts only balanceAmount = amount - paidAmount)
// 3) Posted/Received Purchase Bills net of Debit Notes, EXCLUDING bills capitalized as Fixed Assets -> mapped to 5002 Purchases/COGS
// 4) Issued Sales Invoices net of Credit Notes -> mapped to 4000 Sales Revenue (for Income budgets)

const collectPeriodActuals = async ({ fromDate, toDate, userId = null }) => {
  const sysAccs = await ensureBudgetSystemAccounts(userId);

  const dateFilterLedger = {};
  const dateFilterExp = {};
  const dateFilterBill = {};
  const dateFilterSale = {};
  if (fromDate) {
    const start = new Date(fromDate);
    dateFilterLedger.$gte = start;
    dateFilterExp.$gte = start;
    dateFilterBill.$gte = start;
    dateFilterSale.$gte = start;
  }
  if (toDate) {
    const end = new Date(toDate);
    dateFilterLedger.$lte = end;
    dateFilterExp.$lte = end;
    dateFilterBill.$lte = end;
    dateFilterSale.$lte = end;
  }

  const [
    accounts,
    postedJournals,
    approvedUnaccruedExpenses,
    activePurchases,
    capitalizedPurchaseDocs,
    activeSales,
  ] = await Promise.all([
    ChartAccount.find({}).select('code name accountType subType').lean(),
    JournalEntry.find({ status: 'Posted' }).select('_id voucherType reference').lean(),
    Expense.find({
      status: 'Approved',
      accrualJournalEntryId: null,
      ...(fromDate || toDate ? { expenseDate: dateFilterExp } : {}),
    })
      .select('expenseNumber title category amount paidAmount balanceAmount expenseAccount expenseDate')
      .lean(),
    Purchase.find({
      purchaseType: { $in: ['bill', 'debit_note'] },
      status: { $nin: ['draft', 'cancelled', 'reversed'] },
      ...(fromDate || toDate ? { billDate: dateFilterBill } : {}),
    })
      .select('billNumber purchaseType subtotal grandTotal totalTax billDate')
      .lean(),
    FixedAsset.find({ linkedPurchaseId: { $ne: null } }).select('linkedPurchaseId').lean(),
    Sale.find({
      saleType: { $in: ['invoice', 'credit_note'] },
      status: { $nin: ['draft', 'cancelled', 'reversed'] },
      ...(fromDate || toDate ? { invoiceDate: dateFilterSale } : {}),
    })
      .select('invoiceNumber saleType subtotal grandTotal totalTax invoiceDate')
      .lean(),
  ]);

  const accMap = new Map(accounts.map((a) => [String(a._id), a]));
  const postedJournalIds = postedJournals.map((j) => j._id);

  const ledgerRows = postedJournalIds.length
    ? await LedgerEntry.find({
        journalEntry: { $in: postedJournalIds },
        ...(fromDate || toDate ? { entryDate: dateFilterLedger } : {}),
      })
        .select('account debit credit entryDate entryNumber narration reference')
        .lean()
    : [];

  const capitalizedSet = new Set(capitalizedPurchaseDocs.map((f) => String(f.linkedPurchaseId)));

  const expenseByAccount = new Map();
  const incomeByAccount = new Map();
  const sourceBreakdown = {
    accountingAndDepreciation: 0,
    approvedUnpaidExpenses: 0,
    purchaseBillsNet: 0,
    salesRevenueNet: 0,
  };
  const monthlyTrendMap = new Map();

  const bumpMonth = (dateVal, expDelta, incDelta) => {
    if (!dateVal) return;
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const entry = monthlyTrendMap.get(key) || { month: key, actualExpense: 0, actualIncome: 0 };
    entry.actualExpense = round2(entry.actualExpense + expDelta);
    entry.actualIncome = round2(entry.actualIncome + incDelta);
    monthlyTrendMap.set(key, entry);
  };

  // 1) Accounting Ledger (includes Journals, Paid Expenses, Depreciation Expense 5300, Asset Disposal Gain/Loss 4200)
  for (const row of ledgerRows) {
    const acc = accMap.get(String(row.account));
    if (!acc) continue;
    const t = String(acc.accountType || '').toLowerCase();
    const idStr = String(acc._id);
    if (t === 'expense') {
      const net = round2(Number(row.debit || 0) - Number(row.credit || 0));
      expenseByAccount.set(idStr, round2((expenseByAccount.get(idStr) || 0) + net));
      sourceBreakdown.accountingAndDepreciation = round2(sourceBreakdown.accountingAndDepreciation + net);
      bumpMonth(row.entryDate, net, 0);
    } else if (t === 'income' || t === 'revenue') {
      const net = round2(Number(row.credit || 0) - Number(row.debit || 0));
      incomeByAccount.set(idStr, round2((incomeByAccount.get(idStr) || 0) + net));
      sourceBreakdown.accountingAndDepreciation = round2(sourceBreakdown.accountingAndDepreciation); // expense breakdown tracks cost
      bumpMonth(row.entryDate, 0, net);
    }
  }

  // 2) Approved Unpaid Expenses without accrualJournalEntryId (unpaid remainder only)
  const fallbackExpAccId = sysAccs.operatingExp?._id ? String(sysAccs.operatingExp._id) : null;
  for (const ex of approvedUnaccruedExpenses) {
    const unpaid = round2(Math.max(0, Number(ex.amount || 0) - Number(ex.paidAmount || 0)));
    if (unpaid <= 0) continue;
    const accId = ex.expenseAccount && accMap.has(String(ex.expenseAccount)) ? String(ex.expenseAccount) : fallbackExpAccId;
    if (!accId) continue;
    expenseByAccount.set(accId, round2((expenseByAccount.get(accId) || 0) + unpaid));
    sourceBreakdown.approvedUnpaidExpenses = round2(sourceBreakdown.approvedUnpaidExpenses + unpaid);
    bumpMonth(ex.expenseDate, unpaid, 0);
  }

  // 3) Operational Purchase Bills (net of debit notes & excluding bills capitalized into Fixed Assets)
  const cogsAccId = sysAccs.purchaseCogs?._id ? String(sysAccs.purchaseCogs._id) : fallbackExpAccId;
  for (const p of activePurchases) {
    if (p.purchaseType === 'bill' && capitalizedSet.has(String(p._id))) continue;
    const netAmt = round2(
      p.subtotal !== undefined && p.subtotal > 0 ? Number(p.subtotal) : Math.max(0, Number(p.grandTotal || 0) - Number(p.totalTax || 0))
    );
    const signed = p.purchaseType === 'debit_note' ? -netAmt : netAmt;
    if (cogsAccId) {
      expenseByAccount.set(cogsAccId, round2((expenseByAccount.get(cogsAccId) || 0) + signed));
    }
    sourceBreakdown.purchaseBillsNet = round2(sourceBreakdown.purchaseBillsNet + signed);
    bumpMonth(p.billDate, signed, 0);
  }

  // 4) Issued Sales Invoices (net of credit notes, pre-tax subtotal)
  const revAccId = sysAccs.salesRev?._id ? String(sysAccs.salesRev._id) : null;
  for (const s of activeSales) {
    const netAmt = round2(
      s.subtotal !== undefined && s.subtotal > 0 ? Number(s.subtotal) : Math.max(0, Number(s.grandTotal || 0) - Number(s.totalTax || 0))
    );
    const signed = s.saleType === 'credit_note' ? -netAmt : netAmt;
    if (revAccId) {
      incomeByAccount.set(revAccId, round2((incomeByAccount.get(revAccId) || 0) + signed));
    }
    sourceBreakdown.salesRevenueNet = round2(sourceBreakdown.salesRevenueNet + signed);
    bumpMonth(s.invoiceDate, 0, signed);
  }

  const totalActualExpense = round2(Array.from(expenseByAccount.values()).reduce((s, v) => s + v, 0));
  const totalActualIncome = round2(Array.from(incomeByAccount.values()).reduce((s, v) => s + v, 0));

  return {
    accMap,
    expenseByAccount,
    incomeByAccount,
    totalActualExpense,
    totalActualIncome,
    sourceBreakdown,
    monthlyTrend: Array.from(monthlyTrendMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
};

// ── Cost Centres CRUD & Allocation Stats ─────────────────────────────────────

const listCostCentres = async ({ search, isActive, page = 1, limit = 15 } = {}, userId = null) => {
  const filter = {};
  if (isActive === 'true' || isActive === true) filter.isActive = true;
  if (isActive === 'false' || isActive === false) filter.isActive = false;
  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ code: rx }, { name: rx }, { department: rx }, { branch: rx }, { managerName: rx }];
  }

  const skip = (page - 1) * limit;
  const [centres, total, officialBudgets, periodActuals] = await Promise.all([
    CostCentre.find(filter)
      .populate('manager', 'name email role')
      .populate('parentCostCentre', 'code name')
      .populate('mappedAccounts', 'code name accountType')
      .sort({ isActive: -1, code: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CostCentre.countDocuments(filter),
    Budget.find({ status: { $in: ['Approved', 'Active'] } }).lean(),
    collectPeriodActuals({ userId }),
  ]);

  const budgetByCc = new Map();
  for (const b of officialBudgets) {
    for (const line of b.lines || []) {
      const ccId = String(line.costCentre);
      budgetByCc.set(ccId, round2((budgetByCc.get(ccId) || 0) + Number(line.plannedAmount || 0)));
    }
  }

  const enriched = centres.map((cc) => {
    const allocatedBudget = round2(budgetByCc.get(String(cc._id)) || 0);
    let actualSpending = 0;
    for (const acc of cc.mappedAccounts || []) {
      actualSpending = round2(actualSpending + (periodActuals.expenseByAccount.get(String(acc._id)) || 0));
    }
    const metrics = computeMetrics(allocatedBudget, actualSpending, 'expense');
    return {
      ...cc,
      allocatedBudget,
      actualSpending,
      remainingBalance: metrics.remainingBudget,
      utilizationPct: metrics.utilizationPct,
    };
  });

  return {
    records: enriched,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
};

const getCostCentreById = async (id, userId) => {
  const cc = await CostCentre.findById(id)
    .populate('manager', 'name email role')
    .populate('parentCostCentre', 'code name')
    .populate('mappedAccounts', 'code name accountType')
    .lean();
  if (!cc) {
    const err = new Error('Cost Centre not found.');
    err.statusCode = 404;
    throw err;
  }

  const [children, linkedBudgets, actuals] = await Promise.all([
    CostCentre.find({ parentCostCentre: cc._id }).select('code name department isActive').lean(),
    Budget.find({ $or: [{ costCentre: cc._id }, { 'lines.costCentre': cc._id }] })
      .sort({ createdAt: -1 })
      .lean(),
    collectPeriodActuals({ userId }),
  ]);

  const accountBreakdown = (cc.mappedAccounts || []).map((acc) => ({
    accountId: acc._id,
    code: acc.code,
    name: acc.name,
    accountType: acc.accountType,
    actualExpense: round2(actuals.expenseByAccount.get(String(acc._id)) || 0),
    actualIncome: round2(actuals.incomeByAccount.get(String(acc._id)) || 0),
  }));

  let allocatedBudget = 0;
  for (const b of linkedBudgets) {
    if (!['Approved', 'Active'].includes(b.status)) continue;
    for (const line of b.lines || []) {
      if (String(line.costCentre) === String(cc._id)) {
        allocatedBudget = round2(allocatedBudget + Number(line.plannedAmount || 0));
      }
    }
  }
  const actualSpending = round2(accountBreakdown.reduce((s, a) => s + a.actualExpense, 0));

  return {
    record: {
      ...cc,
      allocatedBudget,
      actualSpending,
      ...computeMetrics(allocatedBudget, actualSpending, 'expense'),
    },
    children,
    linkedBudgets,
    accountBreakdown,
  };
};

const createCostCentre = async (payload, user) => {
  const requestedCode = String(payload.code || '').trim().toUpperCase();
  const code = requestedCode || (await generateSequentialCode(CostCentre, 'code', 'CC-'));

  const dup = await CostCentre.findOne({ code }).lean();
  if (dup) {
    const err = new Error(`Cost Centre code "${code}" already exists.`);
    err.statusCode = 409;
    throw err;
  }

  let managerName = '';
  if (payload.manager) {
    const mgr = await User.findById(payload.manager).select('name').lean();
    if (!mgr) {
      const err = new Error('Selected manager was not found.');
      err.statusCode = 404;
      throw err;
    }
    managerName = mgr.name;
  }

  let parentCostCentreName = '';
  if (payload.parentCostCentre) {
    const parent = await CostCentre.findById(payload.parentCostCentre).select('name code').lean();
    if (!parent) {
      const err = new Error('Selected parent Cost Centre was not found.');
      err.statusCode = 404;
      throw err;
    }
    parentCostCentreName = `${parent.code} - ${parent.name}`;
  }

  const doc = await CostCentre.create({
    code,
    name: String(payload.name || '').trim(),
    description: payload.description || '',
    department: payload.department || '',
    branch: payload.branch || '',
    businessUnit: payload.businessUnit || '',
    manager: payload.manager || null,
    managerName,
    parentCostCentre: payload.parentCostCentre || null,
    parentCostCentreName,
    mappedAccounts: Array.isArray(payload.mappedAccounts) ? [...new Set(payload.mappedAccounts.filter(Boolean))] : [],
    company: payload.company || null,
    isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    createdBy: user._id,
    updatedBy: user._id,
  });

  await logBudgetAudit({
    action: 'create',
    voucherType: 'cost_centre',
    voucherId: doc._id,
    voucherNumber: doc.code,
    details: `Created Cost Centre "${doc.name}" (${doc.department || 'General'})`,
    userId: user._id,
  });

  return CostCentre.findById(doc._id)
    .populate('manager', 'name email')
    .populate('parentCostCentre', 'code name')
    .populate('mappedAccounts', 'code name accountType')
    .lean();
};

const updateCostCentre = async (id, payload, user) => {
  const cc = await CostCentre.findById(id);
  if (!cc) {
    const err = new Error('Cost Centre not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.parentCostCentre && String(payload.parentCostCentre) === String(id)) {
    const err = new Error('A Cost Centre cannot be its own parent.');
    err.statusCode = 400;
    throw err;
  }

  if (payload.code && payload.code.trim().toUpperCase() !== cc.code) {
    const nextCode = payload.code.trim().toUpperCase();
    const dup = await CostCentre.findOne({ code: nextCode, _id: { $ne: id } }).lean();
    if (dup) {
      const err = new Error(`Cost Centre code "${nextCode}" is already in use.`);
      err.statusCode = 409;
      throw err;
    }
    cc.code = nextCode;
  }

  if (payload.name !== undefined) cc.name = String(payload.name).trim();
  if (payload.description !== undefined) cc.description = payload.description;
  if (payload.department !== undefined) cc.department = payload.department;
  if (payload.branch !== undefined) cc.branch = payload.branch;
  if (payload.businessUnit !== undefined) cc.businessUnit = payload.businessUnit;
  if (payload.isActive !== undefined) cc.isActive = Boolean(payload.isActive);
  if (Array.isArray(payload.mappedAccounts)) {
    cc.mappedAccounts = [...new Set(payload.mappedAccounts.filter(Boolean))];
  }

  if (payload.manager !== undefined) {
    cc.manager = payload.manager || null;
    if (payload.manager) {
      const mgr = await User.findById(payload.manager).select('name').lean();
      cc.managerName = mgr?.name || '';
    } else {
      cc.managerName = '';
    }
  }

  if (payload.parentCostCentre !== undefined) {
    cc.parentCostCentre = payload.parentCostCentre || null;
    if (payload.parentCostCentre) {
      const parent = await CostCentre.findById(payload.parentCostCentre).select('code name parentCostCentre').lean();
      if (!parent) {
        const err = new Error('Parent Cost Centre not found.');
        err.statusCode = 404;
        throw err;
      }
      if (String(parent.parentCostCentre) === String(id)) {
        const err = new Error('Circular parent-child Cost Centre hierarchy is not allowed.');
        err.statusCode = 400;
        throw err;
      }
      cc.parentCostCentreName = `${parent.code} - ${parent.name}`;
    } else {
      cc.parentCostCentreName = '';
    }
  }

  cc.updatedBy = user._id;
  await cc.save();

  await logBudgetAudit({
    action: 'update',
    voucherType: 'cost_centre',
    voucherId: cc._id,
    voucherNumber: cc.code,
    details: `Updated Cost Centre "${cc.name}"`,
    userId: user._id,
  });

  return cc;
};

const deactivateOrDeleteCostCentre = async (id, user, { forceDeactivate = false } = {}) => {
  const cc = await CostCentre.findById(id);
  if (!cc) {
    const err = new Error('Cost Centre not found.');
    err.statusCode = 404;
    throw err;
  }

  const [usedInBudget, childCount] = await Promise.all([
    Budget.countDocuments({ $or: [{ costCentre: id }, { 'lines.costCentre': id }] }),
    CostCentre.countDocuments({ parentCostCentre: id }),
  ]);

  const hasMappedTx = (cc.mappedAccounts || []).length > 0 && (await LedgerEntry.countDocuments({ account: { $in: cc.mappedAccounts } })) > 0;

  if (forceDeactivate || usedInBudget > 0 || childCount > 0 || hasMappedTx) {
    if (!forceDeactivate && (usedInBudget > 0 || childCount > 0 || hasMappedTx)) {
      const err = new Error(
        `Cannot permanently delete Cost Centre ${cc.code}: referenced in ${usedInBudget} budget(s), ${childCount} child centre(s), or posted transactions. Deactivate it instead.`
      );
      err.statusCode = 409;
      throw err;
    }
    cc.isActive = false;
    cc.updatedBy = user._id;
    await cc.save();
    await logBudgetAudit({
      action: 'update',
      voucherType: 'cost_centre',
      voucherId: cc._id,
      voucherNumber: cc.code,
      details: `Deactivated Cost Centre "${cc.name}"`,
      userId: user._id,
    });
    return { mode: 'deactivated', record: cc };
  }

  await CostCentre.deleteOne({ _id: id });
  await logBudgetAudit({
    action: 'delete_draft',
    voucherType: 'cost_centre',
    voucherId: cc._id,
    voucherNumber: cc.code,
    details: `Deleted unused Cost Centre "${cc.name}"`,
    userId: user._id,
  });
  return { mode: 'deleted', record: cc };
};

// ── Budgets CRUD, Revisions & Workflow ───────────────────────────────────────

const normalizeBudgetLines = async (rawLines = []) => {
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    const err = new Error('At least one budget line item is required.');
    err.statusCode = 400;
    throw err;
  }

  const ccIds = [...new Set(rawLines.map((l) => String(l.costCentre || '')).filter(Boolean))];
  const accIds = [...new Set(rawLines.map((l) => String(l.account || '')).filter(Boolean))];

  const [ccs, accs] = await Promise.all([
    CostCentre.find({ _id: { $in: ccIds } }).lean(),
    ChartAccount.find({ _id: { $in: accIds } }).lean(),
  ]);
  const ccMap = new Map(ccs.map((c) => [String(c._id), c]));
  const accMap = new Map(accs.map((a) => [String(a._id), a]));

  let totalPlannedExpense = 0;
  let totalPlannedIncome = 0;
  const lines = rawLines.map((raw, idx) => {
    const cc = ccMap.get(String(raw.costCentre || ''));
    if (!cc) {
      const err = new Error(`Line ${idx + 1}: Selected Cost Centre does not exist.`);
      err.statusCode = 400;
      throw err;
    }
    const acc = accMap.get(String(raw.account || ''));
    if (!acc) {
      const err = new Error(`Line ${idx + 1}: Selected Ledger Account does not exist.`);
      err.statusCode = 400;
      throw err;
    }
    const plannedAmount = round2(raw.plannedAmount);
    if (!(plannedAmount > 0)) {
      const err = new Error(`Line ${idx + 1}: Planned amount must be greater than 0.`);
      err.statusCode = 400;
      throw err;
    }
    const lineType =
      raw.lineType === 'income' || ['income', 'revenue'].includes(String(acc.accountType || '').toLowerCase())
        ? 'income'
        : 'expense';

    if (lineType === 'income') totalPlannedIncome = round2(totalPlannedIncome + plannedAmount);
    else totalPlannedExpense = round2(totalPlannedExpense + plannedAmount);

    return {
      lineType,
      costCentre: cc._id,
      costCentreCode: cc.code,
      costCentreName: cc.name,
      account: acc._id,
      accountCode: acc.code,
      accountName: acc.name,
      plannedAmount,
      notes: String(raw.notes || '').trim(),
    };
  });

  const totalAllocatedBudget = round2(totalPlannedExpense + totalPlannedIncome);
  return { lines, totalPlannedExpense, totalPlannedIncome, totalAllocatedBudget };
};

const enrichBudgetWithActuals = async (budgetDoc, userId = null) => {
  const actuals = await collectPeriodActuals({
    fromDate: budgetDoc.periodStart,
    toDate: budgetDoc.periodEnd,
    userId,
  });

  let actualExpense = 0;
  let actualIncome = 0;

  const enrichedLines = (budgetDoc.lines || []).map((line) => {
    const accId = String(line.account?._id || line.account);
    const actualAmt =
      line.lineType === 'income'
        ? round2(actuals.incomeByAccount.get(accId) || 0)
        : round2(actuals.expenseByAccount.get(accId) || 0);

    if (line.lineType === 'income') actualIncome = round2(actualIncome + actualAmt);
    else actualExpense = round2(actualExpense + actualAmt);

    return {
      ...line,
      ...computeMetrics(line.plannedAmount, actualAmt, line.lineType),
    };
  });

  // Deduplicate actuals if multiple lines in same budget share one account
  const uniqueExpAccs = [...new Set(enrichedLines.filter((l) => l.lineType !== 'income').map((l) => String(l.account?._id || l.account)))];
  const uniqueIncAccs = [...new Set(enrichedLines.filter((l) => l.lineType === 'income').map((l) => String(l.account?._id || l.account)))];

  const dedupActualExpense = round2(uniqueExpAccs.reduce((s, a) => s + (actuals.expenseByAccount.get(a) || 0), 0));
  const dedupActualIncome = round2(uniqueIncAccs.reduce((s, a) => s + (actuals.incomeByAccount.get(a) || 0), 0));

  const expMetrics = computeMetrics(budgetDoc.totalPlannedExpense || 0, dedupActualExpense, 'expense');
  const incMetrics = computeMetrics(budgetDoc.totalPlannedIncome || 0, dedupActualIncome, 'income');

  const overallPlanned = round2(budgetDoc.totalPlannedExpense > 0 ? budgetDoc.totalPlannedExpense : budgetDoc.totalAllocatedBudget);
  const overallActual = budgetDoc.totalPlannedExpense > 0 ? dedupActualExpense : dedupActualIncome;
  const overallMetrics = computeMetrics(
    overallPlanned,
    overallActual,
    budgetDoc.totalPlannedExpense > 0 ? 'expense' : 'income'
  );

  return {
    ...budgetDoc,
    lines: enrichedLines,
    actualExpense: dedupActualExpense,
    actualIncome: dedupActualIncome,
    remainingBudget: overallMetrics.remainingBudget,
    utilizationPct: overallMetrics.utilizationPct,
    variance: overallMetrics.variance,
    variancePct: overallMetrics.variancePct,
    budgetHealth: overallMetrics.budgetState,
    expenseMetrics: expMetrics,
    incomeMetrics: incMetrics,
  };
};

const createBudget = async (payload, user) => {
  const periodInfo = resolveBudgetPeriod({
    periodType: payload.periodType || 'yearly',
    financialYear: payload.financialYear,
    month: payload.month,
    quarter: payload.quarter,
  });

  const { lines, totalPlannedExpense, totalPlannedIncome, totalAllocatedBudget } = await normalizeBudgetLines(payload.lines);

  const primaryCcId = payload.costCentre || lines[0]?.costCentre || null;
  let primaryCcName = '';
  let department = payload.department || '';
  if (primaryCcId) {
    const cc = await CostCentre.findById(primaryCcId).lean();
    if (cc) {
      primaryCcName = `${cc.code} - ${cc.name}`;
      if (!department) department = cc.department || '';
    }
  }

  let companyName = '';
  if (payload.company) {
    const comp = await Company.findById(payload.company).select('name').lean();
    if (comp) companyName = comp.name;
  }

  if (!payload.allowMultipleVersions) {
    const dupFilter = {
      financialYear: periodInfo.financialYear,
      periodKey: periodInfo.periodKey,
      costCentre: primaryCcId,
      status: { $nin: ['Rejected', 'Closed'] },
    };
    const dup = await Budget.findOne(dupFilter).lean();
    if (dup) {
      const err = new Error(
        `Duplicate budget blocked: ${dup.budgetCode} already covers "${primaryCcName || 'Company-Wide'}" for ${periodInfo.periodKey}.`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  const budgetCode =
    String(payload.budgetCode || '').trim().toUpperCase() ||
    (await generateSequentialCode(Budget, 'budgetCode', 'BUD-2627-'));

  const codeDup = await Budget.findOne({ budgetCode }).lean();
  if (codeDup) {
    const err = new Error(`Budget code "${budgetCode}" already exists.`);
    err.statusCode = 409;
    throw err;
  }

  const budget = await Budget.create({
    budgetCode,
    name: String(payload.name || '').trim(),
    description: payload.description || '',
    ...periodInfo,
    company: payload.company || null,
    companyName,
    costCentre: primaryCcId,
    costCentreName: primaryCcName,
    department,
    lines,
    totalPlannedExpense,
    totalPlannedIncome,
    totalAllocatedBudget,
    version: 1,
    allowMultipleVersions: Boolean(payload.allowMultipleVersions),
    status: 'Draft',
    revisions: [
      {
        version: 1,
        editedAt: new Date(),
        editedBy: user._id,
        editedByName: user.name,
        previousTotal: 0,
        newTotal: totalAllocatedBudget,
        summary: 'Initial draft budget created',
      },
    ],
    createdBy: user._id,
    updatedBy: user._id,
  });

  await logBudgetAudit({
    action: 'create_draft',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Created draft budget "${budget.name}" (${budget.periodKey})`,
    amount: totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const updateBudget = async (id, payload, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }

  if (['Approved', 'Active', 'Closed'].includes(budget.status)) {
    const err = new Error(
      `Budget ${budget.budgetCode} is ${budget.status} and cannot be edited directly. Authorized admins must use the Revision workflow.`
    );
    err.statusCode = 409;
    throw err;
  }

  if (payload.name !== undefined) budget.name = String(payload.name).trim();
  if (payload.description !== undefined) budget.description = payload.description;
  if (payload.department !== undefined) budget.department = payload.department;
  if (payload.periodType || payload.financialYear || payload.month || payload.quarter) {
    const p = resolveBudgetPeriod({
      periodType: payload.periodType || budget.periodType,
      financialYear: payload.financialYear || budget.financialYear,
      month: payload.month,
      quarter: payload.quarter,
    });
    budget.periodType = p.periodType;
    budget.periodKey = p.periodKey;
    budget.financialYear = p.financialYear;
    budget.periodStart = p.periodStart;
    budget.periodEnd = p.periodEnd;
  }

  const prevTotal = budget.totalAllocatedBudget;
  if (Array.isArray(payload.lines)) {
    const norm = await normalizeBudgetLines(payload.lines);
    budget.lines = norm.lines;
    budget.totalPlannedExpense = norm.totalPlannedExpense;
    budget.totalPlannedIncome = norm.totalPlannedIncome;
    budget.totalAllocatedBudget = norm.totalAllocatedBudget;
    if (norm.lines[0]?.costCentre) {
      budget.costCentre = payload.costCentre || norm.lines[0].costCentre;
      const cc = await CostCentre.findById(budget.costCentre).select('code name').lean();
      if (cc) budget.costCentreName = `${cc.code} - ${cc.name}`;
    }
  }

  if (budget.status === 'Rejected') {
    budget.status = 'Draft';
  }
  budget.updatedBy = user._id;
  budget.revisions.push({
    version: budget.version,
    editedAt: new Date(),
    editedBy: user._id,
    editedByName: user.name,
    previousTotal: prevTotal,
    newTotal: budget.totalAllocatedBudget,
    summary: payload.revisionSummary || 'Updated draft budget lines',
  });

  await budget.save();

  await logBudgetAudit({
    action: 'update_draft',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Updated draft budget ${budget.budgetCode}`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const deleteDraftBudget = async (id, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (budget.status !== 'Draft') {
    const err = new Error(`Only Draft budgets can be deleted (current status: ${budget.status}).`);
    err.statusCode = 409;
    throw err;
  }

  await Budget.deleteOne({ _id: id });
  await logBudgetAudit({
    action: 'delete_draft',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Deleted draft budget "${budget.name}"`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });
  return budget;
};

const submitBudget = async (id, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (!['Draft', 'Rejected'].includes(budget.status)) {
    const err = new Error(`Only Draft or Rejected budgets can be submitted for approval (current: ${budget.status}).`);
    err.statusCode = 409;
    throw err;
  }
  const prevStatus = budget.status;
  budget.status = 'Pending Approval';
  budget.submittedBy = user._id;
  budget.submittedAt = new Date();
  budget.updatedBy = user._id;
  await budget.save();

  await logBudgetAudit({
    action: prevStatus === 'Rejected' ? 'resubmit' : 'submit',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Submitted budget ${budget.budgetCode} for approval`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const approveBudget = async (id, { approvalNotes = '', activateImmediately = true } = {}, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (budget.status !== 'Pending Approval') {
    const err = new Error(`Only Pending Approval budgets can be approved (current: ${budget.status}).`);
    err.statusCode = 409;
    throw err;
  }

  budget.status = activateImmediately ? 'Active' : 'Approved';
  budget.approvedBy = user._id;
  budget.approvedByName = user.name;
  budget.approvedAt = new Date();
  budget.approvalNotes = String(approvalNotes || '').trim();
  if (activateImmediately) budget.activatedAt = new Date();
  budget.updatedBy = user._id;
  await budget.save();

  await logBudgetAudit({
    action: 'approve',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Approved budget ${budget.budgetCode} (${budget.status})`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const rejectBudget = async (id, { rejectionReason }, user) => {
  const reason = String(rejectionReason || '').trim();
  if (!reason) {
    const err = new Error('Rejection reason is required.');
    err.statusCode = 400;
    throw err;
  }
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (budget.status !== 'Pending Approval') {
    const err = new Error(`Only Pending Approval budgets can be rejected (current: ${budget.status}).`);
    err.statusCode = 409;
    throw err;
  }

  budget.status = 'Rejected';
  budget.rejectedBy = user._id;
  budget.rejectedByName = user.name;
  budget.rejectedAt = new Date();
  budget.rejectionReason = reason;
  budget.updatedBy = user._id;
  await budget.save();

  await logBudgetAudit({
    action: 'reject',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Rejected budget ${budget.budgetCode}: ${reason}`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const transitionBudgetState = async (id, targetStatus, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (targetStatus === 'Active') {
    if (budget.status !== 'Approved') {
      const err = new Error(`Only Approved budgets can be activated (current: ${budget.status}).`);
      err.statusCode = 409;
      throw err;
    }
    budget.status = 'Active';
    budget.activatedAt = new Date();
  } else if (targetStatus === 'Closed') {
    if (!['Approved', 'Active'].includes(budget.status)) {
      const err = new Error(`Only Approved or Active budgets can be closed (current: ${budget.status}).`);
      err.statusCode = 409;
      throw err;
    }
    budget.status = 'Closed';
    budget.closedAt = new Date();
    budget.closedBy = user._id;
  }
  budget.updatedBy = user._id;
  await budget.save();

  await logBudgetAudit({
    action: targetStatus === 'Active' ? 'activate' : 'close',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Marked budget ${budget.budgetCode} as ${targetStatus}`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

const reviseApprovedBudget = async (id, payload, user) => {
  const budget = await Budget.findById(id);
  if (!budget) {
    const err = new Error('Budget not found.');
    err.statusCode = 404;
    throw err;
  }
  if (!['Approved', 'Active'].includes(budget.status)) {
    const err = new Error('Only Approved or Active budgets require a formal revision.');
    err.statusCode = 409;
    throw err;
  }
  const summary = String(payload.revisionSummary || '').trim();
  if (!summary) {
    const err = new Error('Revision summary / justification is required to revise an approved budget.');
    err.statusCode = 400;
    throw err;
  }

  const prevTotal = budget.totalAllocatedBudget;
  if (Array.isArray(payload.lines) && payload.lines.length > 0) {
    const norm = await normalizeBudgetLines(payload.lines);
    budget.lines = norm.lines;
    budget.totalPlannedExpense = norm.totalPlannedExpense;
    budget.totalPlannedIncome = norm.totalPlannedIncome;
    budget.totalAllocatedBudget = norm.totalAllocatedBudget;
  }
  budget.version = (budget.version || 1) + 1;
  budget.revisions.push({
    version: budget.version,
    editedAt: new Date(),
    editedBy: user._id,
    editedByName: user.name,
    previousTotal: prevTotal,
    newTotal: budget.totalAllocatedBudget,
    summary,
  });
  budget.updatedBy = user._id;
  await budget.save();

  await logBudgetAudit({
    action: 'revise',
    voucherType: 'budget',
    voucherId: budget._id,
    voucherNumber: budget.budgetCode,
    details: `Revised ${budget.budgetCode} to v${budget.version}: ${summary}`,
    amount: budget.totalAllocatedBudget,
    userId: user._id,
  });

  return enrichBudgetWithActuals(budget.toObject(), user._id);
};

// ── Cost Analysis Dashboard & Variance Analytics ─────────────────────────────

const buildCostAnalysis = async (
  { financialYear, periodType = 'yearly', month, quarter, fromDate, toDate, costCentreId, accountId } = {},
  userId = null
) => {
  let rangeStart = fromDate ? new Date(fromDate) : null;
  let rangeEnd = toDate ? new Date(toDate) : null;
  let resolvedPeriod = null;

  if (!rangeStart && !rangeEnd) {
    resolvedPeriod = resolveBudgetPeriod({
      periodType: periodType || 'yearly',
      financialYear: financialYear || getFinancialYear(new Date()),
      month,
      quarter,
    });
    rangeStart = resolvedPeriod.periodStart;
    rangeEnd = resolvedPeriod.periodEnd;
  }

  const budgetFilter = {
    status: { $in: ['Approved', 'Active', 'Closed'] },
    periodStart: { $lte: rangeEnd },
    periodEnd: { $gte: rangeStart },
  };
  if (financialYear && financialYear !== 'all') budgetFilter.financialYear = financialYear;
  if (costCentreId && costCentreId !== 'all') {
    budgetFilter.$or = [{ costCentre: costCentreId }, { 'lines.costCentre': costCentreId }];
  }

  const [officialBudgets, costCentres, actuals] = await Promise.all([
    Budget.find(budgetFilter).lean(),
    CostCentre.find({ isActive: { $ne: false } }).populate('mappedAccounts', 'code name accountType').lean(),
    collectPeriodActuals({ fromDate: rangeStart, toDate: rangeEnd, userId }),
  ]);

  // 1) Aggregate Official Approved Budget per Cost Centre & per Account
  const plannedByCc = new Map();
  const plannedExpByAcc = new Map();
  const plannedIncByAcc = new Map();
  let totalApprovedExpenseBudget = 0;
  let totalApprovedIncomeBudget = 0;

  for (const b of officialBudgets) {
    for (const line of b.lines || []) {
      const ccId = String(line.costCentre);
      const accId = String(line.account);
      if (costCentreId && costCentreId !== 'all' && ccId !== String(costCentreId)) continue;
      if (accountId && accountId !== 'all' && accId !== String(accountId)) continue;

      const amt = round2(line.plannedAmount);
      if (line.lineType === 'income') {
        totalApprovedIncomeBudget = round2(totalApprovedIncomeBudget + amt);
        plannedIncByAcc.set(accId, round2((plannedIncByAcc.get(accId) || 0) + amt));
      } else {
        totalApprovedExpenseBudget = round2(totalApprovedExpenseBudget + amt);
        plannedExpByAcc.set(accId, round2((plannedExpByAcc.get(accId) || 0) + amt));
        plannedByCc.set(ccId, round2((plannedByCc.get(ccId) || 0) + amt));
      }
    }
  }

  // 2) Cost Analysis by Cost Centre
  const byCostCentre = [];
  for (const cc of costCentres) {
    const ccId = String(cc._id);
    if (costCentreId && costCentreId !== 'all' && ccId !== String(costCentreId)) continue;
    const planned = round2(plannedByCc.get(ccId) || 0);

    // Unique accounts from either CC mapping or budget lines on this CC
    const ccAccIds = new Set((cc.mappedAccounts || []).map((a) => String(a._id)));
    for (const b of officialBudgets) {
      for (const line of b.lines || []) {
        if (String(line.costCentre) === ccId && line.lineType !== 'income') {
          ccAccIds.add(String(line.account));
        }
      }
    }

    let actual = 0;
    for (const aid of ccAccIds) {
      if (accountId && accountId !== 'all' && aid !== String(accountId)) continue;
      actual = round2(actual + (actuals.expenseByAccount.get(aid) || 0));
    }

    if (planned > 0 || actual > 0) {
      byCostCentre.push({
        costCentreId: cc._id,
        code: cc.code,
        name: cc.name,
        department: cc.department || 'General',
        branch: cc.branch || '',
        ...computeMetrics(planned, actual, 'expense'),
      });
    }
  }
  byCostCentre.sort((a, b) => b.actualAmount - a.actualAmount);

  // 3) Cost Analysis by Account (deduplicated across company)
  const allAccIds = new Set([
    ...Array.from(plannedExpByAcc.keys()),
    ...Array.from(actuals.expenseByAccount.keys()),
  ]);

  const byAccount = [];
  let filteredActualExpenseTotal = 0;
  for (const aid of allAccIds) {
    if (accountId && accountId !== 'all' && aid !== String(accountId)) continue;
    const acc = actuals.accMap.get(aid);
    const planned = round2(plannedExpByAcc.get(aid) || 0);
    const actual = round2(actuals.expenseByAccount.get(aid) || 0);
    if (planned <= 0 && actual <= 0) continue;
    filteredActualExpenseTotal = round2(filteredActualExpenseTotal + actual);
    byAccount.push({
      accountId: aid,
      accountCode: acc?.code || '',
      accountName: acc?.name || 'Operating Account',
      accountType: acc?.accountType || 'Expense',
      ...computeMetrics(planned, actual, 'expense'),
    });
  }
  byAccount.sort((a, b) => b.actualAmount - a.actualAmount);

  // 4) Department Summary (rollup by Cost Centre department)
  const deptMap = new Map();
  for (const row of byCostCentre) {
    const dept = row.department || 'General';
    const d = deptMap.get(dept) || { department: dept, plannedAmount: 0, actualAmount: 0 };
    d.plannedAmount = round2(d.plannedAmount + row.plannedAmount);
    d.actualAmount = round2(d.actualAmount + row.actualAmount);
    deptMap.set(dept, d);
  }
  const byDepartment = Array.from(deptMap.values()).map((d) => ({
    ...d,
    ...computeMetrics(d.plannedAmount, d.actualAmount, 'expense'),
  }));

  // 5) Over-Budget & Under-Budget Categories
  const overBudgetAccounts = byAccount.filter((a) => a.plannedAmount > 0 && a.actualAmount > a.plannedAmount);
  const underBudgetAccounts = byAccount.filter((a) => a.plannedAmount > 0 && a.actualAmount <= a.plannedAmount);
  const overBudgetCostCentres = byCostCentre.filter((c) => c.plannedAmount > 0 && c.actualAmount > c.plannedAmount);

  const summary = computeMetrics(totalApprovedExpenseBudget, filteredActualExpenseTotal, 'expense');
  const incomeSummary = computeMetrics(totalApprovedIncomeBudget, actuals.totalActualIncome, 'income');

  return {
    period: {
      periodType,
      financialYear: resolvedPeriod?.financialYear || financialYear || getFinancialYear(rangeStart),
      periodKey: resolvedPeriod?.periodKey || 'Custom Range',
      fromDate: rangeStart,
      toDate: rangeEnd,
    },
    summary: {
      ...summary,
      approvedIncomeBudget: totalApprovedIncomeBudget,
      actualIncome: actuals.totalActualIncome,
      incomeVariance: incomeSummary.variance,
      incomeUtilizationPct: incomeSummary.utilizationPct,
      activeBudgetsCount: officialBudgets.length,
      overBudgetCount: overBudgetAccounts.length + overBudgetCostCentres.length,
      costCentresCount: costCentres.length,
    },
    sourceBreakdown: actuals.sourceBreakdown,
    byCostCentre,
    byAccount,
    byDepartment,
    overBudgetAccounts,
    underBudgetAccounts,
    overBudgetCostCentres,
    highestSpendingCostCentres: byCostCentre.slice(0, 5),
    monthlyTrend: actuals.monthlyTrend,
  };
};

module.exports = {
  ensureBudgetSystemAccounts,
  resolveBudgetPeriod,
  computeMetrics,
  collectPeriodActuals,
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
};
