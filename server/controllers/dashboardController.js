const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const GstTransaction = require('../models/GstTransaction');
const TdsTcsTransaction = require('../models/TdsTcsTransaction');
const Expense = require('../models/Expense');
const FixedAsset = require('../models/FixedAsset');
const { buildCostAnalysis } = require('../services/budgetCostingService');
const User = require('../models/User');
const DashboardAlertState = require('../models/DashboardAlertState');
const { successResponse, errorResponse } = require('../utils/response');

const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

const getDateCutoff = (range) => {
  const now = new Date();
  switch (range) {
    case '7d':
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case '30d':
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    case '90d':
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case '1y':
      return new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    default:
      return null;
  }
};

const SEVERITY_RANK = { critical: 0, warning: 1, info: 2 };

/**
 * Derive live business, credit, compliance, and team alerts from MongoDB records
 * and merge persisted acknowledgement states.
 */
const buildLiveAlerts = async (reqUser) => {
  const isAdminUser = ['super_admin', 'admin'].includes(reqUser?.role);

  const [customers, users, savedStates] = await Promise.all([
    Customer.find({})
      .select('name phone email gstin billingAddress creditLimit openingBalance balanceType isActive updatedAt createdAt')
      .lean(),
    isAdminUser
      ? User.find({}).select('name email role isActive emailVerified createdAt').lean()
      : User.find({ _id: reqUser?._id }).select('name email role isActive emailVerified createdAt').lean(),
    DashboardAlertState.find({}).populate('acknowledgedBy', 'name email').lean(),
  ]);

  const stateMap = new Map(savedStates.map((s) => [s.alertKey, s]));
  const rawAlerts = [];

  for (const c of customers) {
    const cid = String(c._id);
    const bal = roundMoney(c.openingBalance);
    const limit = roundMoney(c.creditLimit);

    if (c.isActive && c.balanceType === 'receivable' && limit > 0) {
      const pct = Math.round((bal / limit) * 100);
      if (bal >= limit) {
        rawAlerts.push({
          alertKey: `credit-exceeded-${cid}`,
          severity: 'critical',
          category: 'Credit Risk',
          title: `Credit limit ${bal > limit ? 'exceeded' : 'reached'}: ${c.name}`,
          description: `Receivable balance of ₹${bal.toLocaleString('en-IN')} vs ₹${limit.toLocaleString('en-IN')} credit limit (${pct}% used).`,
          entityType: 'customer',
          entityId: cid,
          entityLabel: c.name,
          actionPath: '/customers',
          metricValue: bal,
          timestamp: c.updatedAt || c.createdAt,
        });
      } else if (bal >= limit * 0.8) {
        rawAlerts.push({
          alertKey: `credit-high-${cid}`,
          severity: 'warning',
          category: 'Credit Risk',
          title: `High credit utilization: ${c.name}`,
          description: `Receivable balance has reached ${pct}% of the ₹${limit.toLocaleString('en-IN')} credit limit.`,
          entityType: 'customer',
          entityId: cid,
          entityLabel: c.name,
          actionPath: '/customers',
          metricValue: bal,
          timestamp: c.updatedAt || c.createdAt,
        });
      }
    }

    if (c.isActive && c.balanceType === 'receivable' && bal > 0 && limit === 0) {
      rawAlerts.push({
        alertKey: `no-credit-limit-${cid}`,
        severity: 'warning',
        category: 'Policy',
        title: `No credit limit configured: ${c.name}`,
        description: `Active customer carries ₹${bal.toLocaleString('en-IN')} receivable with no credit ceiling set.`,
        entityType: 'customer',
        entityId: cid,
        entityLabel: c.name,
        actionPath: '/customers',
        metricValue: bal,
        timestamp: c.updatedAt || c.createdAt,
      });
    }

    if (!c.isActive && bal > 0) {
      rawAlerts.push({
        alertKey: `inactive-balance-${cid}`,
        severity: 'warning',
        category: 'Accounts',
        title: `Inactive customer with open balance: ${c.name}`,
        description: `Account is marked inactive but still holds ₹${bal.toLocaleString('en-IN')} (${c.balanceType}).`,
        entityType: 'customer',
        entityId: cid,
        entityLabel: c.name,
        actionPath: '/customers',
        metricValue: bal,
        timestamp: c.updatedAt || c.createdAt,
      });
    }

    if (c.isActive && bal > 0 && !c.gstin) {
      rawAlerts.push({
        alertKey: `missing-gstin-${cid}`,
        severity: 'info',
        category: 'GST Compliance',
        title: `Missing GSTIN for ${c.name}`,
        description: `Customer has an active balance of ₹${bal.toLocaleString('en-IN')} without a registered 15-digit GSTIN.`,
        entityType: 'customer',
        entityId: cid,
        entityLabel: c.name,
        actionPath: '/customers',
        metricValue: bal,
        timestamp: c.updatedAt || c.createdAt,
      });
    }
  }

  for (const u of users) {
    const uid = String(u._id);
    if (!u.isActive && isAdminUser) {
      rawAlerts.push({
        alertKey: `inactive-user-${uid}`,
        severity: 'info',
        category: 'Team Access',
        title: `Inactive user account: ${u.name}`,
        description: `${u.email} (${u.role}) is currently deactivated.`,
        entityType: 'user',
        entityId: uid,
        entityLabel: u.name,
        actionPath: '/profile',
        metricValue: 0,
        timestamp: u.createdAt,
      });
    }
    if (!u.emailVerified) {
      rawAlerts.push({
        alertKey: `unverified-user-${uid}`,
        severity: 'info',
        category: 'Security',
        title: `Unverified email: ${u.name}`,
        description: `${u.email} has not completed email verification yet.`,
        entityType: 'user',
        entityId: uid,
        entityLabel: u.name,
        actionPath: '/profile',
        metricValue: 0,
        timestamp: u.createdAt,
      });
    }
  }

  const enriched = rawAlerts.map((item) => {
    const saved = stateMap.get(item.alertKey);
    const status = saved?.status === 'acknowledged' ? 'acknowledged' : 'active';
    return {
      ...item,
      status,
      acknowledgedAt: saved?.acknowledgedAt || null,
      acknowledgedBy: saved?.acknowledgedBy || null,
      note: saved?.note || '',
    };
  });

  enriched.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    const sevDiff = (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    return new Date(b.timestamp || 0) - new Date(a.timestamp || 0);
  });

  return enriched;
};

/**
 * Build real 6-month customer onboarding & opening balance trend from Customer timestamps.
 */
const buildMonthlyTrend = (customers) => {
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({
      key,
      label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      receivable: 0,
      payable: 0,
      net: 0,
      newCustomers: 0,
    });
  }

  const map = new Map(months.map((m) => [m.key, m]));
  for (const c of customers) {
    const dt = new Date(c.createdAt || now);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.newCustomers += 1;
    const bal = roundMoney(c.openingBalance);
    if (c.balanceType === 'payable') {
      bucket.payable = roundMoney(bucket.payable + bal);
    } else {
      bucket.receivable = roundMoney(bucket.receivable + bal);
    }
    bucket.net = roundMoney(bucket.receivable - bucket.payable);
  }

  return months;
};

/**
 * GET /api/dashboard
 * GET /api/dashboard/overview
 */
const getDashboardOverview = async (req, res, next) => {
  try {
    const range = ['7d', '30d', '90d', '1y', 'all'].includes(req.query.range) ? req.query.range : 'all';
    const cutoff = getDateCutoff(range);
    const periodFilter = cutoff ? { createdAt: { $gte: cutoff } } : {};

    const [
      allCustomers,
      periodCustomerCount,
      allSuppliers,
      openPurchaseBills,
      gstTransactions,
      activeSalesForTax,
      activePurchasesForTax,
      tdsTcsDocs,
      allExpenses,
      allFixedAssets,
      totalUsers,
      activeUsers,
      roleAgg,
      alerts,
      budgetAnalysis,
    ] = await Promise.all([
      Customer.find({})
        .select('name phone email gstin billingAddress creditLimit openingBalance balanceType isActive createdAt updatedAt')
        .sort({ createdAt: -1 })
        .lean(),
      Customer.countDocuments(periodFilter),
      Supplier.find({}).select('openingBalance balanceType isActive').lean(),
      Purchase.find({ purchaseType: 'bill', status: { $nin: ['draft', 'cancelled', 'reversed'] }, balanceAmount: { $gt: 0 } })
        .select('balanceAmount')
        .lean(),
      GstTransaction.find({ status: { $ne: 'Cancelled' } }).select('direction totalGst itcEligibility').lean(),
      Sale.find({ saleType: { $in: ['invoice', 'credit_note'] }, status: { $nin: ['draft', 'cancelled', 'reversed'] } })
        .select('saleType totalTax')
        .lean(),
      Purchase.find({ purchaseType: { $in: ['bill', 'debit_note'] }, status: { $nin: ['draft', 'cancelled', 'reversed'] } })
        .select('purchaseType totalTax supplierGstin')
        .lean(),
      TdsTcsTransaction.find({ status: { $nin: ['Reversed', 'Deposited', 'Cancelled'] } })
        .select('taxCategory taxAmount')
        .lean(),
      Expense.find({ status: { $nin: ['Cancelled'] } })
        .select('recordType amount balanceAmount status expenseDate')
        .lean(),
      FixedAsset.find({})
        .select('purchaseCost accumulatedDepreciation currentBookValue status')
        .lean(),
      User.countDocuments({}),
      User.countDocuments({ isActive: true }),
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      buildLiveAlerts(req.user),
      buildCostAnalysis({ periodType: 'yearly' }, req.user?._id).catch(() => null),
    ]);

    let outputGst = 0;
    let eligibleItc = 0;
    if (gstTransactions.length > 0) {
      for (const g of gstTransactions) {
        if (g.direction === 'output') outputGst = roundMoney(outputGst + Number(g.totalGst || 0));
        else if (g.itcEligibility === 'eligible') eligibleItc = roundMoney(eligibleItc + Number(g.totalGst || 0));
      }
    } else {
      for (const s of activeSalesForTax) {
        const sign = s.saleType === 'credit_note' ? -1 : 1;
        outputGst = roundMoney(outputGst + Number(s.totalTax || 0) * sign);
      }
      for (const p of activePurchasesForTax) {
        const sign = p.purchaseType === 'debit_note' ? -1 : 1;
        if (p.supplierGstin) eligibleItc = roundMoney(eligibleItc + Number(p.totalTax || 0) * sign);
      }
    }
    const netGst = roundMoney(outputGst - eligibleItc);
    const tdsPayable = roundMoney(
      tdsTcsDocs.filter((t) => t.taxCategory === 'TDS').reduce((s, t) => s + Number(t.taxAmount || 0), 0)
    );
    const tcsPayable = roundMoney(
      tdsTcsDocs.filter((t) => t.taxCategory === 'TCS').reduce((s, t) => s + Number(t.taxAmount || 0), 0)
    );

    const nowDate = new Date();
    const curYr = nowDate.getUTCFullYear();
    const curMo = nowDate.getUTCMonth();
    let totalExpenses = 0;
    let monthlyExpenses = 0;
    let pendingApprovals = 0;
    let pendingReimbursements = 0;
    for (const ex of allExpenses) {
      if (['Approved', 'Paid'].includes(ex.status)) {
        totalExpenses = roundMoney(totalExpenses + Number(ex.amount || 0));
        const d = new Date(ex.expenseDate);
        if (d.getUTCFullYear() === curYr && d.getUTCMonth() === curMo) {
          monthlyExpenses = roundMoney(monthlyExpenses + Number(ex.amount || 0));
        }
      }
      if (['Submitted', 'Pending Approval'].includes(ex.status)) pendingApprovals += 1;
      if (ex.recordType === 'reimbursement' && ['Submitted', 'Pending Approval', 'Approved'].includes(ex.status)) {
        pendingReimbursements = roundMoney(pendingReimbursements + Number(ex.balanceAmount || 0));
      }
    }

    let faTotalCost = 0;
    let faAccumulatedDep = 0;
    let faNetBookValue = 0;
    let faActiveCount = 0;
    let faDisposedCount = 0;
    for (const fa of allFixedAssets) {
      if (fa.status === 'Disposed') {
        faDisposedCount += 1;
        continue;
      }
      faTotalCost = roundMoney(faTotalCost + Number(fa.purchaseCost || 0));
      faAccumulatedDep = roundMoney(faAccumulatedDep + Number(fa.accumulatedDepreciation || 0));
      faNetBookValue = roundMoney(faNetBookValue + Number(fa.currentBookValue || 0));
      if (fa.status === 'Active') faActiveCount += 1;
    }

    let activeCustomers = 0;
    let inactiveCustomers = 0;
    let gstRegistered = 0;
    let totalReceivable = 0;
    let totalPayable = 0;
    let totalCreditLimit = 0;

    for (const c of allCustomers) {
      if (c.isActive) {
        activeCustomers += 1;
        totalCreditLimit += Number(c.creditLimit || 0);
      } else {
        inactiveCustomers += 1;
      }
      if (c.gstin && c.gstin.trim().length > 0) gstRegistered += 1;
      const bal = Number(c.openingBalance || 0);
      if (c.balanceType === 'payable') {
        totalPayable += bal;
      } else {
        totalReceivable += bal;
      }
    }

    for (const s of allSuppliers) {
      if (s.balanceType === 'payable') {
        totalPayable += Number(s.openingBalance || 0);
      }
    }
    for (const b of openPurchaseBills) {
      totalPayable += Math.max(0, Number(b.balanceAmount || 0));
    }

    totalReceivable = roundMoney(totalReceivable);
    totalPayable = roundMoney(totalPayable);
    totalCreditLimit = roundMoney(totalCreditLimit);
    const netPosition = roundMoney(totalReceivable - totalPayable);

    const budgetSummary = {
      approvedBudget: budgetAnalysis?.summary?.plannedAmount ?? 0,
      actualCost: budgetAnalysis?.summary?.actualAmount ?? 0,
      remainingBudget: budgetAnalysis?.summary?.remainingBudget ?? 0,
      utilizationPct: budgetAnalysis?.summary?.utilizationPct ?? 0,
      activeBudgetsCount: budgetAnalysis?.summary?.activeBudgetsCount ?? 0,
      overBudgetCount: budgetAnalysis?.summary?.overBudgetCount ?? 0,
    };

    const overspendAlerts = (budgetAnalysis?.overBudgetCostCentres || []).slice(0, 3).map((cc) => ({
      alertKey: `budget-overspend-${cc.costCentreId}`,
      severity: 'critical',
      category: 'Budget Overspend',
      title: `Over budget: ${cc.code} - ${cc.name}`,
      description: `Actual cost ₹${cc.actualAmount.toLocaleString('en-IN')} exceeds approved ₹${cc.plannedAmount.toLocaleString('en-IN')} (${cc.utilizationPct}% utilized).`,
      entityType: 'cost_centre',
      entityId: String(cc.costCentreId),
      entityLabel: cc.name,
      actionPath: '/budgeting?tab=analysis',
      metricValue: cc.variance,
      status: 'active',
      timestamp: new Date(),
    }));

    const activeAlerts = [...overspendAlerts, ...alerts.filter((a) => a.status === 'active')];
    const criticalAlerts = activeAlerts.filter((a) => a.severity === 'critical').length;
    const warningAlerts = activeAlerts.filter((a) => a.severity === 'warning').length;

    const usersByRole = { super_admin: 0, admin: 0, accountant: 0, staff: 0 };
    for (const r of roleAgg) {
      if (r._id && Object.prototype.hasOwnProperty.call(usersByRole, r._id)) {
        usersByRole[r._id] = r.count;
      }
    }

    const totalCustomers = allCustomers.length;
    const gstComplianceRate = totalCustomers > 0 ? Math.round((gstRegistered / totalCustomers) * 100) : 0;

    const recentCustomers = allCustomers.slice(0, 6).map((c) => ({
      _id: c._id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      gstin: c.gstin,
      city: c.billingAddress?.city || '',
      state: c.billingAddress?.state || '',
      openingBalance: roundMoney(c.openingBalance),
      balanceType: c.balanceType,
      creditLimit: roundMoney(c.creditLimit),
      isActive: c.isActive,
      createdAt: c.createdAt,
    }));

    const checklist = [
      {
        id: 'customers',
        label: 'Customer directory populated',
        completed: totalCustomers > 0,
        detail: totalCustomers > 0 ? `${totalCustomers} customer(s) added` : 'Add your first customer',
        actionPath: '/customers',
      },
      {
        id: 'gstin',
        label: 'GSTIN tax details configured',
        completed: gstRegistered > 0,
        detail: `${gstRegistered}/${totalCustomers || 0} customers have valid GSTIN`,
        actionPath: '/customers',
      },
      {
        id: 'credit',
        label: 'Credit limits assigned',
        completed: totalCreditLimit > 0,
        detail: totalCreditLimit > 0 ? `₹${totalCreditLimit.toLocaleString('en-IN')} total credit cap` : 'Configure customer credit limits',
        actionPath: '/customers',
      },
      {
        id: 'team',
        label: 'Active team access verified',
        completed: activeUsers > 0,
        detail: `${activeUsers}/${totalUsers} active user(s)`,
        actionPath: '/profile',
      },
    ];

    return successResponse(res, 200, 'Dashboard overview retrieved successfully.', {
      range,
      kpis: {
        totalCustomers,
        activeCustomers,
        inactiveCustomers,
        periodNewCustomers: periodCustomerCount,
        gstRegistered,
        gstComplianceRate,
        totalUsers,
        activeUsers,
        totalReceivable,
        totalPayable,
        netPosition,
        totalCreditLimit,
        activeAlertCount: activeAlerts.length,
        criticalAlertCount: criticalAlerts,
        warningAlertCount: warningAlerts,
      },
      gstSummary: {
        outputGst,
        eligibleItc,
        netGstPayable: Math.max(0, netGst),
        netGstReceivable: netGst < 0 ? roundMoney(Math.abs(netGst)) : 0,
        tdsPayable,
        tcsPayable,
      },
      expenseSummary: {
        totalExpenses,
        monthlyExpenses,
        pendingApprovals,
        pendingReimbursements,
      },
      fixedAssetSummary: {
        totalAssetCost: faTotalCost,
        accumulatedDepreciation: faAccumulatedDep,
        currentNetBookValue: faNetBookValue,
        totalAssetsCount: allFixedAssets.length,
        activeAssets: faActiveCount,
        disposedAssets: faDisposedCount,
      },
      budgetSummary,
      usersByRole,
      recentCustomers,
      monthlyTrend: buildMonthlyTrend(allCustomers),
      topAlerts: activeAlerts.slice(0, 4),
      checklist,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/financial-summary
 */
const getFinancialSummary = async (req, res, next) => {
  try {
    const range = ['7d', '30d', '90d', '1y', 'all'].includes(req.query.range) ? req.query.range : 'all';
    const balanceFilter = ['all', 'receivable', 'payable'].includes(req.query.balanceType)
      ? req.query.balanceType
      : 'all';

    const cutoff = getDateCutoff(range);
    const query = cutoff ? { createdAt: { $gte: cutoff } } : {};
    if (balanceFilter !== 'all') {
      query.balanceType = balanceFilter;
    }

    const [customers, suppliersForSummary, openBillsForSummary] = await Promise.all([
      Customer.find(query)
        .select('name gstin billingAddress creditLimit openingBalance balanceType isActive createdAt')
        .lean(),
      Supplier.find({}).select('openingBalance balanceType isActive').lean(),
      Purchase.find({ purchaseType: 'bill', status: { $nin: ['draft', 'cancelled', 'reversed'] }, balanceAmount: { $gt: 0 } })
        .select('balanceAmount')
        .lean(),
    ]);

    let totalReceivable = 0;
    let activeReceivable = 0;
    let totalPayable = 0;
    let activePayable = 0;
    let totalCreditLimit = 0;
    let receivableCount = 0;
    let payableCount = 0;
    let zeroBalanceCount = 0;

    const stateMap = new Map();
    const exposures = [];

    for (const c of customers) {
      const bal = roundMoney(c.openingBalance);
      const limit = roundMoney(c.creditLimit);

      if (c.isActive) {
        totalCreditLimit = roundMoney(totalCreditLimit + limit);
      }

      if (bal === 0) {
        zeroBalanceCount += 1;
      }

      if (c.balanceType === 'payable') {
        payableCount += 1;
        totalPayable = roundMoney(totalPayable + bal);
        if (c.isActive) activePayable = roundMoney(activePayable + bal);
      } else {
        receivableCount += 1;
        totalReceivable = roundMoney(totalReceivable + bal);
        if (c.isActive) activeReceivable = roundMoney(activeReceivable + bal);
      }

      const stateName = (c.billingAddress?.state || '').trim() || 'Unspecified';
      if (!stateMap.has(stateName)) {
        stateMap.set(stateName, {
          state: stateName,
          customers: 0,
          receivable: 0,
          payable: 0,
          creditLimit: 0,
        });
      }
      const st = stateMap.get(stateName);
      st.customers += 1;
      st.creditLimit = roundMoney(st.creditLimit + limit);
      if (c.balanceType === 'payable') {
        st.payable = roundMoney(st.payable + bal);
      } else {
        st.receivable = roundMoney(st.receivable + bal);
      }

      const utilizationPct =
        c.balanceType === 'receivable' && limit > 0 ? Math.round((bal / limit) * 100) : null;
      let risk = 'normal';
      if (utilizationPct !== null && utilizationPct >= 100) risk = 'critical';
      else if (utilizationPct !== null && utilizationPct >= 80) risk = 'watch';
      else if (c.balanceType === 'receivable' && bal > 0 && limit === 0) risk = 'uncapped';

      exposures.push({
        _id: c._id,
        name: c.name,
        state: stateName,
        gstin: c.gstin || '',
        balanceType: c.balanceType,
        openingBalance: bal,
        creditLimit: limit,
        utilizationPct,
        risk,
        isActive: c.isActive,
      });
    }

    exposures.sort((a, b) => b.openingBalance - a.openingBalance);

    if (balanceFilter !== 'receivable') {
      for (const s of suppliersForSummary) {
        if (s.balanceType === 'payable') {
          const bal = roundMoney(s.openingBalance);
          totalPayable = roundMoney(totalPayable + bal);
          if (s.isActive) activePayable = roundMoney(activePayable + bal);
        }
      }
      for (const b of openBillsForSummary) {
        const bal = roundMoney(Math.max(0, Number(b.balanceAmount || 0)));
        totalPayable = roundMoney(totalPayable + bal);
        activePayable = roundMoney(activePayable + bal);
      }
    }

    const stateBreakdown = Array.from(stateMap.values())
      .map((s) => ({ ...s, net: roundMoney(s.receivable - s.payable) }))
      .sort((a, b) => Math.abs(b.receivable + b.payable) - Math.abs(a.receivable + a.payable));

    const netBalance = roundMoney(totalReceivable - totalPayable);
    const netDirection = netBalance > 0 ? 'receivable' : netBalance < 0 ? 'payable' : 'balanced';
    const creditUtilizationPct =
      totalCreditLimit > 0 ? roundMoney((activeReceivable / totalCreditLimit) * 100) : 0;
    const avgCustomerBalance =
      customers.length > 0 ? roundMoney((totalReceivable + totalPayable) / customers.length) : 0;

    return successResponse(res, 200, 'Financial summary retrieved successfully.', {
      range,
      balanceType: balanceFilter,
      totals: {
        totalReceivable,
        activeReceivable,
        totalPayable,
        activePayable,
        netBalance,
        netDirection,
        totalCreditLimit,
        creditUtilizationPct,
        avgCustomerBalance,
        customerCount: customers.length,
        receivableCount,
        payableCount,
        zeroBalanceCount,
      },
      monthlyTrend: buildMonthlyTrend(customers),
      stateBreakdown,
      topExposures: exposures.slice(0, 10),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/dashboard/alerts
 */
const getDashboardAlerts = async (req, res, next) => {
  try {
    const severityFilter = (req.query.severity || 'all').toLowerCase();
    const statusFilter = (req.query.status || 'all').toLowerCase();
    const search = (req.query.search || '').trim().toLowerCase();

    const allAlerts = await buildLiveAlerts(req.user);

    const counts = {
      total: allAlerts.length,
      active: allAlerts.filter((a) => a.status === 'active').length,
      acknowledged: allAlerts.filter((a) => a.status === 'acknowledged').length,
      critical: allAlerts.filter((a) => a.status === 'active' && a.severity === 'critical').length,
      warning: allAlerts.filter((a) => a.status === 'active' && a.severity === 'warning').length,
      info: allAlerts.filter((a) => a.status === 'active' && a.severity === 'info').length,
    };

    const filtered = allAlerts.filter((a) => {
      if (severityFilter !== 'all' && a.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (
        search &&
        !`${a.title} ${a.description} ${a.category} ${a.entityLabel}`.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    return successResponse(res, 200, 'Dashboard alerts retrieved successfully.', {
      alerts: filtered,
      counts,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/dashboard/alerts/:alertKey/acknowledge
 */
const acknowledgeAlert = async (req, res, next) => {
  try {
    const alertKey = decodeURIComponent(req.params.alertKey || '').trim();
    if (!alertKey) {
      return errorResponse(res, 400, 'Alert key is required.');
    }

    const { severity = 'info', category = 'general', title = '', note = '' } = req.body || {};

    const updated = await DashboardAlertState.findOneAndUpdate(
      { alertKey },
      {
        alertKey,
        status: 'acknowledged',
        severity: ['critical', 'warning', 'info'].includes(severity) ? severity : 'info',
        category: String(category).slice(0, 60),
        title: String(title).slice(0, 200),
        note: String(note).slice(0, 300),
        acknowledgedBy: req.user._id,
        acknowledgedAt: new Date(),
      },
      { upsert: true, new: true, runValidators: true }
    ).populate('acknowledgedBy', 'name email');

    return successResponse(res, 200, 'Alert acknowledged.', { state: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/dashboard/alerts/:alertKey/reopen
 */
const reopenAlert = async (req, res, next) => {
  try {
    const alertKey = decodeURIComponent(req.params.alertKey || '').trim();
    if (!alertKey) {
      return errorResponse(res, 400, 'Alert key is required.');
    }

    const updated = await DashboardAlertState.findOneAndUpdate(
      { alertKey },
      {
        status: 'active',
        acknowledgedBy: null,
        acknowledgedAt: null,
      },
      { new: true }
    );

    return successResponse(res, 200, 'Alert reopened.', { state: updated });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/dashboard/alerts/acknowledge-all
 */
const acknowledgeAllAlerts = async (req, res, next) => {
  try {
    const alerts = await buildLiveAlerts(req.user);
    const activeOnes = alerts.filter((a) => a.status === 'active');

    if (activeOnes.length === 0) {
      return successResponse(res, 200, 'No active alerts to acknowledge.', { count: 0 });
    }

    const now = new Date();
    const ops = activeOnes.map((a) => ({
      updateOne: {
        filter: { alertKey: a.alertKey },
        update: {
          $set: {
            alertKey: a.alertKey,
            status: 'acknowledged',
            severity: a.severity,
            category: a.category,
            title: a.title,
            acknowledgedBy: req.user._id,
            acknowledgedAt: now,
          },
        },
        upsert: true,
      },
    }));

    await DashboardAlertState.bulkWrite(ops);

    return successResponse(res, 200, `Acknowledged ${activeOnes.length} active alert(s).`, {
      count: activeOnes.length,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardOverview,
  getFinancialSummary,
  getDashboardAlerts,
  acknowledgeAlert,
  reopenAlert,
  acknowledgeAllAlerts,
};
