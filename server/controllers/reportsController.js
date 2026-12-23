const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const ChartAccount = require('../models/ChartAccount');
const Company = require('../models/Company');
const CostCentre = require('../models/CostCentre');
const { successResponse } = require('../utils/response');
const {
  buildTrialBalance,
  buildProfitAndLoss,
  buildBalanceSheet,
  buildCashFlowStatement,
  buildGeneralLedger,
  buildJournalAndDayBook,
  buildOtherFinancialReports,
} = require('../services/reportsFinancialService');
const { buildSalesReports, buildPurchaseReports, buildReportsOverview } = require('../services/reportsCommercialService');
const { formatExportPayload } = require('../services/reportsExportService');

const getReportLookups = async (req, res, next) => {
  try {
    const [customers, suppliers, accounts, companies, costCentres] = await Promise.all([
      Customer.find({ isActive: { $ne: false } }).select('name phone gstin').sort({ name: 1 }).lean(),
      Supplier.find({ isActive: { $ne: false } }).select('name phone gstin').sort({ name: 1 }).lean(),
      ChartAccount.find({ isActive: { $ne: false } }).select('code name accountType subType').sort({ code: 1 }).lean(),
      Company.find({ isActive: { $ne: false } }).select('companyCode name financialYearStart').sort({ isDefault: -1 }).lean(),
      CostCentre.find({ isActive: { $ne: false } }).select('code name department').sort({ code: 1 }).lean(),
    ]);

    return successResponse(res, 200, 'Report filter lookups retrieved.', {
      customers,
      suppliers,
      accounts,
      companies,
      costCentres,
    });
  } catch (error) {
    next(error);
  }
};

const getOverview = async (req, res, next) => {
  try {
    const data = await buildReportsOverview(req.query);
    return successResponse(res, 200, 'Reports & Analytics overview generated.', data);
  } catch (error) {
    next(error);
  }
};

const getProfitAndLoss = async (req, res, next) => {
  try {
    const data = await buildProfitAndLoss(req.query);
    return successResponse(res, 200, 'Profit & Loss report generated.', data);
  } catch (error) {
    next(error);
  }
};

const getBalanceSheet = async (req, res, next) => {
  try {
    const data = await buildBalanceSheet(req.query);
    return successResponse(res, 200, 'Balance Sheet generated.', data);
  } catch (error) {
    next(error);
  }
};

const getCashFlow = async (req, res, next) => {
  try {
    const data = await buildCashFlowStatement(req.query);
    return successResponse(res, 200, 'Cash Flow statement generated.', data);
  } catch (error) {
    next(error);
  }
};

const getTrialBalance = async (req, res, next) => {
  try {
    const data = await buildTrialBalance(req.query);
    return successResponse(res, 200, 'Trial Balance generated.', data);
  } catch (error) {
    next(error);
  }
};

const getGeneralLedger = async (req, res, next) => {
  try {
    const data = await buildGeneralLedger(req.query);
    return successResponse(res, 200, 'General Ledger generated.', data);
  } catch (error) {
    next(error);
  }
};

const getDayBook = async (req, res, next) => {
  try {
    const data = await buildJournalAndDayBook(req.query);
    return successResponse(res, 200, 'Day Book & Journal Register generated.', data);
  } catch (error) {
    next(error);
  }
};

const getOtherFinancials = async (req, res, next) => {
  try {
    const data = await buildOtherFinancialReports(req.query);
    return successResponse(res, 200, 'Supplementary financial reports generated.', data);
  } catch (error) {
    next(error);
  }
};

const getSalesReports = async (req, res, next) => {
  try {
    const data = await buildSalesReports(req.query);
    return successResponse(res, 200, 'Sales reports generated.', data);
  } catch (error) {
    next(error);
  }
};

const getPurchaseReports = async (req, res, next) => {
  try {
    const data = await buildPurchaseReports(req.query);
    return successResponse(res, 200, 'Purchase reports generated.', data);
  } catch (error) {
    next(error);
  }
};

const exportReport = async (req, res, next) => {
  try {
    const { reportType, format = 'csv', ...filterQuery } = req.query;
    const exportQuery = { ...filterQuery, page: 1, limit: 500 };

    let title = 'ERP Report';
    let headers = [];
    let rows = [];

    if (reportType === 'profit-loss') {
      const d = await buildProfitAndLoss(exportQuery);
      title = 'Profit & Loss';
      headers = ['Section', 'Code', 'Account', 'Amount (INR)'];
      rows = [
        ...d.incomeList.map((i) => ['Income', i.code, i.name, i.amount]),
        ...d.directList.map((e) => ['Direct Expense', e.code, e.name, e.amount]),
        ...d.operatingList.map((e) => ['Operating Expense', e.code, e.name, e.amount]),
        ['Summary', '', 'Total Income', d.summary.totalIncome],
        ['Summary', '', 'Gross Profit', d.summary.grossProfit],
        ['Summary', '', 'Total Expenses', d.summary.totalExpenses],
        ['Summary', '', 'Net Profit / Loss', d.summary.netProfit],
      ];
    } else if (reportType === 'balance-sheet') {
      const d = await buildBalanceSheet(exportQuery);
      title = 'Balance Sheet';
      headers = ['Section', 'Code', 'Account', 'Amount (INR)'];
      rows = [
        ...d.assets.currentAssets.map((a) => ['Current Asset', a.code, a.name, a.amount]),
        ...d.assets.fixedAssets.map((a) => ['Fixed Asset', a.code, a.name, a.amount]),
        ...d.liabilities.currentLiabilities.map((l) => ['Current Liability', l.code, l.name, l.amount]),
        ...d.liabilities.longTermLiabilities.map((l) => ['Long-Term Liability', l.code, l.name, l.amount]),
        ...d.equity.accounts.map((e) => ['Equity', e.code, e.name, e.amount]),
        ['Equity', '', 'Current Period Net Profit', d.equity.currentNetProfit],
        ['Total', '', 'Total Assets', d.totals.totalAssets],
        ['Total', '', 'Total Liabilities & Equity', d.totals.totalLiabilitiesAndEquity],
      ];
    } else if (reportType === 'cash-flow') {
      const d = await buildCashFlowStatement(exportQuery);
      title = 'Cash Flow Statement';
      headers = ['Activity', 'Inflow (INR)', 'Outflow (INR)', 'Net Cash (INR)'];
      rows = [
        ['Opening Cash & Bank Balance', '', '', d.openingCashBalance],
        ['Operating Activities', d.operating.inflow, d.operating.outflow, d.operating.net],
        ['Investing Activities', d.investing.inflow, d.investing.outflow, d.investing.net],
        ['Financing / Contra Activities', d.financing.inflow, d.financing.outflow, d.financing.net],
        ['Net Cash Flow', d.totalInflows, d.totalOutflows, d.netCashFlow],
        ['Closing Cash & Bank Balance', '', '', d.closingCashBalance],
      ];
    } else if (reportType === 'trial-balance') {
      const d = await buildTrialBalance(exportQuery);
      title = 'Trial Balance';
      headers = ['Code', 'Account Name', 'Type', 'Debit Balance', 'Credit Balance'];
      rows = [
        ...d.rows.map((r) => [r.code, r.name, r.accountType, r.debitBalance, r.creditBalance]),
        ['', 'Total', '', d.totals.totalDebit, d.totals.totalCredit],
      ];
    } else if (reportType === 'general-ledger') {
      const d = await buildGeneralLedger(exportQuery);
      title = `Ledger ${d.account?.code || ''}`;
      headers = ['Date', 'Voucher #', 'Type', 'Narration', 'Debit', 'Credit', 'Balance'];
      rows = (d.entries || []).map((e) => [
        new Date(e.entryDate).toISOString().slice(0, 10),
        e.entryNumber,
        e.voucherType,
        e.narration,
        e.debit,
        e.credit,
        `${e.runningBalance} ${e.runningType}`,
      ]);
    } else if (reportType === 'day-book') {
      const d = await buildJournalAndDayBook(exportQuery);
      title = 'Day Book';
      headers = ['Date', 'Voucher #', 'Type', 'Party', 'Narration', 'Debit', 'Credit', 'Status'];
      rows = d.records.map((r) => [
        new Date(r.entryDate).toISOString().slice(0, 10),
        r.entryNumber,
        r.voucherType,
        r.partyName,
        r.narration,
        r.totalDebit,
        r.totalCredit,
        r.status,
      ]);
    } else if (reportType === 'sales-register') {
      const d = await buildSalesReports(exportQuery);
      title = 'Sales Register';
      headers = ['Invoice #', 'Date', 'Customer', 'Subtotal', 'Tax', 'Total', 'Paid', 'Pending', 'Status'];
      rows = d.register.records.map((r) => [
        r.invoiceNumber,
        new Date(r.invoiceDate).toISOString().slice(0, 10),
        r.customerName,
        r.subtotal,
        r.totalTax,
        r.grandTotal,
        r.paidAmount,
        r.balanceAmount,
        r.paymentStatus,
      ]);
    } else if (reportType === 'customer-sales') {
      const d = await buildSalesReports(exportQuery);
      title = 'Customer-wise Sales';
      headers = ['Customer', 'Invoices', 'Total Sales', 'Paid', 'Outstanding'];
      rows = d.byCustomer.map((c) => [c.customerName, c.totalInvoices, c.totalSales, c.paidAmount, c.outstandingAmount]);
    } else if (reportType === 'product-sales') {
      const d = await buildSalesReports(exportQuery);
      title = 'Product-wise Sales';
      headers = ['SKU', 'Product Name', 'Sold Qty', 'Return Qty', 'Net Qty', 'Net Sales'];
      rows = d.byProduct.map((p) => [p.sku, p.name, p.quantitySold, p.returnQty, p.netQty, p.netSalesValue]);
    } else if (reportType === 'purchase-register') {
      const d = await buildPurchaseReports(exportQuery);
      title = 'Purchase Register';
      headers = ['Bill #', 'Date', 'Supplier', 'PO Ref', 'GRN Ref', 'Subtotal', 'Tax', 'Total', 'Paid', 'Pending', 'Status'];
      rows = d.register.records.map((r) => [
        r.billNumber,
        new Date(r.billDate).toISOString().slice(0, 10),
        r.supplierName,
        r.linkedPoNumber || '',
        r.linkedGrnNumber || '',
        r.subtotal,
        r.totalTax,
        r.grandTotal,
        r.paidAmount,
        r.balanceAmount,
        r.paymentStatus,
      ]);
    } else if (reportType === 'supplier-purchase') {
      const d = await buildPurchaseReports(exportQuery);
      title = 'Supplier-wise Purchases';
      headers = ['Supplier', 'Bills', 'Total Purchases', 'Paid', 'Outstanding'];
      rows = d.bySupplier.map((s) => [s.supplierName, s.totalBills, s.totalPurchaseValue, s.paidAmount, s.outstandingAmount]);
    } else if (reportType === 'product-purchase') {
      const d = await buildPurchaseReports(exportQuery);
      title = 'Product-wise Purchases';
      headers = ['SKU', 'Product Name', 'Purchased Qty', 'Return Qty', 'Net Qty', 'Net Purchase'];
      rows = d.byProduct.map((p) => [p.sku, p.name, p.purchasedQty, p.returnQty, p.netQty, p.netPurchaseValue]);
    }

    const exported = formatExportPayload({
      title,
      headers,
      rows,
      format,
      filenameBase: `${reportType}-${new Date().toISOString().slice(0, 10)}`,
    });

    res.setHeader('Content-Type', exported.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    return res.status(200).send(exported.body);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getReportLookups,
  getOverview,
  getProfitAndLoss,
  getBalanceSheet,
  getCashFlow,
  getTrialBalance,
  getGeneralLedger,
  getDayBook,
  getOtherFinancials,
  getSalesReports,
  getPurchaseReports,
  exportReport,
};
