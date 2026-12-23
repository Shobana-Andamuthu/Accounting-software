const fs = require('fs');
const AssetCategory = require('../models/AssetCategory');
const FixedAsset = require('../models/FixedAsset');
const AssetDepreciation = require('../models/AssetDepreciation');
const Purchase = require('../models/Purchase');
const Supplier = require('../models/Supplier');
const User = require('../models/User');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  ensureDefaultAssetCategories,
  listAssetCategories,
  createAssetCategory,
  updateAssetCategory,
  createFixedAsset,
  updateFixedAsset,
  transferAssetLocation,
  recordAssetMaintenance,
  saveAssetAttachment,
  resolveAssetAttachmentFile,
  calculateDepreciationRun,
  postDepreciationEntry,
  reverseDepreciationEntry,
  generateAssetSchedule,
  disposeFixedAsset,
  getAssetKpis,
  getAssetReports,
} = require('../services/fixedAssetService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

// ── Lookups, KPIs, Reports & Audit ───────────────────────────────────────────

const getLookups = async (req, res, next) => {
  try {
    const [categories, suppliers, accounts, banks, employees, purchaseBills, linkedAssets] = await Promise.all([
      listAssetCategories(req.user._id),
      Supplier.find({ isActive: { $ne: false } }).select('name gstin phone email').sort({ name: 1 }).lean(),
      ChartAccount.find({ isActive: { $ne: false } }).select('code name accountType subType').sort({ code: 1 }).lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind bankName accountNumber currentBalance isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      User.find({ isActive: true }).select('name email role').sort({ name: 1 }).lean(),
      Purchase.find({ purchaseType: 'bill', status: { $nin: ['draft', 'cancelled', 'reversed'] } })
        .select('billNumber vendorInvoiceNo billDate supplier supplierName grandTotal items')
        .sort({ billDate: -1 })
        .limit(40)
        .lean(),
      FixedAsset.find({ linkedPurchaseId: { $ne: null } }).select('linkedPurchaseId linkedPurchaseLineId assetCode').lean(),
    ]);

    const linkedSet = new Map(
      linkedAssets.map((a) => [`${String(a.linkedPurchaseId)}::${a.linkedPurchaseLineId || ''}`, a.assetCode])
    );

    const eligiblePurchaseBills = purchaseBills.map((b) => ({
      ...b,
      registeredAssetCode: linkedSet.get(`${String(b._id)}::`) || null,
      items: (b.items || []).map((it) => ({
        ...it,
        registeredAssetCode: linkedSet.get(`${String(b._id)}::${String(it._id)}`) || null,
      })),
    }));

    return successResponse(res, 200, 'Fixed asset lookups retrieved successfully.', {
      categories,
      suppliers,
      accounts,
      assetAccounts: accounts.filter((a) => String(a.accountType || '').toLowerCase() === 'asset'),
      depExpenseAccounts: accounts.filter((a) => String(a.accountType || '').toLowerCase() === 'expense'),
      disposalAccounts: accounts.filter((a) => ['income', 'revenue', 'expense'].includes(String(a.accountType || '').toLowerCase())),
      banks,
      employees,
      eligiblePurchaseBills,
    });
  } catch (error) {
    next(error);
  }
};

const getKpis = async (req, res, next) => {
  try {
    const kpis = await getAssetKpis();
    return successResponse(res, 200, 'Fixed asset KPIs retrieved successfully.', { kpis });
  } catch (error) {
    next(error);
  }
};

const getReports = async (req, res, next) => {
  try {
    const reports = await getAssetReports();
    return successResponse(res, 200, 'Fixed asset reports generated successfully.', reports);
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { module: 'fixed_assets' };
    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('performedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);
    return successResponse(res, 200, 'Fixed asset audit logs retrieved.', {
      logs,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

// ── Categories ───────────────────────────────────────────────────────────────

const getCategories = async (req, res, next) => {
  try {
    const categories = await listAssetCategories(req.user._id);
    return successResponse(res, 200, 'Asset categories retrieved.', { categories });
  } catch (error) {
    next(error);
  }
};

const postCategory = async (req, res, next) => {
  try {
    const category = await createAssetCategory(req.body, req.user);
    return successResponse(res, 201, `Asset category "${category.name}" created.`, { category });
  } catch (error) {
    next(error);
  }
};

const putCategory = async (req, res, next) => {
  try {
    const category = await updateAssetCategory(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Asset category "${category.name}" updated.`, { category });
  } catch (error) {
    next(error);
  }
};

// ── Asset Register ───────────────────────────────────────────────────────────

const getAssets = async (req, res, next) => {
  try {
    await ensureDefaultAssetCategories(req.user._id);
    const { page, limit, skip } = parsePagination(req.query);
    const { search, category, status, department, depreciationMethod, sortBy = 'purchaseDate', sortOrder = 'desc' } = req.query;

    const filter = {};
    if (category && category !== 'all') filter.categoryName = category;
    if (status && status !== 'all') filter.status = status;
    if (department && department !== 'all') filter.department = department;
    if (depreciationMethod && depreciationMethod !== 'all') filter.depreciationMethod = depreciationMethod;

    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [
        { assetCode: rx },
        { name: rx },
        { serialNumber: rx },
        { location: rx },
        { department: rx },
        { supplierName: rx },
        { assignedEmployeeName: rx },
        { vendorInvoiceNo: rx },
      ];
    }

    const allowedSort = new Set(['purchaseDate', 'assetCode', 'name', 'purchaseCost', 'currentBookValue', 'createdAt']);
    const sortField = allowedSort.has(sortBy) ? sortBy : 'purchaseDate';
    const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

    const [records, total, kpis] = await Promise.all([
      FixedAsset.find(filter)
        .populate('category', 'code name')
        .populate('supplier', 'name gstin')
        .populate('assignedEmployee', 'name email')
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FixedAsset.countDocuments(filter),
      getAssetKpis(),
    ]);

    return successResponse(res, 200, 'Fixed assets retrieved successfully.', {
      records,
      kpis,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const getAssetById = async (req, res, next) => {
  try {
    const [asset, depreciationHistory] = await Promise.all([
      FixedAsset.findById(req.params.id)
        .populate('category', 'code name defaultDepreciationMethod')
        .populate('supplier', 'name gstin phone email')
        .populate('assignedEmployee', 'name email')
        .populate('assetAccount', 'code name')
        .populate('accumulatedDepAccount', 'code name')
        .populate('depExpenseAccount', 'code name')
        .populate('disposalGainLossAccount', 'code name')
        .populate('acquisitionJournalEntryId', 'entryNumber entryDate totalDebit')
        .populate('disposal.journalEntryId', 'entryNumber entryDate totalDebit')
        .populate('disposal.bankAccount', 'bankName accountName accountNumber')
        .lean(),
      AssetDepreciation.find({ asset: req.params.id })
        .populate('journalEntryId', 'entryNumber entryDate')
        .sort({ periodStart: -1, createdAt: -1 })
        .lean(),
    ]);

    if (!asset) {
      return errorResponse(res, 404, 'Fixed asset not found.');
    }

    return successResponse(res, 200, 'Fixed asset details retrieved.', {
      record: asset,
      depreciationHistory,
    });
  } catch (error) {
    next(error);
  }
};

const postAsset = async (req, res, next) => {
  try {
    const asset = await createFixedAsset(req.body, req.user);
    return successResponse(res, 201, `Fixed asset ${asset.assetCode} registered successfully.`, { record: asset });
  } catch (error) {
    next(error);
  }
};

const putAsset = async (req, res, next) => {
  try {
    const asset = await updateFixedAsset(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Fixed asset ${asset.assetCode} updated successfully.`, { record: asset });
  } catch (error) {
    next(error);
  }
};

const postTransfer = async (req, res, next) => {
  try {
    const asset = await transferAssetLocation(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Asset ${asset.assetCode} transfer recorded.`, { record: asset });
  } catch (error) {
    next(error);
  }
};

const postMaintenance = async (req, res, next) => {
  try {
    const asset = await recordAssetMaintenance(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Maintenance recorded for ${asset.assetCode}.`, { record: asset });
  } catch (error) {
    next(error);
  }
};

const postAttachment = async (req, res, next) => {
  try {
    const attachment = await saveAssetAttachment(req.params.id, req.body, req.user);
    return successResponse(res, 201, `Document "${attachment.originalName}" uploaded.`, { attachment });
  } catch (error) {
    next(error);
  }
};

const getAttachment = async (req, res, next) => {
  try {
    const { attachment, absPath } = await resolveAssetAttachmentFile(req.params.id, req.params.fileId);
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${attachment.originalName}"`);
    return fs.createReadStream(absPath).pipe(res);
  } catch (error) {
    next(error);
  }
};

// ── Depreciation ─────────────────────────────────────────────────────────────

const getDepreciations = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { search, financialYear, periodType, status, method } = req.query;

    const filter = {};
    if (financialYear && financialYear !== 'all') filter.financialYear = financialYear;
    if (periodType && periodType !== 'all') filter.periodType = periodType;
    if (status && status !== 'all') filter.status = status;
    if (method && method !== 'all') filter.method = method;
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [{ depreciationNumber: rx }, { assetCode: rx }, { assetName: rx }, { periodKey: rx }];
    }

    const [records, total] = await Promise.all([
      AssetDepreciation.find(filter)
        .populate('journalEntryId', 'entryNumber entryDate')
        .sort({ periodEnd: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AssetDepreciation.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Depreciation entries retrieved.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const postCalculateDepreciation = async (req, res, next) => {
  try {
    const result = await calculateDepreciationRun(req.body, req.user);
    return successResponse(
      res,
      200,
      `Calculated ${result.created.length} depreciation entry(ies) (${result.skipped.length} skipped).`,
      result
    );
  } catch (error) {
    next(error);
  }
};

const postApproveDepreciation = async (req, res, next) => {
  try {
    const entry = await postDepreciationEntry(req.params.id, req.user);
    return successResponse(res, 200, `Depreciation ${entry.depreciationNumber} posted to Accounting Ledger.`, { record: entry });
  } catch (error) {
    next(error);
  }
};

const postBatchDepreciation = async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    if (ids.length === 0) {
      return errorResponse(res, 400, 'Select at least one Calculated depreciation entry to post.');
    }
    const posted = [];
    const failed = [];
    for (const id of ids) {
      try {
        const entry = await postDepreciationEntry(id, req.user);
        posted.push(entry);
      } catch (err) {
        failed.push({ id, message: err.message });
      }
    }
    return successResponse(res, 200, `Posted ${posted.length} entry(ies)${failed.length ? `, ${failed.length} skipped` : ''}.`, {
      posted,
      failed,
    });
  } catch (error) {
    next(error);
  }
};

const postReverseDepreciation = async (req, res, next) => {
  try {
    const entry = await reverseDepreciationEntry(req.params.id, req.user);
    return successResponse(res, 200, `Depreciation ${entry.depreciationNumber} reversed cleanly.`, { record: entry });
  } catch (error) {
    next(error);
  }
};

const getAssetSchedule = async (req, res, next) => {
  try {
    const periodType = req.query.periodType === 'monthly' ? 'monthly' : 'yearly';
    const data = await generateAssetSchedule(req.params.id, periodType);
    return successResponse(res, 200, 'Asset depreciation schedule generated.', data);
  } catch (error) {
    next(error);
  }
};

// ── Disposal ─────────────────────────────────────────────────────────────────

const postDisposeAsset = async (req, res, next) => {
  try {
    const asset = await disposeFixedAsset(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Asset ${asset.assetCode} disposed and balanced accounting entry posted.`, { record: asset });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLookups,
  getKpis,
  getReports,
  getAuditLogs,
  getCategories,
  postCategory,
  putCategory,
  getAssets,
  getAssetById,
  postAsset,
  putAsset,
  postTransfer,
  postMaintenance,
  postAttachment,
  getAttachment,
  getDepreciations,
  postCalculateDepreciation,
  postApproveDepreciation,
  postBatchDepreciation,
  postReverseDepreciation,
  getAssetSchedule,
  postDisposeAsset,
};
