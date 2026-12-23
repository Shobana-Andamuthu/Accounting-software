const ChartAccount = require('../models/ChartAccount');
const JournalEntry = require('../models/JournalEntry');
const LedgerEntry = require('../models/LedgerEntry');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const BankMaster = require('../models/BankMaster');
const BankingTransaction = require('../models/BankingTransaction');
const Expense = require('../models/Expense');
const GstTransaction = require('../models/GstTransaction');
const TdsTcsTransaction = require('../models/TdsTcsTransaction');
const FixedAsset = require('../models/FixedAsset');
const { computeAccountLedgerReport } = require('./accountingService');
const { computeOverdueInfo } = require('./receivablesService');
const { computeBillDueInfo } = require('./payablesService');
const { round2 } = require('./taxEngineService');
const { resolveReportDateRange } = require('./reportsDateHelper');

const isCashOrBankAccount = (acc) => {
  const code = String(acc.code || '');
  const sub = String(acc.subType || '').toLowerCase();
  const name = String(acc.name || '').toLowerCase();
  return code === '1001' || code === '1002' || sub.includes('cash') || sub.includes('bank') || name.includes('cash') || name.includes('bank');
};

const isFixedAssetAccount = (acc) => {
  const sub = String(acc.subType || '').toLowerCase();
  const code = String(acc.code || '');
  return sub.includes('fixed asset') || code === '1500';
};

const isAccumDepAccount = (acc) => {
  const sub = String(acc.subType || '').toLowerCase();
  const code = String(acc.code || '');
  return sub.includes('accumulated depreciation') || code === '1590';
};

const getPostedLedgerRows = async ({ fromDate, toDate, accountId } = {}) => {
  const postedIds = await JournalEntry.find({ status: 'Posted' }).distinct('_id');
  if (!postedIds.length) return [];

  const filter = { journalEntry: { $in: postedIds } };
  if (accountId && accountId !== 'all') filter.account = accountId;
  if (fromDate || toDate) {
    filter.entryDate = {};
    if (fromDate) filter.entryDate.$gte = fromDate;
    if (toDate) filter.entryDate.$lte = toDate;
  }

  return LedgerEntry.find(filter)
    .select('journalEntry entryNumber voucherType entryDate account accountCode accountName debit credit reference narration bankAccount partyType partyName isReversal')
    .sort({ entryDate: 1, createdAt: 1 })
    .lean();
};

const getAccountOpeningSigned = (acc) =>
  String(acc.balanceType || 'debit').toLowerCase() === 'credit'
    ? -round2(acc.openingBalance || 0)
    : round2(acc.openingBalance || 0);

// ── A. Trial Balance ─────────────────────────────────────────────────────────

const buildTrialBalance = async (query = {}) => {
  const range = resolveReportDateRange(
    query.asOfDate || (!query.fromDate && !query.preset && !query.financialYear)
      ? { asOfDate: query.asOfDate || new Date().toISOString().slice(0, 10) }
      : query
  );

  const [accounts, ledgerRows] = await Promise.all([
    ChartAccount.find({ isActive: { $ne: false } }).sort({ code: 1 }).lean(),
    getPostedLedgerRows({ toDate: range.toDate, fromDate: range.fromDate && !query.asOfDate && query.fromDate ? range.fromDate : null }),
  ]);

  // Trial Balance cumulative closing up to toDate (if fromDate omitted, standard as-of trial balance)
  const netByAccount = new Map();
  const drTurnoverByAcc = new Map();
  const crTurnoverByAcc = new Map();

  for (const row of ledgerRows) {
    const k = String(row.account);
    const d = round2(row.debit || 0);
    const c = round2(row.credit || 0);
    drTurnoverByAcc.set(k, round2((drTurnoverByAcc.get(k) || 0) + d));
    crTurnoverByAcc.set(k, round2((crTurnoverByAcc.get(k) || 0) + c));
    netByAccount.set(k, round2((netByAccount.get(k) || 0) + d - c));
  }

  let totalDebit = 0;
  let totalCredit = 0;
  const rows = [];

  for (const acc of accounts) {
    const openingSigned = getAccountOpeningSigned(acc);
    const periodNet = netByAccount.get(String(acc._id)) || 0;
    const closingSigned = round2(openingSigned + periodNet);
    const debitTurnover = drTurnoverByAcc.get(String(acc._id)) || 0;
    const creditTurnover = crTurnoverByAcc.get(String(acc._id)) || 0;

    if (closingSigned === 0 && debitTurnover === 0 && creditTurnover === 0) continue;

    const debitBalance = closingSigned >= 0 ? closingSigned : 0;
    const creditBalance = closingSigned < 0 ? round2(Math.abs(closingSigned)) : 0;
    totalDebit = round2(totalDebit + debitBalance);
    totalCredit = round2(totalCredit + creditBalance);

    rows.push({
      accountId: acc._id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      subType: acc.subType || 'General',
      openingSigned,
      debitTurnover,
      creditTurnover,
      debitBalance,
      creditBalance,
    });
  }

  const difference = round2(totalDebit - totalCredit);
  const isBalanced = Math.abs(difference) < 0.01;

  return {
    period: range,
    rows,
    totals: { totalDebit, totalCredit, difference, isBalanced },
    reconciliationWarning: isBalanced
      ? ''
      : `Trial Balance mismatch of ₹${Math.abs(difference).toLocaleString('en-IN')}. Check un-offset account opening balances in Masters or unposted historical entries.`,
  };
};

// ── B. Profit & Loss Report (with Previous Period Comparison) ────────────────

const aggregatePnLPeriod = async (fromDate, toDate, accounts) => {
  const rows = await getPostedLedgerRows({ fromDate, toDate });
  const accMap = new Map(accounts.map((a) => [String(a._id), a]));

  const incomeItems = new Map();
  const directExpenseItems = new Map();
  const operatingExpenseItems = new Map();

  for (const r of rows) {
    const acc = accMap.get(String(r.account));
    if (!acc) continue;
    const t = String(acc.accountType || '').toLowerCase();
    const sub = String(acc.subType || '').toLowerCase();
    const id = String(acc._id);

    if (t === 'income' || t === 'revenue') {
      const val = round2(Number(r.credit || 0) - Number(r.debit || 0));
      const cur = incomeItems.get(id) || { accountId: acc._id, code: acc.code, name: acc.name, subType: acc.subType, amount: 0 };
      cur.amount = round2(cur.amount + val);
      incomeItems.set(id, cur);
    } else if (t === 'expense') {
      const val = round2(Number(r.debit || 0) - Number(r.credit || 0));
      const isDirect = sub.includes('direct') || sub.includes('cost of goods') || sub.includes('cogs') || acc.code === '5002';
      const targetMap = isDirect ? directExpenseItems : operatingExpenseItems;
      const cur = targetMap.get(id) || { accountId: acc._id, code: acc.code, name: acc.name, subType: acc.subType, amount: 0 };
      cur.amount = round2(cur.amount + val);
      targetMap.set(id, cur);
    }
  }

  const incomeList = Array.from(incomeItems.values()).filter((x) => x.amount !== 0);
  const directList = Array.from(directExpenseItems.values()).filter((x) => x.amount !== 0);
  const operatingList = Array.from(operatingExpenseItems.values()).filter((x) => x.amount !== 0);

  const totalIncome = round2(incomeList.reduce((s, x) => s + x.amount, 0));
  const totalDirectExpenses = round2(directList.reduce((s, x) => s + x.amount, 0));
  const grossProfit = round2(totalIncome - totalDirectExpenses);
  const totalOperatingExpenses = round2(operatingList.reduce((s, x) => s + x.amount, 0));
  const totalExpenses = round2(totalDirectExpenses + totalOperatingExpenses);
  const netProfit = round2(totalIncome - totalExpenses);

  return {
    incomeList,
    directList,
    operatingList,
    summary: {
      totalIncome,
      totalDirectExpenses,
      grossProfit,
      totalOperatingExpenses,
      totalExpenses,
      netProfit,
      isProfit: netProfit >= 0,
    },
  };
};

const buildProfitAndLoss = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const accounts = await ChartAccount.find({ isActive: { $ne: false } }).sort({ code: 1 }).lean();

  const [current, previous] = await Promise.all([
    aggregatePnLPeriod(range.fromDate, range.toDate, accounts),
    range.prevFromDate && range.prevToDate
      ? aggregatePnLPeriod(range.prevFromDate, range.prevToDate, accounts)
      : Promise.resolve(null),
  ]);

  const comparison = previous
    ? {
        prevTotalIncome: previous.summary.totalIncome,
        prevTotalExpenses: previous.summary.totalExpenses,
        prevNetProfit: previous.summary.netProfit,
        incomeChange: round2(current.summary.totalIncome - previous.summary.totalIncome),
        expenseChange: round2(current.summary.totalExpenses - previous.summary.totalExpenses),
        netProfitChange: round2(current.summary.netProfit - previous.summary.netProfit),
      }
    : null;

  return {
    period: range,
    ...current,
    comparison,
  };
};

// ── C. Balance Sheet ─────────────────────────────────────────────────────────

const buildBalanceSheet = async (query = {}) => {
  const asOfStr = query.asOfDate || (query.financialYear ? null : new Date().toISOString().slice(0, 10));
  const range = asOfStr ? resolveReportDateRange({ asOfDate: asOfStr }) : resolveReportDateRange({ preset: 'financial_year', financialYear: query.financialYear });

  const [accounts, ledgerRows, fixedAssets] = await Promise.all([
    ChartAccount.find({ isActive: { $ne: false } }).sort({ code: 1 }).lean(),
    getPostedLedgerRows({ toDate: range.toDate }),
    FixedAsset.find({ status: { $ne: 'Disposed' } }).select('purchaseCost accumulatedDepreciation currentBookValue').lean(),
  ]);

  const netByAccount = new Map();
  for (const r of ledgerRows) {
    const id = String(r.account);
    netByAccount.set(id, round2((netByAccount.get(id) || 0) + Number(r.debit || 0) - Number(r.credit || 0)));
  }

  const currentAssets = [];
  const fixedAssetsAccounts = [];
  const currentLiabilities = [];
  const longTermLiabilities = [];
  const equityAccounts = [];

  let totalIncome = 0;
  let totalExpenses = 0;

  for (const acc of accounts) {
    const closingSigned = round2(getAccountOpeningSigned(acc) + (netByAccount.get(String(acc._id)) || 0));
    const t = String(acc.accountType || '').toLowerCase();
    const sub = String(acc.subType || '').toLowerCase();

    if (t === 'income' || t === 'revenue') {
      totalIncome = round2(totalIncome - closingSigned); // credit balance is negative closingSigned
      continue;
    }
    if (t === 'expense') {
      totalExpenses = round2(totalExpenses + closingSigned);
      continue;
    }

    if (closingSigned === 0) continue;

    if (t === 'asset') {
      if (isFixedAssetAccount(acc) || isAccumDepAccount(acc)) {
        fixedAssetsAccounts.push({ code: acc.code, name: acc.name, subType: acc.subType, amount: closingSigned });
      } else {
        currentAssets.push({ code: acc.code, name: acc.name, subType: acc.subType, amount: closingSigned });
      }
    } else if (t === 'liability') {
      const creditBal = round2(-closingSigned);
      if (sub.includes('long') || sub.includes('non-current') || sub.includes('term loan')) {
        longTermLiabilities.push({ code: acc.code, name: acc.name, subType: acc.subType, amount: creditBal });
      } else {
        currentLiabilities.push({ code: acc.code, name: acc.name, subType: acc.subType, amount: creditBal });
      }
    } else if (t === 'equity') {
      equityAccounts.push({ code: acc.code, name: acc.name, subType: acc.subType, amount: round2(-closingSigned) });
    }
  }

  const netPeriodProfit = round2(totalIncome - totalExpenses);
  const totalCurrentAssets = round2(currentAssets.reduce((s, a) => s + a.amount, 0));
  const totalFixedAssets = round2(fixedAssetsAccounts.reduce((s, a) => s + a.amount, 0));
  const totalAssets = round2(totalCurrentAssets + totalFixedAssets);

  const totalCurrentLiabilities = round2(currentLiabilities.reduce((s, l) => s + l.amount, 0));
  const totalLongTermLiabilities = round2(longTermLiabilities.reduce((s, l) => s + l.amount, 0));
  const totalLiabilities = round2(totalCurrentLiabilities + totalLongTermLiabilities);

  const baseEquity = round2(equityAccounts.reduce((s, e) => s + e.amount, 0));
  const totalEquity = round2(baseEquity + netPeriodProfit);
  const totalLiabilitiesAndEquity = round2(totalLiabilities + totalEquity);

  const difference = round2(totalAssets - totalLiabilitiesAndEquity);
  const isReconciled = Math.abs(difference) < 0.01;

  const assetRegisterBookValue = round2(fixedAssets.reduce((s, f) => s + Number(f.currentBookValue || 0), 0));

  return {
    period: range,
    assets: {
      currentAssets,
      fixedAssets: fixedAssetsAccounts,
      totalCurrentAssets,
      totalFixedAssets,
      totalAssets,
      assetRegisterBookValue,
    },
    liabilities: {
      currentLiabilities,
      longTermLiabilities,
      totalCurrentLiabilities,
      totalLongTermLiabilities,
      totalLiabilities,
    },
    equity: {
      accounts: equityAccounts,
      baseEquity,
      currentNetProfit: netPeriodProfit,
      totalEquity,
    },
    totals: {
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity,
      difference,
      isReconciled,
    },
    reconciliationWarning: isReconciled
      ? ''
      : `Balance Sheet out of balance by ₹${Math.abs(difference).toLocaleString('en-IN')}. Ensure account opening balances and posted entries balance.`,
  };
};

// ── D. Cash Flow Statement ───────────────────────────────────────────────────

const buildCashFlowStatement = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const accounts = await ChartAccount.find({ isActive: { $ne: false } }).lean();
  const cashAccounts = accounts.filter(isCashOrBankAccount);
  const cashAccIds = new Set(cashAccounts.map((a) => String(a._id)));

  // Opening cash = sum(openingSigned on cash accounts) + prior net posted movements before fromDate
  let openingCashBalance = round2(cashAccounts.reduce((s, a) => s + getAccountOpeningSigned(a), 0));

  const postedIds = await JournalEntry.find({ status: 'Posted' }).distinct('_id');
  if (postedIds.length && range.fromDate) {
    const priorRows = await LedgerEntry.find({
      journalEntry: { $in: postedIds },
      account: { $in: Array.from(cashAccIds) },
      entryDate: { $lt: range.fromDate },
    })
      .select('debit credit')
      .lean();
    for (const r of priorRows) {
      openingCashBalance = round2(openingCashBalance + Number(r.debit || 0) - Number(r.credit || 0));
    }
  }

  const periodFilter = {
    journalEntry: { $in: postedIds },
    account: { $in: Array.from(cashAccIds) },
  };
  if (range.fromDate || range.toDate) {
    periodFilter.entryDate = {};
    if (range.fromDate) periodFilter.entryDate.$gte = range.fromDate;
    if (range.toDate) periodFilter.entryDate.$lte = range.toDate;
  }

  const periodCashRows = postedIds.length ? await LedgerEntry.find(periodFilter).lean() : [];
  const journalIdsInPeriod = [...new Set(periodCashRows.map((r) => String(r.journalEntry)))];
  const journalsMap = new Map(
    (
      await JournalEntry.find({ _id: { $in: journalIdsInPeriod } })
        .select('voucherType narration reference lines')
        .lean()
    ).map((j) => [String(j._id), j])
  );

  let operatingInflow = 0;
  let operatingOutflow = 0;
  let investingInflow = 0;
  let investingOutflow = 0;
  let financingInflow = 0;
  let financingOutflow = 0;

  for (const row of periodCashRows) {
    const netCash = round2(Number(row.debit || 0) - Number(row.credit || 0));
    if (netCash === 0) continue;
    const j = journalsMap.get(String(row.journalEntry));
    const narr = String(j?.narration || row.narration || '').toLowerCase();
    const contraCodes = (j?.lines || []).map((l) => String(l.accountCode || '')).join(' ');
    const contraNames = (j?.lines || []).map((l) => String(l.accountName || '').toLowerCase()).join(' ');

    if (j?.voucherType === 'contra') {
      // Internal cash<->bank transfer: add to financing/internal neutral so gross inflows & outflows still sum accurately!
      if (netCash > 0) financingInflow = round2(financingInflow + netCash);
      else financingOutflow = round2(financingOutflow + Math.abs(netCash));
      continue;
    }

    const isInvesting =
      contraCodes.includes('1500') ||
      contraNames.includes('fixed asset') ||
      narr.includes('asset acquisition') ||
      narr.includes('asset disposal');

    const isFinancing =
      contraCodes.includes('3001') ||
      contraNames.includes('equity') ||
      contraNames.includes('capital') ||
      contraNames.includes('loan');

    if (isInvesting) {
      if (netCash > 0) investingInflow = round2(investingInflow + netCash);
      else investingOutflow = round2(investingOutflow + Math.abs(netCash));
    } else if (isFinancing) {
      if (netCash > 0) financingInflow = round2(financingInflow + netCash);
      else financingOutflow = round2(financingOutflow + Math.abs(netCash));
    } else {
      if (netCash > 0) operatingInflow = round2(operatingInflow + netCash);
      else operatingOutflow = round2(operatingOutflow + Math.abs(netCash));
    }
  }

  const operatingNet = round2(operatingInflow - operatingOutflow);
  const investingNet = round2(investingInflow - investingOutflow);
  const financingNet = round2(financingInflow - financingOutflow);
  const totalInflows = round2(operatingInflow + investingInflow + financingInflow);
  const totalOutflows = round2(operatingOutflow + investingOutflow + financingOutflow);
  const netCashFlow = round2(operatingNet + investingNet + financingNet);
  const closingCashBalance = round2(openingCashBalance + netCashFlow);

  return {
    period: range,
    openingCashBalance,
    operating: { inflow: operatingInflow, outflow: operatingOutflow, net: operatingNet },
    investing: { inflow: investingInflow, outflow: investingOutflow, net: investingNet },
    financing: { inflow: financingInflow, outflow: financingOutflow, net: financingNet },
    totalInflows,
    totalOutflows,
    netCashFlow,
    closingCashBalance,
  };
};

// ── E. General Ledger, Day Book, Journal Register ────────────────────────────

const buildGeneralLedger = async (query = {}) => {
  const range = resolveReportDateRange(query);
  if (!query.accountId || query.accountId === 'all') {
    const first = await ChartAccount.findOne({ isActive: { $ne: false } }).sort({ code: 1 }).lean();
    if (!first) return { account: null, openingBalance: 0, entries: [], closingBalance: 0 };
    return computeAccountLedgerReport({
      accountId: first._id,
      fromDate: range.fromDate,
      toDate: range.toDate,
    });
  }
  return computeAccountLedgerReport({
    accountId: query.accountId,
    fromDate: range.fromDate,
    toDate: range.toDate,
  });
};

const buildJournalAndDayBook = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.status && query.status !== 'all') filter.status = query.status;
  else filter.status = { $ne: 'Cancelled' };
  if (query.voucherType && query.voucherType !== 'all') filter.voucherType = query.voucherType;
  if (range.fromDate || range.toDate) {
    filter.entryDate = {};
    if (range.fromDate) filter.entryDate.$gte = range.fromDate;
    if (range.toDate) filter.entryDate.$lte = range.toDate;
  }
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ entryNumber: rx }, { reference: rx }, { narration: rx }, { partyName: rx }];
  }

  const [records, total] = await Promise.all([
    JournalEntry.find(filter).sort({ entryDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    JournalEntry.countDocuments(filter),
  ]);

  const totalDebit = round2(records.reduce((s, r) => s + Number(r.totalDebit || 0), 0));
  const totalCredit = round2(records.reduce((s, r) => s + Number(r.totalCredit || 0), 0));

  return {
    period: range,
    records,
    totals: { totalDebit, totalCredit },
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
};

// ── F. Other Financial Reports (Ageing, Bank & Cash, Expense & GST Summary) ──

const buildOtherFinancialReports = async (query = {}) => {
  const range = resolveReportDateRange(query);
  const dateFilterExp = range.fromDate || range.toDate ? { expenseDate: { ...(range.fromDate ? { $gte: range.fromDate } : {}), ...(range.toDate ? { $lte: range.toDate } : {}) } } : {};
  const dateFilterBtx = range.fromDate || range.toDate ? { transactionDate: { ...(range.fromDate ? { $gte: range.fromDate } : {}), ...(range.toDate ? { $lte: range.toDate } : {}) } } : {};

  const [openInvoices, openBills, customers, suppliers, banks, bankTxns, expenses, gstDocs, tdsTcsDocs] = await Promise.all([
    Sale.find({ saleType: 'invoice', status: { $nin: ['draft', 'cancelled', 'reversed'] }, balanceAmount: { $gt: 0 } })
      .select('invoiceNumber customerName invoiceDate dueDate grandTotal paidAmount balanceAmount')
      .lean(),
    Purchase.find({ purchaseType: 'bill', status: { $nin: ['draft', 'cancelled', 'reversed'] }, balanceAmount: { $gt: 0 } })
      .select('billNumber supplierName billDate dueDate grandTotal paidAmount balanceAmount')
      .lean(),
    Customer.find({ isActive: true, balanceType: 'receivable', openingBalance: { $gt: 0 } }).select('name openingBalance').lean(),
    Supplier.find({ isActive: true, balanceType: 'payable', openingBalance: { $gt: 0 } }).select('name openingBalance').lean(),
    BankMaster.find({ isActive: { $ne: false } }).select('bankName accountName accountKind accountNumber openingBalance currentBalance').lean(),
    BankingTransaction.find({ status: 'Posted', ...dateFilterBtx }).select('type amount account').lean(),
    Expense.find({ status: { $in: ['Approved', 'Paid'] }, ...dateFilterExp }).select('category amount paidAmount status').lean(),
    GstTransaction.find({ status: { $ne: 'Cancelled' } }).select('direction totalGst cgst sgst igst itcEligibility').lean(),
    TdsTcsTransaction.find({ status: { $nin: ['Reversed', 'Cancelled'] } }).select('taxCategory taxAmount status').lean(),
  ]);

  const receivablesAgeing = { current: 0, '1_30': 0, '31_60': 0, '61_90': 0, '90_plus': 0, total: 0, items: [] };
  for (const inv of openInvoices) {
    const info = computeOverdueInfo(inv.dueDate, inv.invoiceDate);
    const amt = round2(inv.balanceAmount);
    receivablesAgeing[info.bucket] = round2(receivablesAgeing[info.bucket] + amt);
    receivablesAgeing.total = round2(receivablesAgeing.total + amt);
    receivablesAgeing.items.push({ ...inv, overdueDays: info.overdueDays, bucketLabel: info.bucketLabel });
  }
  const customerOpeningRec = round2(customers.reduce((s, c) => s + Number(c.openingBalance || 0), 0));

  const payablesAgeing = { current: 0, '1_30': 0, '31_60': 0, '61_90': 0, '90_plus': 0, total: 0, items: [] };
  for (const bill of openBills) {
    const info = computeBillDueInfo(bill.dueDate, bill.billDate);
    const amt = round2(bill.balanceAmount);
    payablesAgeing[info.ageBucket] = round2(payablesAgeing[info.ageBucket] + amt);
    payablesAgeing.total = round2(payablesAgeing.total + amt);
    payablesAgeing.items.push({ ...bill, overdueDays: info.overdueDays, bucketLabel: info.ageBucketLabel });
  }
  const supplierOpeningPay = round2(suppliers.reduce((s, sp) => s + Number(sp.openingBalance || 0), 0));

  const totalBankAndCashBalance = round2(banks.reduce((s, b) => s + Number(b.currentBalance ?? b.openingBalance ?? 0), 0));

  const expByCat = new Map();
  let totalApprovedPaidExpense = 0;
  for (const e of expenses) {
    const amt = round2(e.amount || 0);
    totalApprovedPaidExpense = round2(totalApprovedPaidExpense + amt);
    expByCat.set(e.category || 'Other', round2((expByCat.get(e.category || 'Other') || 0) + amt));
  }

  let outputGst = 0;
  let eligibleItc = 0;
  for (const g of gstDocs) {
    if (g.direction === 'output') outputGst = round2(outputGst + Number(g.totalGst || 0));
    else if (g.itcEligibility === 'eligible') eligibleItc = round2(eligibleItc + Number(g.totalGst || 0));
  }
  const tdsTotal = round2(tdsTcsDocs.filter((t) => t.taxCategory === 'TDS').reduce((s, t) => s + Number(t.taxAmount || 0), 0));
  const tcsTotal = round2(tdsTcsDocs.filter((t) => t.taxCategory === 'TCS').reduce((s, t) => s + Number(t.taxAmount || 0), 0));

  return {
    period: range,
    outstandingSummary: {
      invoiceReceivables: receivablesAgeing.total,
      customerOpeningReceivables: customerOpeningRec,
      totalReceivables: round2(receivablesAgeing.total + customerOpeningRec),
      billPayables: payablesAgeing.total,
      supplierOpeningPayables: supplierOpeningPay,
      totalPayables: round2(payablesAgeing.total + supplierOpeningPay),
    },
    receivablesAgeing,
    payablesAgeing,
    bankAndCashSummary: {
      totalBalance: totalBankAndCashBalance,
      accounts: banks,
      periodTransactionsCount: bankTxns.length,
    },
    expenseSummary: {
      totalExpenses: totalApprovedPaidExpense,
      byCategory: Array.from(expByCat.entries()).map(([category, amount]) => ({ category, amount })),
    },
    gstSummary: {
      outputGst,
      eligibleItc,
      netGstPayable: Math.max(0, round2(outputGst - eligibleItc)),
      netGstReceivable: outputGst < eligibleItc ? round2(eligibleItc - outputGst) : 0,
      tdsTotal,
      tcsTotal,
    },
  };
};

module.exports = {
  buildTrialBalance,
  buildProfitAndLoss,
  buildBalanceSheet,
  buildCashFlowStatement,
  buildGeneralLedger,
  buildJournalAndDayBook,
  buildOtherFinancialReports,
};
