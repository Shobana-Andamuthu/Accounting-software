const Sale = require('../models/Sale');
const SalesOrder = require('../models/SalesOrder');
const Purchase = require('../models/Purchase');
const PurchaseRequisition = require('../models/PurchaseRequisition');
const PurchaseRfq = require('../models/PurchaseRfq');
const PurchaseOrder = require('../models/PurchaseOrder');
const PurchaseGrn = require('../models/PurchaseGrn');
const LedgerEntry = require('../models/LedgerEntry');
const JournalEntry = require('../models/JournalEntry');
const ChartAccount = require('../models/ChartAccount');
const { round2 } = require('./taxEngineService');
const { resolveReportDateRange } = require('./reportsDateHelper');
const { buildProfitAndLoss, buildOtherFinancialReports } = require('./reportsFinancialService');

const NON_OFFICIAL_DOC_STATUSES = ['draft', 'cancelled', 'reversed'];

const buildDateRangeFilter = (field, range) => {
  if (!range.fromDate && !range.toDate) return {};
  const q = {};
  if (range.fromDate) q.$gte = range.fromDate;
  if (range.toDate) q.$lte = range.toDate;
  return { [field]: q };
};

const getQuarterKey = (d) => {
  const dt = new Date(d);
  const yr = dt.getUTCFullYear();
  const mo = dt.getUTCMonth(); // 0..11
  if (mo >= 3 && mo <= 5) return `Q1 FY${yr}-${String((yr + 1) % 100).padStart(2, '0')}`;
  if (mo >= 6 && mo <= 8) return `Q2 FY${yr}-${String((yr + 1) % 100).padStart(2, '0')}`;
  if (mo >= 9 && mo <= 11) return `Q3 FY${yr}-${String((yr + 1) % 100).padStart(2, '0')}`;
  return `Q4 FY${yr - 1}-${String(yr % 100).padStart(2, '0')}`;
};

const getMonthKey = (d) => {
  const dt = new Date(d);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
};

// ── 1. Sales Reports ─────────────────────────────────────────────────────────

const buildSalesReports = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const baseDateFilter = buildDateRangeFilter('invoiceDate', range);
  const statusFilter =
    query.status && query.status !== 'all'
      ? { paymentStatus: query.status }
      : { status: { $nin: NON_OFFICIAL_DOC_STATUSES } };

  const invoiceMatch = {
    saleType: 'invoice',
    ...statusFilter,
    ...baseDateFilter,
  };
  if (query.customerId && query.customerId !== 'all') invoiceMatch.customer = query.customerId;
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    invoiceMatch.$or = [{ invoiceNumber: rx }, { customerName: rx }, { customerGstin: rx }];
  }

  const returnMatch = {
    saleType: 'credit_note',
    status: { $nin: NON_OFFICIAL_DOC_STATUSES },
    ...baseDateFilter,
    ...(query.customerId && query.customerId !== 'all' ? { customer: query.customerId } : {}),
  };

  const allowedSort = new Set(['invoiceDate', 'invoiceNumber', 'grandTotal', 'balanceAmount', 'customerName']);
  const sortField = allowedSort.has(query.sortBy) ? query.sortBy : 'invoiceDate';
  const sortDir = String(query.sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;

  const orderFilter = {
    status: { $ne: 'Cancelled' },
    ...buildDateRangeFilter('orderDate', range),
    ...(query.customerId && query.customerId !== 'all' ? { customer: query.customerId } : {}),
  };
  const quoteFilter = {
    saleType: 'quotation',
    ...baseDateFilter,
    ...(query.customerId && query.customerId !== 'all' ? { customer: query.customerId } : {}),
  };

  const [allInvoices, totalRegisterCount, registerRows, allReturns, salesOrders, quotations] = await Promise.all([
    Sale.find(invoiceMatch).populate('createdBy', 'name email').sort({ invoiceDate: -1 }).lean(),
    Sale.countDocuments(invoiceMatch),
    Sale.find(invoiceMatch).sort({ [sortField]: sortDir, _id: -1 }).skip(skip).limit(limit).lean(),
    Sale.find(returnMatch).sort({ invoiceDate: -1 }).lean(),
    SalesOrder.find(orderFilter).sort({ orderDate: -1 }).limit(50).lean(),
    Sale.find(quoteFilter).sort({ invoiceDate: -1 }).limit(50).lean(),
  ]);

  let totalSales = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  const byCustomerMap = new Map();
  const byProductMap = new Map();
  const byMonthMap = new Map();
  const byQuarterMap = new Map();
  const byYearMap = new Map();
  const bySalespersonMap = new Map();

  for (const inv of allInvoices) {
    const gt = round2(inv.grandTotal || 0);
    const pd = round2(inv.paidAmount || 0);
    const bal = round2(inv.balanceAmount || 0);
    totalSales = round2(totalSales + gt);
    paidAmount = round2(paidAmount + pd);
    pendingAmount = round2(pendingAmount + bal);

    // Customer-wise
    const cid = String(inv.customer || inv.customerName);
    const cEntry = byCustomerMap.get(cid) || {
      customerId: inv.customer,
      customerName: inv.customerName,
      totalInvoices: 0,
      totalSales: 0,
      paidAmount: 0,
      outstandingAmount: 0,
    };
    cEntry.totalInvoices += 1;
    cEntry.totalSales = round2(cEntry.totalSales + gt);
    cEntry.paidAmount = round2(cEntry.paidAmount + pd);
    cEntry.outstandingAmount = round2(cEntry.outstandingAmount + bal);
    byCustomerMap.set(cid, cEntry);

    // Salesperson / CreatedBy
    const spId = String(inv.createdBy?._id || 'system');
    const spName = inv.createdBy?.name || 'System User';
    const spEntry = bySalespersonMap.get(spId) || { userId: spId, salesperson: spName, invoices: 0, totalSales: 0 };
    spEntry.invoices += 1;
    spEntry.totalSales = round2(spEntry.totalSales + gt);
    bySalespersonMap.set(spId, spEntry);

    // Time Series
    const mk = getMonthKey(inv.invoiceDate);
    const qk = getQuarterKey(inv.invoiceDate);
    const yk = qk.split(' ')[1] || String(new Date(inv.invoiceDate).getUTCFullYear());

    const mEnt = byMonthMap.get(mk) || { period: mk, invoices: 0, grossSales: 0, returns: 0, netSales: 0 };
    mEnt.invoices += 1;
    mEnt.grossSales = round2(mEnt.grossSales + gt);
    mEnt.netSales = round2(mEnt.grossSales - mEnt.returns);
    byMonthMap.set(mk, mEnt);

    const qEnt = byQuarterMap.get(qk) || { period: qk, invoices: 0, grossSales: 0, returns: 0, netSales: 0 };
    qEnt.invoices += 1;
    qEnt.grossSales = round2(qEnt.grossSales + gt);
    qEnt.netSales = round2(qEnt.grossSales - qEnt.returns);
    byQuarterMap.set(qk, qEnt);

    const yEnt = byYearMap.get(yk) || { period: yk, invoices: 0, grossSales: 0, returns: 0, netSales: 0 };
    yEnt.invoices += 1;
    yEnt.grossSales = round2(yEnt.grossSales + gt);
    yEnt.netSales = round2(yEnt.grossSales - yEnt.returns);
    byYearMap.set(yk, yEnt);

    // Product-wise
    for (const it of inv.items || []) {
      const pk = String(it.product || it.sku || it.name);
      const pEnt = byProductMap.get(pk) || {
        productId: it.product,
        name: it.name,
        sku: it.sku || '—',
        quantitySold: 0,
        returnQty: 0,
        netQty: 0,
        avgRate: Number(it.rate || 0),
        totalSalesValue: 0,
        returnsValue: 0,
        netSalesValue: 0,
      };
      pEnt.quantitySold = round2(pEnt.quantitySold + Number(it.quantity || 0));
      pEnt.netQty = round2(pEnt.quantitySold - pEnt.returnQty);
      pEnt.totalSalesValue = round2(pEnt.totalSalesValue + Number(it.total || 0));
      pEnt.netSalesValue = round2(pEnt.totalSalesValue - pEnt.returnsValue);
      pEnt.avgRate = pEnt.quantitySold > 0 ? round2(pEnt.totalSalesValue / pEnt.quantitySold) : pEnt.avgRate;
      byProductMap.set(pk, pEnt);
    }
  }

  let salesReturns = 0;
  for (const ret of allReturns) {
    const rt = round2(ret.grandTotal || 0);
    salesReturns = round2(salesReturns + rt);

    const mk = getMonthKey(ret.invoiceDate);
    if (byMonthMap.has(mk)) {
      const mEnt = byMonthMap.get(mk);
      mEnt.returns = round2(mEnt.returns + rt);
      mEnt.netSales = round2(mEnt.grossSales - mEnt.returns);
    }

    for (const it of ret.items || []) {
      const pk = String(it.product || it.sku || it.name);
      const pEnt = byProductMap.get(pk);
      if (pEnt) {
        pEnt.returnQty = round2(pEnt.returnQty + Number(it.quantity || 0));
        pEnt.netQty = round2(pEnt.quantitySold - pEnt.returnQty);
        pEnt.returnsValue = round2(pEnt.returnsValue + Number(it.total || 0));
        pEnt.netSalesValue = round2(pEnt.totalSalesValue - pEnt.returnsValue);
      }
    }
  }

  const netSales = round2(totalSales - salesReturns);
  const byProduct = Array.from(byProductMap.values()).sort((a, b) => b.netSalesValue - a.netSalesValue);
  const byCustomer = Array.from(byCustomerMap.values()).sort((a, b) => b.totalSales - a.totalSales);

  return {
    period: range,
    summary: {
      totalSales,
      totalInvoices: allInvoices.length,
      paidAmount,
      pendingAmount,
      outstandingAmount: pendingAmount,
      salesReturns,
      netSales,
    },
    register: {
      records: registerRows,
      pagination: { total: totalRegisterCount, page, limit, totalPages: Math.ceil(totalRegisterCount / limit) || 1 },
    },
    byCustomer,
    byProduct,
    topSellingProducts: byProduct.slice(0, 10),
    monthlyTrend: Array.from(byMonthMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
    quarterlyTrend: Array.from(byQuarterMap.values()),
    yearlyTrend: Array.from(byYearMap.values()),
    orders: salesOrders,
    quotations,
    returns: allReturns,
    bySalesperson: Array.from(bySalespersonMap.values()).sort((a, b) => b.totalSales - a.totalSales),
  };
};

// ── 2. Purchase Reports ──────────────────────────────────────────────────────

const buildPurchaseReports = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 15));
  const skip = (page - 1) * limit;

  const baseDateFilter = buildDateRangeFilter('billDate', range);
  const statusFilter =
    query.status && query.status !== 'all'
      ? { paymentStatus: query.status }
      : { status: { $nin: NON_OFFICIAL_DOC_STATUSES } };

  const billMatch = {
    purchaseType: 'bill',
    ...statusFilter,
    ...baseDateFilter,
  };
  if (query.supplierId && query.supplierId !== 'all') billMatch.supplier = query.supplierId;
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    billMatch.$or = [{ billNumber: rx }, { supplierName: rx }, { linkedPoNumber: rx }, { linkedGrnNumber: rx }];
  }

  const returnMatch = {
    purchaseType: 'debit_note',
    status: { $nin: NON_OFFICIAL_DOC_STATUSES },
    ...baseDateFilter,
    ...(query.supplierId && query.supplierId !== 'all' ? { supplier: query.supplierId } : {}),
  };

  const allowedSort = new Set(['billDate', 'billNumber', 'grandTotal', 'balanceAmount', 'supplierName']);
  const sortField = allowedSort.has(query.sortBy) ? query.sortBy : 'billDate';
  const sortDir = String(query.sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;

  const [allBills, totalRegisterCount, registerRows, allReturns, requisitions, rfqs, purchaseOrders, grns] = await Promise.all([
    Purchase.find(billMatch).sort({ billDate: -1 }).lean(),
    Purchase.countDocuments(billMatch),
    Purchase.find(billMatch).sort({ [sortField]: sortDir, _id: -1 }).skip(skip).limit(limit).lean(),
    Purchase.find(returnMatch).sort({ billDate: -1 }).lean(),
    PurchaseRequisition.find(buildDateRangeFilter('prDate', range)).sort({ prDate: -1 }).limit(50).lean(),
    PurchaseRfq.find(buildDateRangeFilter('rfqDate', range)).sort({ rfqDate: -1 }).limit(50).lean(),
    PurchaseOrder.find({ status: { $ne: 'Cancelled' }, ...buildDateRangeFilter('poDate', range) })
      .sort({ poDate: -1 })
      .limit(50)
      .lean(),
    PurchaseGrn.find(buildDateRangeFilter('grnDate', range)).sort({ grnDate: -1 }).limit(50).lean(),
  ]);

  let totalPurchases = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  const bySupplierMap = new Map();
  const byProductMap = new Map();
  const byMonthMap = new Map();
  const byQuarterMap = new Map();
  const byYearMap = new Map();

  for (const bill of allBills) {
    const gt = round2(bill.grandTotal || 0);
    const pd = round2(bill.paidAmount || 0);
    const bal = round2(bill.balanceAmount || 0);
    totalPurchases = round2(totalPurchases + gt);
    paidAmount = round2(paidAmount + pd);
    pendingAmount = round2(pendingAmount + bal);

    const sid = String(bill.supplier || bill.supplierName);
    const sEnt = bySupplierMap.get(sid) || {
      supplierId: bill.supplier,
      supplierName: bill.supplierName,
      totalBills: 0,
      totalPurchaseValue: 0,
      paidAmount: 0,
      outstandingAmount: 0,
    };
    sEnt.totalBills += 1;
    sEnt.totalPurchaseValue = round2(sEnt.totalPurchaseValue + gt);
    sEnt.paidAmount = round2(sEnt.paidAmount + pd);
    sEnt.outstandingAmount = round2(sEnt.outstandingAmount + bal);
    bySupplierMap.set(sid, sEnt);

    const mk = getMonthKey(bill.billDate);
    const qk = getQuarterKey(bill.billDate);
    const yk = qk.split(' ')[1] || String(new Date(bill.billDate).getUTCFullYear());

    const mEnt = byMonthMap.get(mk) || { period: mk, bills: 0, grossPurchases: 0, returns: 0, netPurchases: 0 };
    mEnt.bills += 1;
    mEnt.grossPurchases = round2(mEnt.grossPurchases + gt);
    mEnt.netPurchases = round2(mEnt.grossPurchases - mEnt.returns);
    byMonthMap.set(mk, mEnt);

    const qEnt = byQuarterMap.get(qk) || { period: qk, bills: 0, grossPurchases: 0, returns: 0, netPurchases: 0 };
    qEnt.bills += 1;
    qEnt.grossPurchases = round2(qEnt.grossPurchases + gt);
    qEnt.netPurchases = round2(qEnt.grossPurchases - qEnt.returns);
    byQuarterMap.set(qk, qEnt);

    const yEnt = byYearMap.get(yk) || { period: yk, bills: 0, grossPurchases: 0, returns: 0, netPurchases: 0 };
    yEnt.bills += 1;
    yEnt.grossPurchases = round2(yEnt.grossPurchases + gt);
    yEnt.netPurchases = round2(yEnt.grossPurchases - yEnt.returns);
    byYearMap.set(yk, yEnt);

    for (const it of bill.items || []) {
      const pk = String(it.product || it.sku || it.name);
      const pEnt = byProductMap.get(pk) || {
        productId: it.product,
        name: it.name,
        sku: it.sku || '—',
        purchasedQty: 0,
        returnQty: 0,
        netQty: 0,
        avgRate: Number(it.rate || 0),
        totalPurchaseValue: 0,
        returnsValue: 0,
        netPurchaseValue: 0,
      };
      pEnt.purchasedQty = round2(pEnt.purchasedQty + Number(it.quantity || 0));
      pEnt.netQty = round2(pEnt.purchasedQty - pEnt.returnQty);
      pEnt.totalPurchaseValue = round2(pEnt.totalPurchaseValue + Number(it.total || 0));
      pEnt.netPurchaseValue = round2(pEnt.totalPurchaseValue - pEnt.returnsValue);
      pEnt.avgRate = pEnt.purchasedQty > 0 ? round2(pEnt.totalPurchaseValue / pEnt.purchasedQty) : pEnt.avgRate;
      byProductMap.set(pk, pEnt);
    }
  }

  let purchaseReturns = 0;
  for (const ret of allReturns) {
    const rt = round2(ret.grandTotal || 0);
    purchaseReturns = round2(purchaseReturns + rt);

    const mk = getMonthKey(ret.billDate);
    if (byMonthMap.has(mk)) {
      const mEnt = byMonthMap.get(mk);
      mEnt.returns = round2(mEnt.returns + rt);
      mEnt.netPurchases = round2(mEnt.grossPurchases - mEnt.returns);
    }

    for (const it of ret.items || []) {
      const pk = String(it.product || it.sku || it.name);
      const pEnt = byProductMap.get(pk);
      if (pEnt) {
        pEnt.returnQty = round2(pEnt.returnQty + Number(it.quantity || 0));
        pEnt.netQty = round2(pEnt.purchasedQty - pEnt.returnQty);
        pEnt.returnsValue = round2(pEnt.returnsValue + Number(it.total || 0));
        pEnt.netPurchaseValue = round2(pEnt.totalPurchaseValue - pEnt.returnsValue);
      }
    }
  }

  const netPurchases = round2(totalPurchases - purchaseReturns);
  const byProduct = Array.from(byProductMap.values()).sort((a, b) => b.netPurchaseValue - a.netPurchaseValue);
  const bySupplier = Array.from(bySupplierMap.values()).sort((a, b) => b.totalPurchaseValue - a.totalPurchaseValue);

  return {
    period: range,
    summary: {
      totalPurchases,
      totalBills: allBills.length,
      paidAmount,
      pendingAmount,
      outstandingAmount: pendingAmount,
      purchaseReturns,
      netPurchases,
    },
    register: {
      records: registerRows,
      pagination: { total: totalRegisterCount, page, limit, totalPages: Math.ceil(totalRegisterCount / limit) || 1 },
    },
    bySupplier,
    byProduct,
    monthlyTrend: Array.from(byMonthMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
    quarterlyTrend: Array.from(byQuarterMap.values()),
    yearlyTrend: Array.from(byYearMap.values()),
    requisitions,
    rfqs,
    purchaseOrders,
    grns,
    returns: allReturns,
  };
};

// ── 3. Reports Dashboard Overview & Executive Charts ─────────────────────────

const buildReportsOverview = async (query = {}) => {
  const [pnl, otherFin, salesRep, purchaseRep, accounts, postedIds] = await Promise.all([
    buildProfitAndLoss(query),
    buildOtherFinancialReports(query),
    buildSalesReports(query),
    buildPurchaseReports(query),
    ChartAccount.find({ isActive: { $ne: false } }).select('_id accountType name code').lean(),
    JournalEntry.find({ status: 'Posted' }).distinct('_id'),
  ]);

  const accTypeMap = new Map(accounts.map((a) => [String(a._id), String(a.accountType || '').toLowerCase()]));
  const ledgerRows = postedIds.length
    ? await LedgerEntry.find({
        journalEntry: { $in: postedIds },
        ...(pnl.period.fromDate || pnl.period.toDate
          ? {
              entryDate: {
                ...(pnl.period.fromDate ? { $gte: pnl.period.fromDate } : {}),
                ...(pnl.period.toDate ? { $lte: pnl.period.toDate } : {}),
              },
            }
          : {}),
      })
        .select('account debit credit entryDate')
        .lean()
    : [];

  const monthlyFinMap = new Map();
  for (const r of ledgerRows) {
    const t = accTypeMap.get(String(r.account));
    if (!t) continue;
    const mk = getMonthKey(r.entryDate);
    const ent = monthlyFinMap.get(mk) || { period: mk, income: 0, expenses: 0, netProfit: 0 };
    if (t === 'income' || t === 'revenue') {
      ent.income = round2(ent.income + Number(r.credit || 0) - Number(r.debit || 0));
    } else if (t === 'expense') {
      ent.expenses = round2(ent.expenses + Number(r.debit || 0) - Number(r.credit || 0));
    }
    ent.netProfit = round2(ent.income - ent.expenses);
    monthlyFinMap.set(mk, ent);
  }

  // Merge Sales vs Purchases monthly series
  const salesPurchaseMonthlyMap = new Map();
  for (const m of salesRep.monthlyTrend || []) {
    salesPurchaseMonthlyMap.set(m.period, { period: m.period, sales: m.netSales, purchases: 0 });
  }
  for (const p of purchaseRep.monthlyTrend || []) {
    const ent = salesPurchaseMonthlyMap.get(p.period) || { period: p.period, sales: 0, purchases: 0 };
    ent.purchases = p.netPurchases;
    salesPurchaseMonthlyMap.set(p.period, ent);
  }

  return {
    period: pnl.period,
    kpis: {
      totalIncome: pnl.summary.totalIncome,
      totalExpenses: pnl.summary.totalExpenses,
      netProfit: pnl.summary.netProfit,
      totalSales: salesRep.summary.netSales,
      totalPurchases: purchaseRep.summary.netPurchases,
      receivables: otherFin.outstandingSummary.totalReceivables,
      payables: otherFin.outstandingSummary.totalPayables,
      cashAndBankBalance: otherFin.bankAndCashSummary.totalBalance,
    },
    charts: {
      monthlyIncomeVsExpenses: Array.from(monthlyFinMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
      monthlySalesVsPurchases: Array.from(salesPurchaseMonthlyMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
      expenseDistribution: otherFin.expenseSummary.byCategory || [],
      topCustomers: (salesRep.byCustomer || []).slice(0, 6),
      topSuppliers: (purchaseRep.bySupplier || []).slice(0, 6),
    },
  };
};

module.exports = {
  buildSalesReports,
  buildPurchaseReports,
  buildReportsOverview,
};
