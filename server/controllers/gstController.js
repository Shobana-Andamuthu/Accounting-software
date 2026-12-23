const Company = require('../models/Company');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const TaxMaster = require('../models/TaxMaster');
const ChartAccount = require('../models/ChartAccount');
const TaxConfigRule = require('../models/TaxConfigRule');
const GstTransaction = require('../models/GstTransaction');
const EinvoiceRecord = require('../models/EinvoiceRecord');
const EwayBillRecord = require('../models/EwayBillRecord');
const TdsTcsTransaction = require('../models/TdsTcsTransaction');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  NON_ACTIVE_STATUSES,
  logTaxAudit,
  syncGstFromErpDocuments,
  classifyItcEligibility,
  recordManualGstEntry,
  buildGstSummaryReports,
  prepareEinvoiceFromSale,
  submitEinvoiceToPortal,
  cancelEinvoice,
  prepareEwayBillFromSource,
  submitEwayBillToPortal,
  extendEwayBill,
  cancelEwayBill,
  previewTdsOrTcs,
  recordTdsTcsTransaction,
  reverseTdsTcsTransaction,
} = require('../services/gstTaxService');
const { getPortalIntegrationStatus } = require('../services/gstPortalService');
const { round2, validateGstin, validatePan, getFinancialYear } = require('../services/taxEngineService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Lookups & Dashboard KPI Summary ───────────────────────────────────────────

const getGstLookups = async (req, res, next) => {
  try {
    const [companies, customers, suppliers, salesInvoices, purchaseBills, taxSlabs, rules, accounts] = await Promise.all([
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name legalName gstin pan address isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      Customer.find({})
        .select('name phone email gstin billingAddress isActive')
        .sort({ name: 1 })
        .lean(),
      Supplier.find({})
        .select('supplierCode name phone email gstin pan billingAddress isActive')
        .sort({ name: 1 })
        .lean(),
      Sale.find({ saleType: 'invoice', status: { $nin: NON_ACTIVE_STATUSES } })
        .select('invoiceNumber invoiceDate customer customerName customerGstin subtotal cgstTotal sgstTotal igstTotal totalTax grandTotal isInterstate items')
        .sort({ invoiceDate: -1 })
        .limit(100)
        .lean(),
      Purchase.find({ purchaseType: 'bill', status: { $nin: NON_ACTIVE_STATUSES } })
        .select('billNumber billDate supplier supplierName supplierGstin subtotal cgstTotal sgstTotal igstTotal totalTax grandTotal isInterstate items')
        .sort({ billDate: -1 })
        .limit(100)
        .lean(),
      TaxMaster.find({ isActive: { $ne: false } })
        .select('code name taxType rate cgstRate sgstRate igstRate scope')
        .sort({ rate: 1 })
        .lean(),
      TaxConfigRule.find({})
        .sort({ ruleType: 1, sectionCode: 1, effectiveFrom: -1 })
        .lean(),
      ChartAccount.find({ isActive: { $ne: false } })
        .select('code name accountType')
        .sort({ code: 1 })
        .lean(),
    ]);

    return successResponse(res, 200, 'GST & Tax lookups retrieved successfully.', {
      companies,
      customers,
      suppliers,
      salesInvoices,
      purchaseBills,
      taxSlabs,
      rules,
      accounts,
      portalStatus: getPortalIntegrationStatus(),
      currentFinancialYear: getFinancialYear(),
    });
  } catch (error) {
    next(error);
  }
};

const getTaxOverviewKpis = async (req, res, next) => {
  try {
    await syncGstFromErpDocuments(req.user._id);

    const [gstDocs, tdsDocs, eInvCount, ewbCount] = await Promise.all([
      GstTransaction.find({ status: { $ne: 'Cancelled' } }).lean(),
      TdsTcsTransaction.find({ status: { $ne: 'Reversed' } }).select('taxCategory taxAmount status').lean(),
      EinvoiceRecord.countDocuments({ status: { $ne: 'Cancelled' } }),
      EwayBillRecord.countDocuments({ status: { $ne: 'Cancelled' } }),
    ]);

    const gstSummary = buildGstSummaryReports(gstDocs);
    let tdsPayable = 0;
    let tdsDeposited = 0;
    let tcsPayable = 0;
    let tcsDeposited = 0;

    for (const t of tdsDocs) {
      if (t.taxCategory === 'TDS') {
        if (t.status === 'Deposited') tdsDeposited = round2(tdsDeposited + t.taxAmount);
        else tdsPayable = round2(tdsPayable + t.taxAmount);
      } else {
        if (t.status === 'Deposited') tcsDeposited = round2(tcsDeposited + t.taxAmount);
        else tcsPayable = round2(tcsPayable + t.taxAmount);
      }
    }

    return successResponse(res, 200, 'GST & Tax overview KPIs retrieved.', {
      kpis: {
        outputGst: gstSummary.outputSummary.totalOutputGst,
        eligibleItc: gstSummary.itcSummary.eligibleItcTotal,
        ineligibleItc: gstSummary.itcSummary.ineligibleItcTotal,
        netGstPayable: gstSummary.liability.netGstPayable,
        netGstReceivable: gstSummary.liability.netGstReceivable,
        tdsPayable,
        tdsDeposited,
        tcsPayable,
        tcsDeposited,
        einvoiceCount: eInvCount,
        ewayBillCount: ewbCount,
      },
      portalStatus: getPortalIntegrationStatus(),
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. GST Management & Reports ───────────────────────────────────────────────

const buildGstFilter = (q) => {
  const filter = {};
  if (q.direction && q.direction !== 'all') filter.direction = q.direction;
  if (q.taxPeriod && q.taxPeriod !== 'all') filter.taxPeriod = q.taxPeriod;
  if (q.financialYear && q.financialYear !== 'all') filter.financialYear = q.financialYear;
  if (q.itcEligibility && q.itcEligibility !== 'all') filter.itcEligibility = q.itcEligibility;
  if (q.status && q.status !== 'all') filter.status = q.status;

  if (q.fromDate || q.toDate) {
    filter.documentDate = {};
    if (q.fromDate) filter.documentDate.$gte = new Date(q.fromDate);
    if (q.toDate) {
      const end = new Date(q.toDate);
      end.setHours(23, 59, 59, 999);
      filter.documentDate.$lte = end;
    }
  }

  const search = (q.search || '').trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ documentNumber: rx }, { partyName: rx }, { partyGstin: rx }, { hsnSacSummary: rx }];
  }
  return filter;
};

const syncGstTransactions = async (req, res, next) => {
  try {
    const result = await syncGstFromErpDocuments(req.user._id);
    return successResponse(res, 200, `Synced ${result.syncedCount} new GST transaction(s) from Sales & Purchase.`, result);
  } catch (error) {
    next(error);
  }
};

const getGstTransactions = async (req, res, next) => {
  try {
    await syncGstFromErpDocuments(req.user._id);

    const { page, limit, skip } = parsePagination(req.query);
    const filter = buildGstFilter(req.query);
    const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortField = req.query.sortBy === 'amount' ? 'grandTotal' : 'documentDate';

    const [records, total, filteredAll] = await Promise.all([
      GstTransaction.find(filter)
        .sort({ [sortField]: sortDir, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      GstTransaction.countDocuments(filter),
      GstTransaction.find(filter).lean(),
    ]);

    const summary = buildGstSummaryReports(filteredAll);

    return successResponse(res, 200, 'GST transactions retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary,
    });
  } catch (error) {
    next(error);
  }
};

const createManualGstAdjustment = async (req, res, next) => {
  try {
    const record = await recordManualGstEntry(req.body, req.user._id);
    return successResponse(res, 201, `GST entry ${record.documentNumber} recorded.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateGstItcEligibility = async (req, res, next) => {
  try {
    const record = await classifyItcEligibility(req.params.id, req.body, req.user._id);
    return successResponse(res, 200, `ITC status updated to ${record.itcEligibility}.`, { record });
  } catch (error) {
    next(error);
  }
};

const getGstReports = async (req, res, next) => {
  try {
    await syncGstFromErpDocuments(req.user._id);
    const filter = buildGstFilter(req.query);
    const docs = await GstTransaction.find(filter).sort({ documentDate: -1 }).lean();
    const reports = buildGstSummaryReports(docs);
    return successResponse(res, 200, 'GST reports generated from live ERP transactions.', {
      reports,
      transactions: docs,
      portalStatus: getPortalIntegrationStatus(),
    });
  } catch (error) {
    next(error);
  }
};

const validateTaxIdentifiers = async (req, res) => {
  const gstin = validateGstin(req.body.gstin || '');
  const pan = validatePan(req.body.pan || '');
  return successResponse(res, 200, 'Tax identifiers validated.', { gstin, pan });
};

// ── 2. E-Invoice Management ───────────────────────────────────────────────────

const getEinvoices = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ invoiceNumber: rx }, { buyerName: rx }, { buyerGstin: rx }, { irn: rx }];
    }

    const [records, total, statusCounts] = await Promise.all([
      EinvoiceRecord.find(filter).sort({ invoiceDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      EinvoiceRecord.countDocuments(filter),
      EinvoiceRecord.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    return successResponse(res, 200, 'E-Invoice records retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      statusCounts: Object.fromEntries(statusCounts.map((s) => [s._id, s.count])),
      portalStatus: getPortalIntegrationStatus().irp,
    });
  } catch (error) {
    next(error);
  }
};

const prepareEinvoice = async (req, res, next) => {
  try {
    const record = await prepareEinvoiceFromSale(req.body.saleId, req.body.companyId, req.user._id);
    return successResponse(res, 201, `E-Invoice prepared for ${record.invoiceNumber}.`, { record });
  } catch (error) {
    next(error);
  }
};

const submitEinvoice = async (req, res, next) => {
  try {
    const { record, portalResponse } = await submitEinvoiceToPortal(req.params.id, req.user._id);
    return successResponse(
      res,
      200,
      portalResponse.submitted
        ? `IRN generated successfully: ${record.irn}`
        : `E-Invoice status: ${record.status} — ${portalResponse.message}`,
      { record, portalResponse }
    );
  } catch (error) {
    next(error);
  }
};

const cancelEinvoiceController = async (req, res, next) => {
  try {
    const record = await cancelEinvoice(req.params.id, req.body, req.user._id);
    return successResponse(res, 200, `E-Invoice ${record.invoiceNumber} cancelled.`, { record });
  } catch (error) {
    next(error);
  }
};

// ── 3. E-Way Bill Management ──────────────────────────────────────────────────

const getEwayBills = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.supplyDirection && req.query.supplyDirection !== 'all') {
      filter.supplyDirection = req.query.supplyDirection;
    }
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { documentNumber: rx },
        { ewayBillNumber: rx },
        { 'consignor.name': rx },
        { 'consignee.name': rx },
        { vehicleNumber: rx },
      ];
    }

    const [records, total, statusCounts] = await Promise.all([
      EwayBillRecord.find(filter).sort({ documentDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      EwayBillRecord.countDocuments(filter),
      EwayBillRecord.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    return successResponse(res, 200, 'E-Way Bill records retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      statusCounts: Object.fromEntries(statusCounts.map((s) => [s._id, s.count])),
      portalStatus: getPortalIntegrationStatus().ewb,
    });
  } catch (error) {
    next(error);
  }
};

const prepareEwayBill = async (req, res, next) => {
  try {
    const record = await prepareEwayBillFromSource(req.body, req.user._id);
    return successResponse(res, 201, `E-Way Bill prepared for ${record.documentNumber}.`, { record });
  } catch (error) {
    next(error);
  }
};

const submitEwayBill = async (req, res, next) => {
  try {
    const { record, portalResponse } = await submitEwayBillToPortal(req.params.id, req.user._id);
    return successResponse(
      res,
      200,
      portalResponse.submitted
        ? `E-Way Bill generated: ${record.ewayBillNumber}`
        : `E-Way Bill status: ${record.status} — ${portalResponse.message}`,
      { record, portalResponse }
    );
  } catch (error) {
    next(error);
  }
};

const extendEwayBillController = async (req, res, next) => {
  try {
    const record = await extendEwayBill(req.params.id, req.body, req.user._id);
    return successResponse(res, 200, `Extended E-Way Bill validity for ${record.documentNumber}.`, { record });
  } catch (error) {
    next(error);
  }
};

const cancelEwayBillController = async (req, res, next) => {
  try {
    const record = await cancelEwayBill(req.params.id, req.body, req.user._id);
    return successResponse(res, 200, `E-Way Bill ${record.documentNumber} cancelled.`, { record });
  } catch (error) {
    next(error);
  }
};

// ── 4 & 5. Configurable TDS / TCS Rules & Transactions ────────────────────────

const getTaxRules = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.ruleType && req.query.ruleType !== 'all') filter.ruleType = req.query.ruleType;
    const records = await TaxConfigRule.find(filter).sort({ ruleType: 1, sectionCode: 1, effectiveFrom: -1 }).lean();
    return successResponse(res, 200, 'Tax rules retrieved successfully.', { records });
  } catch (error) {
    next(error);
  }
};

const createTaxRule = async (req, res, next) => {
  try {
    const existing = await TaxConfigRule.findOne({
      ruleType: req.body.ruleType,
      sectionCode: String(req.body.sectionCode || '').toUpperCase().trim(),
      effectiveFrom: req.body.effectiveFrom ? new Date(req.body.effectiveFrom) : new Date('2026-04-01T00:00:00.000Z'),
    }).lean();
    if (existing) {
      return errorResponse(res, 409, `A ${req.body.ruleType} rule for section ${existing.sectionCode} with that effective date already exists.`);
    }

    const record = await TaxConfigRule.create({
      ...req.body,
      effectiveFrom: req.body.effectiveFrom || new Date('2026-04-01T00:00:00.000Z'),
      createdBy: req.user._id,
    });
    await logTaxAudit({
      action: 'tax_config',
      voucherType: req.body.ruleType.toLowerCase(),
      voucherId: record._id,
      voucherNumber: record.sectionCode,
      details: `Created ${record.ruleType} rule ${record.sectionCode} (${record.rate}%)`,
      amount: 0,
      userId: req.user._id,
    });
    return successResponse(res, 201, `Tax rule ${record.ruleType} ${record.sectionCode} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateTaxRule = async (req, res, next) => {
  try {
    const record = await TaxConfigRule.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!record) return errorResponse(res, 404, 'Tax rule not found.');
    await logTaxAudit({
      action: 'tax_config',
      voucherType: record.ruleType.toLowerCase(),
      voucherId: record._id,
      voucherNumber: record.sectionCode,
      details: `Updated ${record.ruleType} rule ${record.sectionCode} (${record.rate}%)`,
      amount: 0,
      userId: req.user._id,
    });
    return successResponse(res, 200, `Tax rule ${record.sectionCode} updated.`, { record });
  } catch (error) {
    next(error);
  }
};

const deleteTaxRule = async (req, res, next) => {
  try {
    const usedCount = await TdsTcsTransaction.countDocuments({ ruleId: req.params.id });
    if (usedCount > 0) {
      return errorResponse(res, 409, 'Cannot delete a tax rule linked to recorded TDS/TCS transactions. Deactivate it instead.');
    }
    const deleted = await TaxConfigRule.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 404, 'Tax rule not found.');
    return successResponse(res, 200, `Tax rule ${deleted.sectionCode} deleted.`);
  } catch (error) {
    next(error);
  }
};

const previewTdsTcsController = async (req, res, next) => {
  try {
    const preview = await previewTdsOrTcs(req.body);
    return successResponse(res, 200, 'Tax calculation preview computed.', preview);
  } catch (error) {
    next(error);
  }
};

const getTdsTcsTransactions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.taxCategory && req.query.taxCategory !== 'all') filter.taxCategory = req.query.taxCategory;
    if (req.query.financialYear && req.query.financialYear !== 'all') filter.financialYear = req.query.financialYear;
    if (req.query.quarter && req.query.quarter !== 'all') filter.quarter = req.query.quarter;
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.sectionCode && req.query.sectionCode !== 'all') filter.sectionCode = req.query.sectionCode;

    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ transactionNumber: rx }, { partyName: rx }, { partyPan: rx }, { sectionCode: rx }, { sourceNumber: rx }];
    }

    const [records, total, allFiltered] = await Promise.all([
      TdsTcsTransaction.find(filter)
        .sort({ transactionDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('ruleId', 'sectionCode name rate singleThreshold annualThreshold')
        .lean(),
      TdsTcsTransaction.countDocuments(filter),
      TdsTcsTransaction.find(filter).lean(),
    ]);

    let totalTaxable = 0;
    let totalTaxAmount = 0;
    let payableAmount = 0;
    let depositedAmount = 0;
    const bySection = new Map();

    for (const r of allFiltered) {
      if (r.status === 'Reversed') continue;
      totalTaxable = round2(totalTaxable + Number(r.taxableAmount || 0));
      totalTaxAmount = round2(totalTaxAmount + Number(r.taxAmount || 0));
      if (r.status === 'Deposited') depositedAmount = round2(depositedAmount + Number(r.taxAmount || 0));
      else payableAmount = round2(payableAmount + Number(r.taxAmount || 0));

      if (!bySection.has(r.sectionCode)) {
        bySection.set(r.sectionCode, { sectionCode: r.sectionCode, count: 0, taxableAmount: 0, taxAmount: 0 });
      }
      const sec = bySection.get(r.sectionCode);
      sec.count += 1;
      sec.taxableAmount = round2(sec.taxableAmount + Number(r.taxableAmount || 0));
      sec.taxAmount = round2(sec.taxAmount + Number(r.taxAmount || 0));
    }

    return successResponse(res, 200, 'TDS/TCS transactions retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        totalTaxable,
        totalTaxAmount,
        payableAmount,
        depositedAmount,
        sectionBreakdown: Array.from(bySection.values()),
      },
    });
  } catch (error) {
    next(error);
  }
};

const createTdsTcsController = async (req, res, next) => {
  try {
    const record = await recordTdsTcsTransaction(req.body, req.user._id);
    return successResponse(res, 201, `${record.taxCategory} ${record.transactionNumber} recorded.`, { record });
  } catch (error) {
    next(error);
  }
};

const markTdsTcsDeposited = async (req, res, next) => {
  try {
    const existing = await TdsTcsTransaction.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Tax transaction not found.');
    if (existing.status === 'Reversed') return errorResponse(res, 409, 'Reversed transaction cannot be marked deposited.');

    existing.status = 'Deposited';
    existing.challanNumber = req.body.challanNumber || existing.challanNumber || '';
    existing.challanDate = req.body.challanDate || new Date();
    await existing.save();

    await logTaxAudit({
      action: 'update',
      voucherType: existing.taxCategory.toLowerCase(),
      voucherId: existing._id,
      voucherNumber: existing.transactionNumber,
      details: `Marked ${existing.transactionNumber} Deposited (Challan: ${existing.challanNumber || 'N/A'})`,
      amount: existing.taxAmount,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Marked ${existing.transactionNumber} deposited.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const reverseTdsTcsController = async (req, res, next) => {
  try {
    const record = await reverseTdsTcsTransaction(req.params.id, req.body?.reason, req.user._id);
    return successResponse(res, 200, `Reversed ${record.transactionNumber} cleanly.`, { record });
  } catch (error) {
    next(error);
  }
};

const getTaxAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'gst_tax' })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'GST & Tax audit logs retrieved.', { records: logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getGstLookups,
  getTaxOverviewKpis,
  syncGstTransactions,
  getGstTransactions,
  createManualGstAdjustment,
  updateGstItcEligibility,
  getGstReports,
  validateTaxIdentifiers,
  getEinvoices,
  prepareEinvoice,
  submitEinvoice,
  cancelEinvoiceController,
  getEwayBills,
  prepareEwayBill,
  submitEwayBill,
  extendEwayBillController,
  cancelEwayBillController,
  getTaxRules,
  createTaxRule,
  updateTaxRule,
  deleteTaxRule,
  previewTdsTcsController,
  getTdsTcsTransactions,
  createTdsTcsController,
  markTdsTcsDeposited,
  reverseTdsTcsController,
  getTaxAuditLogs,
};
