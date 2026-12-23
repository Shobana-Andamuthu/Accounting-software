const fs = require('fs');
const path = require('path');
const AssetCategory = require('../models/AssetCategory');
const FixedAsset = require('../models/FixedAsset');
const AssetDepreciation = require('../models/AssetDepreciation');
const Purchase = require('../models/Purchase');
const Supplier = require('../models/Supplier');
const User = require('../models/User');
const ChartAccount = require('../models/ChartAccount');
const BankMaster = require('../models/BankMaster');
const JournalEntry = require('../models/JournalEntry');
const BankingTransaction = require('../models/BankingTransaction');
const AuditLog = require('../models/AuditLog');
const { round2, getFinancialYear } = require('./taxEngineService');
const {
  withSession,
  runInTransaction,
  generateVoucherNumber,
  ensureControlAccount,
  resolveBankAndLedger,
  postToLedger,
} = require('./accountingService');
const { generateBankingNumber } = require('./bankingService');

const UPLOAD_ROOT = path.resolve(__dirname, '../uploads/assets');
const MAX_DOC_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf']);

const ASSET_CONTROL_ACCOUNTS = {
  FIXED_ASSET: {
    code: '1500',
    name: 'Fixed Assets Control',
    accountType: 'Asset',
    subType: 'Fixed Asset',
    balanceType: 'debit',
  },
  ACCUMULATED_DEP: {
    code: '1590',
    name: 'Accumulated Depreciation',
    accountType: 'Asset',
    subType: 'Accumulated Depreciation',
    balanceType: 'credit',
  },
  DEPRECIATION_EXPENSE: {
    code: '5300',
    name: 'Depreciation Expense',
    accountType: 'Expense',
    subType: 'Indirect Expense',
    balanceType: 'debit',
  },
  DISPOSAL_GAIN_LOSS: {
    code: '4200',
    name: 'Gain / Loss on Asset Disposal',
    accountType: 'Income',
    subType: 'Other Income',
    balanceType: 'credit',
  },
};

const DEFAULT_ASSET_CATEGORIES = [
  {
    code: 'LAND',
    name: 'Land',
    description: 'Freehold and leasehold land (non-depreciable by default)',
    isDepreciable: false,
    defaultDepreciationMethod: 'None',
    defaultUsefulLifeYears: 0,
    defaultDepreciationRatePct: 0,
    defaultResidualPct: 100,
  },
  {
    code: 'BLDG',
    name: 'Buildings',
    description: 'Factory premises, offices, and warehouses',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 30,
    defaultDepreciationRatePct: 5,
    defaultResidualPct: 5,
  },
  {
    code: 'MACH',
    name: 'Machinery',
    description: 'Plant machinery and industrial production equipment',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 15,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
  },
  {
    code: 'COMP',
    name: 'Computers and Laptops',
    description: 'Servers, desktops, laptops, and IT hardware',
    isDepreciable: true,
    defaultDepreciationMethod: 'WDV',
    defaultUsefulLifeYears: 3,
    defaultDepreciationRatePct: 40,
    defaultResidualPct: 5,
  },
  {
    code: 'OFFEQ',
    name: 'Office Equipment',
    description: 'Printers, scanners, conference systems, and copiers',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 5,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
  },
  {
    code: 'FURN',
    name: 'Furniture and Fixtures',
    description: 'Workstations, desks, chairs, shelving, and fittings',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 10,
    defaultDepreciationRatePct: 10,
    defaultResidualPct: 5,
  },
  {
    code: 'VEH',
    name: 'Vehicles',
    description: 'Commercial delivery vans, trucks, and company cars',
    isDepreciable: true,
    defaultDepreciationMethod: 'WDV',
    defaultUsefulLifeYears: 8,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
  },
  {
    code: 'ELEC',
    name: 'Electrical Equipment',
    description: 'Generators, UPS systems, transformers, and AC units',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 10,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
  },
  {
    code: 'OTHER',
    name: 'Other Fixed Assets',
    description: 'Miscellaneous capitalized fixed assets',
    isDepreciable: true,
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 5,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
  },
];

const ensureAssetControlAccount = async (key, userId, session = null) => {
  const cfg = ASSET_CONTROL_ACCOUNTS[key];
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
        description: `System fixed asset account: ${cfg.name}`,
        createdBy: userId,
      },
    ],
    session ? { session } : undefined
  );
  return created.toObject ? created.toObject() : created;
};

const ensureDefaultAssetCategories = async (userId) => {
  const count = await AssetCategory.countDocuments({});
  if (count > 0 || !userId) return;

  const [assetAcc, accumAcc, depExpAcc, dispAcc] = await Promise.all([
    ensureAssetControlAccount('FIXED_ASSET', userId),
    ensureAssetControlAccount('ACCUMULATED_DEP', userId),
    ensureAssetControlAccount('DEPRECIATION_EXPENSE', userId),
    ensureAssetControlAccount('DISPOSAL_GAIN_LOSS', userId),
  ]);

  const docs = DEFAULT_ASSET_CATEGORIES.map((c) => ({
    ...c,
    assetAccount: assetAcc?._id || null,
    accumulatedDepAccount: accumAcc?._id || null,
    depExpenseAccount: depExpAcc?._id || null,
    disposalGainLossAccount: dispAcc?._id || null,
    isSystem: true,
    isActive: true,
    createdBy: userId,
  }));

  try {
    await AssetCategory.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
};

const generateSequentialNumber = async (Model, field, prefix, session = null) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(Model.find({ [field]: regex }).select(field).lean(), session);
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d[field] || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

const logAssetAudit = async ({
  action,
  voucherType = 'fixed_asset',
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
        module: 'fixed_assets',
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

// ── File Upload Security & Magic-Byte Validation ─────────────────────────────

const hasValidFileSignature = (buf, mime) => {
  if (!buf || buf.length < 4) return false;
  if (mime === 'application/pdf') return buf.slice(0, 4).toString('ascii') === '%PDF';
  if (mime === 'image/png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === 'image/jpeg' || mime === 'image/jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/webp') {
    return buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
};

const saveAssetAttachment = async (assetId, { originalName, mimeType, base64Data, docType = 'other' }, user) => {
  const asset = await FixedAsset.findById(assetId);
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }

  const normalizedMime = String(mimeType || '').toLowerCase().trim();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    const err = new Error('Unsupported document type. Allowed formats: PNG, JPEG, WEBP, or PDF.');
    err.statusCode = 400;
    throw err;
  }

  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanB64) {
    const err = new Error('Document file content is required.');
    err.statusCode = 400;
    throw err;
  }

  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_DOC_BYTES) {
    const err = new Error('Document size must be between 1 byte and 3 MB.');
    err.statusCode = 400;
    throw err;
  }

  if (!hasValidFileSignature(buffer, normalizedMime)) {
    const err = new Error('Invalid or corrupted file signature for the declared MIME type.');
    err.statusCode = 400;
    throw err;
  }

  const baseName = path.basename(String(originalName || 'asset-doc')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storedName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${baseName}`;
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const absPath = path.join(UPLOAD_ROOT, storedName);
  fs.writeFileSync(absPath, buffer);

  const fileId = `ASTDOC-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const validDocType = ['invoice', 'warranty', 'image', 'disposal', 'other'].includes(docType) ? docType : 'other';
  const attachment = {
    fileId,
    docType: validDocType,
    originalName: originalName || baseName,
    mimeType: normalizedMime,
    size: buffer.length,
    storedPath: storedName,
    uploadedBy: user._id,
    uploadedAt: new Date(),
  };

  asset.attachments.push(attachment);
  asset.updatedBy = user._id;
  await asset.save();

  await logAssetAudit({
    action: 'update',
    voucherId: asset._id,
    voucherNumber: asset.assetCode,
    details: `Uploaded ${validDocType} document: ${attachment.originalName} (${buffer.length} bytes)`,
    amount: 0,
    userId: user._id,
  });

  return attachment;
};

const resolveAssetAttachmentFile = async (assetId, fileId) => {
  const asset = await FixedAsset.findById(assetId).lean();
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }
  const att = (asset.attachments || []).find((a) => a.fileId === fileId);
  if (!att) {
    const err = new Error('Document attachment not found.');
    err.statusCode = 404;
    throw err;
  }
  const absPath = path.resolve(UPLOAD_ROOT, path.basename(att.storedPath));
  if (!absPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(absPath)) {
    const err = new Error('Document file could not be located on server storage.');
    err.statusCode = 404;
    throw err;
  }
  return { attachment: att, absPath };
};

// ── Account & Reference Resolvers ────────────────────────────────────────────

const resolveAssetAccounts = async (payload, categoryDoc, userId, session = null) => {
  const pickAccount = async (explicitId, catId, controlKey) => {
    if (explicitId) {
      const acc = await withSession(ChartAccount.findById(explicitId).lean(), session);
      if (acc) return acc._id;
    }
    if (catId) {
      const acc = await withSession(ChartAccount.findById(catId).lean(), session);
      if (acc) return acc._id;
    }
    const ctrl = await ensureAssetControlAccount(controlKey, userId, session);
    return ctrl._id;
  };

  const [assetAccount, accumulatedDepAccount, depExpenseAccount, disposalGainLossAccount] = await Promise.all([
    pickAccount(payload.assetAccount, categoryDoc?.assetAccount, 'FIXED_ASSET'),
    pickAccount(payload.accumulatedDepAccount, categoryDoc?.accumulatedDepAccount, 'ACCUMULATED_DEP'),
    pickAccount(payload.depExpenseAccount, categoryDoc?.depExpenseAccount, 'DEPRECIATION_EXPENSE'),
    pickAccount(payload.disposalGainLossAccount, categoryDoc?.disposalGainLossAccount, 'DISPOSAL_GAIN_LOSS'),
  ]);

  return { assetAccount, accumulatedDepAccount, depExpenseAccount, disposalGainLossAccount };
};

const postAcquisitionJournal = async ({ asset, paymentMode, bankAccountId, user, session }) => {
  let creditAccountId = null;
  let creditBankId = null;
  let partyType = 'none';
  let partyId = null;
  let partyName = asset.supplierName || '';

  if (paymentMode === 'bank' && bankAccountId) {
    const resolved = await resolveBankAndLedger(bankAccountId, user._id, session);
    creditAccountId = (resolved.ledgerAcc || resolved.ledgerAccount)._id;
    creditBankId = resolved.bank._id;
  } else if (paymentMode === 'cash') {
    const cashAcc = await ensureControlAccount('CASH', user._id, session);
    creditAccountId = cashAcc._id;
  } else {
    const payableAcc = await ensureControlAccount('PAYABLE', user._id, session);
    creditAccountId = payableAcc._id;
    if (asset.supplier) {
      partyType = 'supplier';
      partyId = asset.supplier;
    }
  }

  const [debitAcc, creditAcc] = await Promise.all([
    withSession(ChartAccount.findById(asset.assetAccount).lean(), session),
    withSession(ChartAccount.findById(creditAccountId).lean(), session),
  ]);

  const entryNumber = await generateVoucherNumber('JV-2627-', session);
  const amount = round2(asset.purchaseCost);
  const lines = [
    {
      account: debitAcc._id,
      accountCode: debitAcc.code,
      accountName: debitAcc.name,
      debit: amount,
      credit: 0,
      lineNarration: `Asset acquisition capitalized: ${asset.assetCode} - ${asset.name}`,
    },
    {
      account: creditAcc._id,
      accountCode: creditAcc.code,
      accountName: creditAcc.name,
      bankAccount: creditBankId,
      partyType,
      partyId,
      partyName,
      debit: 0,
      credit: amount,
      lineNarration: `Asset acquisition settlement (${paymentMode}) for ${asset.assetCode}`,
    },
  ];

  const [journalDoc] = await JournalEntry.create(
    [
      {
        entryNumber,
        voucherType: 'journal',
        entryDate: asset.purchaseDate || new Date(),
        reference: asset.vendorInvoiceNo || asset.assetCode,
        narration: `Fixed Asset Capitalization: ${asset.assetCode} (${asset.name})`,
        status: 'Posted',
        lines,
        totalDebit: amount,
        totalCredit: amount,
        amount,
        partyType,
        supplier: partyId,
        partyName,
        paymentMode: paymentMode === 'bank' ? 'Bank Transfer' : paymentMode === 'cash' ? 'Cash' : 'Payable',
        bankAccount: creditBankId,
        createdBy: user._id,
      },
    ],
    session ? { session } : undefined
  );

  await postToLedger(journalDoc, user._id, 'post', session);

  if (creditBankId) {
    const bankDoc = await withSession(BankMaster.findById(creditBankId), session);
    if (bankDoc) {
      const txnNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BTX-2627-', session);
      await BankingTransaction.create(
        [
          {
            transactionNumber: txnNumber,
            transactionDate: asset.purchaseDate || new Date(),
            type: 'withdrawal',
            account: bankDoc._id,
            accountName: `${bankDoc.bankName} - ${bankDoc.accountName}`,
            amount,
            partyType,
            supplier: partyId,
            partyName,
            counterAccount: debitAcc._id,
            paymentMode: 'Bank Transfer (NEFT/RTGS)',
            referenceNumber: asset.vendorInvoiceNo || asset.assetCode,
            category: 'Fixed Asset Acquisition',
            description: `Purchase of Fixed Asset ${asset.assetCode} - ${asset.name}`,
            status: 'Posted',
            linkedJournalEntryId: journalDoc._id,
            linkedJournalEntryNumber: entryNumber,
            linkedFixedAssetId: asset._id,
            createdBy: user._id,
          },
        ],
        session ? { session } : undefined
      );
      bankDoc.currentBalance = round2((bankDoc.currentBalance ?? bankDoc.openingBalance ?? 0) - amount);
      await bankDoc.save(session ? { session } : undefined);
    }
  }

  return journalDoc;
};

// ── CRUD: Asset Categories ───────────────────────────────────────────────────

const listAssetCategories = async (userId) => {
  await ensureDefaultAssetCategories(userId);
  return AssetCategory.find({})
    .populate('assetAccount', 'code name accountType')
    .populate('accumulatedDepAccount', 'code name accountType')
    .populate('depExpenseAccount', 'code name accountType')
    .populate('disposalGainLossAccount', 'code name accountType')
    .sort({ isSystem: -1, name: 1 })
    .lean();
};

const createAssetCategory = async (payload, user) => {
  const code = String(payload.code || '').trim().toUpperCase();
  const name = String(payload.name || '').trim();
  const existing = await AssetCategory.findOne({ $or: [{ code }, { name }] }).lean();
  if (existing) {
    const err = new Error(`Asset category "${existing.name}" (${existing.code}) already exists.`);
    err.statusCode = 409;
    throw err;
  }

  const accounts = await resolveAssetAccounts(payload, null, user._id);
  const isDepreciable = payload.isDepreciable !== undefined ? Boolean(payload.isDepreciable) : payload.defaultDepreciationMethod !== 'None';

  const cat = await AssetCategory.create({
    code,
    name,
    description: payload.description || '',
    isDepreciable,
    defaultDepreciationMethod: isDepreciable ? payload.defaultDepreciationMethod || 'SLM' : 'None',
    defaultUsefulLifeYears: isDepreciable ? Number(payload.defaultUsefulLifeYears ?? 5) : 0,
    defaultDepreciationRatePct: isDepreciable ? Number(payload.defaultDepreciationRatePct ?? 15) : 0,
    defaultResidualPct: Number(payload.defaultResidualPct ?? (isDepreciable ? 5 : 100)),
    ...accounts,
    isSystem: false,
    isActive: true,
    createdBy: user._id,
  });

  await logAssetAudit({
    action: 'create',
    voucherType: 'asset_category',
    voucherId: cat._id,
    voucherNumber: cat.code,
    details: `Created asset category "${cat.name}" (${cat.defaultDepreciationMethod})`,
    userId: user._id,
  });

  return cat;
};

const updateAssetCategory = async (id, payload, user) => {
  const cat = await AssetCategory.findById(id);
  if (!cat) {
    const err = new Error('Asset category not found.');
    err.statusCode = 404;
    throw err;
  }

  if (payload.name && payload.name.trim() !== cat.name) {
    const dup = await AssetCategory.findOne({ name: payload.name.trim(), _id: { $ne: id } }).lean();
    if (dup) {
      const err = new Error(`Category name "${payload.name}" is already in use.`);
      err.statusCode = 409;
      throw err;
    }
    cat.name = payload.name.trim();
  }

  if (payload.description !== undefined) cat.description = payload.description;
  if (payload.isDepreciable !== undefined) cat.isDepreciable = Boolean(payload.isDepreciable);
  if (payload.defaultDepreciationMethod !== undefined) cat.defaultDepreciationMethod = payload.defaultDepreciationMethod;
  if (payload.defaultUsefulLifeYears !== undefined) cat.defaultUsefulLifeYears = Number(payload.defaultUsefulLifeYears);
  if (payload.defaultDepreciationRatePct !== undefined) cat.defaultDepreciationRatePct = Number(payload.defaultDepreciationRatePct);
  if (payload.defaultResidualPct !== undefined) cat.defaultResidualPct = Number(payload.defaultResidualPct);
  if (payload.isActive !== undefined) cat.isActive = Boolean(payload.isActive);

  if (payload.assetAccount) cat.assetAccount = payload.assetAccount;
  if (payload.accumulatedDepAccount) cat.accumulatedDepAccount = payload.accumulatedDepAccount;
  if (payload.depExpenseAccount) cat.depExpenseAccount = payload.depExpenseAccount;
  if (payload.disposalGainLossAccount) cat.disposalGainLossAccount = payload.disposalGainLossAccount;

  await cat.save();
  await logAssetAudit({
    action: 'update',
    voucherType: 'asset_category',
    voucherId: cat._id,
    voucherNumber: cat.code,
    details: `Updated asset category "${cat.name}"`,
    userId: user._id,
  });

  return cat;
};

// ── Fixed Asset Register CRUD & Movements ────────────────────────────────────

const createFixedAsset = async (payload, user) => {
  await ensureDefaultAssetCategories(user._id);

  const categoryDoc = await AssetCategory.findById(payload.category).lean();
  if (!categoryDoc) {
    const err = new Error('Selected asset category was not found.');
    err.statusCode = 404;
    throw err;
  }

  const purchaseCost = round2(payload.purchaseCost);
  const isDepreciable =
    payload.isDepreciable !== undefined ? Boolean(payload.isDepreciable) : Boolean(categoryDoc.isDepreciable);
  const depreciationMethod = isDepreciable
    ? payload.depreciationMethod || (categoryDoc.defaultDepreciationMethod === 'None' ? 'SLM' : categoryDoc.defaultDepreciationMethod)
    : 'None';

  if (isDepreciable && depreciationMethod === 'None') {
    const err = new Error('Select Straight Line (SLM) or Written Down Value (WDV) for depreciable assets.');
    err.statusCode = 400;
    throw err;
  }

  const residualValue = round2(
    payload.residualValue !== undefined
      ? payload.residualValue
      : isDepreciable
        ? (purchaseCost * Number(categoryDoc.defaultResidualPct || 5)) / 100
        : purchaseCost
  );

  if (residualValue > purchaseCost) {
    const err = new Error('Residual / salvage value cannot exceed original purchase cost.');
    err.statusCode = 400;
    throw err;
  }

  const usefulLifeYears = Number(payload.usefulLifeYears ?? categoryDoc.defaultUsefulLifeYears ?? 5);
  if (isDepreciable && depreciationMethod === 'SLM' && usefulLifeYears <= 0) {
    const err = new Error('Useful life (years) must be greater than 0 for Straight Line Method (SLM).');
    err.statusCode = 400;
    throw err;
  }

  const depreciationRatePct = Number(payload.depreciationRatePct ?? categoryDoc.defaultDepreciationRatePct ?? 0);
  if (isDepreciable && depreciationMethod === 'WDV' && depreciationRatePct <= 0) {
    const err = new Error('Depreciation rate (%) must be greater than 0 for Written Down Value (WDV) method.');
    err.statusCode = 400;
    throw err;
  }

  const serialNumber = String(payload.serialNumber || '').trim();
  if (serialNumber) {
    const dupSerial = await FixedAsset.findOne({ serialNumber }).lean();
    if (dupSerial) {
      const err = new Error(`Asset with serial number "${serialNumber}" already exists (${dupSerial.assetCode}).`);
      err.statusCode = 409;
      throw err;
    }
  }

  let linkedPurchaseDoc = null;
  const linkedPurchaseId = payload.linkedPurchaseId || null;
  const linkedPurchaseLineId = String(payload.linkedPurchaseLineId || '').trim();
  if (linkedPurchaseId) {
    linkedPurchaseDoc = await Purchase.findById(linkedPurchaseId).lean();
    if (!linkedPurchaseDoc) {
      const err = new Error('Linked Purchase Bill was not found.');
      err.statusCode = 404;
      throw err;
    }
    const existingFromBill = await FixedAsset.findOne({
      linkedPurchaseId,
      linkedPurchaseLineId,
    }).lean();
    if (existingFromBill) {
      const err = new Error(
        `Duplicate prevention: Purchase Bill ${linkedPurchaseDoc.billNumber}${linkedPurchaseLineId ? ' item' : ''} is already registered as asset ${existingFromBill.assetCode}.`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  let supplierName = String(payload.supplierName || '').trim();
  let supplierId = payload.supplier || linkedPurchaseDoc?.supplier || null;
  if (supplierId && !supplierName) {
    const sup = await Supplier.findById(supplierId).select('name').lean();
    if (sup) supplierName = sup.name;
  } else if (linkedPurchaseDoc && !supplierName) {
    supplierName = linkedPurchaseDoc.supplierName || '';
  }

  let assignedEmployeeName = String(payload.assignedEmployeeName || '').trim();
  if (payload.assignedEmployee) {
    const emp = await User.findById(payload.assignedEmployee).select('name').lean();
    if (emp) assignedEmployeeName = emp.name;
  }

  const requestedCode = String(payload.assetCode || '').trim().toUpperCase();
  if (requestedCode) {
    const dupCode = await FixedAsset.findOne({ assetCode: requestedCode }).lean();
    if (dupCode) {
      const err = new Error(`Asset code "${requestedCode}" is already registered.`);
      err.statusCode = 409;
      throw err;
    }
  }

  const created = await runInTransaction(async (session) => {
    const assetCode = requestedCode || (await generateSequentialNumber(FixedAsset, 'assetCode', 'FA-2627-', session));
    const accounts = await resolveAssetAccounts(payload, categoryDoc, user._id, session);
    const purchaseDate = payload.purchaseDate ? new Date(payload.purchaseDate) : new Date();
    const putToUseDate = payload.putToUseDate ? new Date(payload.putToUseDate) : purchaseDate;

    const initialMovement =
      payload.location || payload.department || assignedEmployeeName
        ? [
            {
              movedAt: purchaseDate,
              fromLocation: '',
              toLocation: payload.location || '',
              fromDepartment: '',
              toDepartment: payload.department || '',
              fromEmployee: null,
              fromEmployeeName: '',
              toEmployee: payload.assignedEmployee || null,
              toEmployeeName: assignedEmployeeName,
              reason: 'Initial asset registration & assignment',
              movedBy: user._id,
              movedByName: user.name,
            },
          ]
        : [];

    const [assetDoc] = await FixedAsset.create(
      [
        {
          assetCode,
          name: String(payload.name || '').trim(),
          description: payload.description || '',
          category: categoryDoc._id,
          categoryName: categoryDoc.name,
          purchaseDate,
          putToUseDate,
          purchaseCost,
          residualValue,
          usefulLifeYears,
          isDepreciable,
          depreciationMethod,
          depreciationRatePct,
          proratePolicy: payload.proratePolicy || 'actual_days',
          accumulatedDepreciation: 0,
          currentBookValue: purchaseCost,
          linkedPurchaseId,
          linkedPurchaseNumber: linkedPurchaseDoc?.billNumber || '',
          linkedPurchaseLineId,
          vendorInvoiceNo: payload.vendorInvoiceNo || linkedPurchaseDoc?.vendorInvoiceNo || '',
          purchaseReference: payload.purchaseReference || linkedPurchaseDoc?.billNumber || '',
          supplier: supplierId,
          supplierName,
          location: payload.location || '',
          department: payload.department || '',
          assignedEmployee: payload.assignedEmployee || null,
          assignedEmployeeName,
          serialNumber,
          warrantyExpiry: payload.warrantyExpiry ? new Date(payload.warrantyExpiry) : null,
          warrantyProvider: payload.warrantyProvider || '',
          warrantyNotes: payload.warrantyNotes || '',
          ...accounts,
          acquisitionPaymentMode: payload.postAcquisitionToAccounting ? payload.acquisitionPaymentMode || 'payable' : 'none',
          acquisitionBankAccount: payload.acquisitionBankAccount || null,
          status: payload.status && ['Active', 'Under Maintenance', 'Inactive'].includes(payload.status) ? payload.status : 'Active',
          movementHistory: initialMovement,
          createdBy: user._id,
          updatedBy: user._id,
        },
      ],
      session ? { session } : undefined
    );

    if (payload.postAcquisitionToAccounting) {
      const paymentMode = payload.acquisitionPaymentMode || 'payable';
      if (paymentMode === 'bank' && !payload.acquisitionBankAccount) {
        const err = new Error('Please select a company bank account for Bank acquisition settlement.');
        err.statusCode = 400;
        throw err;
      }
      const journal = await postAcquisitionJournal({
        asset: assetDoc,
        paymentMode,
        bankAccountId: payload.acquisitionBankAccount,
        user,
        session,
      });
      assetDoc.acquisitionJournalEntryId = journal._id;
      await assetDoc.save(session ? { session } : undefined);
    }

    await logAssetAudit({
      action: 'create',
      voucherId: assetDoc._id,
      voucherNumber: assetDoc.assetCode,
      details: `Registered asset "${assetDoc.name}" (${assetDoc.categoryName}, ${assetDoc.depreciationMethod})`,
      amount: purchaseCost,
      userId: user._id,
      session,
    });

    return assetDoc;
  });

  return FixedAsset.findById(created._id)
    .populate('category', 'code name')
    .populate('supplier', 'name gstin')
    .populate('assignedEmployee', 'name email')
    .populate('assetAccount', 'code name')
    .populate('accumulatedDepAccount', 'code name')
    .populate('depExpenseAccount', 'code name')
    .populate('disposalGainLossAccount', 'code name')
    .populate('acquisitionJournalEntryId', 'entryNumber entryDate')
    .lean();
};

const updateFixedAsset = async (id, payload, user) => {
  const asset = await FixedAsset.findById(id);
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }
  if (asset.status === 'Disposed') {
    const err = new Error('Disposed assets cannot be edited. Asset record is locked for audit compliance.');
    err.statusCode = 409;
    throw err;
  }

  const postedDepCount = await AssetDepreciation.countDocuments({ asset: asset._id, status: 'Posted' });
  if (postedDepCount > 0 && payload.purchaseCost !== undefined && round2(payload.purchaseCost) !== round2(asset.purchaseCost)) {
    const err = new Error('Cannot alter purchase cost after depreciation entries have been posted.');
    err.statusCode = 409;
    throw err;
  }

  if (payload.serialNumber !== undefined) {
    const nextSerial = String(payload.serialNumber || '').trim();
    if (nextSerial && nextSerial !== asset.serialNumber) {
      const dup = await FixedAsset.findOne({ serialNumber: nextSerial, _id: { $ne: id } }).lean();
      if (dup) {
        const err = new Error(`Serial number "${nextSerial}" belongs to ${dup.assetCode}.`);
        err.statusCode = 409;
        throw err;
      }
    }
    asset.serialNumber = nextSerial;
  }

  if (payload.name !== undefined) asset.name = String(payload.name).trim();
  if (payload.description !== undefined) asset.description = payload.description;
  if (payload.vendorInvoiceNo !== undefined) asset.vendorInvoiceNo = payload.vendorInvoiceNo;
  if (payload.purchaseReference !== undefined) asset.purchaseReference = payload.purchaseReference;
  if (payload.warrantyExpiry !== undefined) asset.warrantyExpiry = payload.warrantyExpiry ? new Date(payload.warrantyExpiry) : null;
  if (payload.warrantyProvider !== undefined) asset.warrantyProvider = payload.warrantyProvider;
  if (payload.warrantyNotes !== undefined) asset.warrantyNotes = payload.warrantyNotes;
  if (payload.proratePolicy !== undefined) asset.proratePolicy = payload.proratePolicy;

  if (payload.supplier !== undefined) {
    asset.supplier = payload.supplier || null;
    if (payload.supplier) {
      const sup = await Supplier.findById(payload.supplier).select('name').lean();
      asset.supplierName = sup?.name || payload.supplierName || '';
    } else {
      asset.supplierName = payload.supplierName || '';
    }
  } else if (payload.supplierName !== undefined) {
    asset.supplierName = payload.supplierName;
  }

  if (payload.residualValue !== undefined) {
    const rv = round2(payload.residualValue);
    if (rv > asset.purchaseCost) {
      const err = new Error('Residual value cannot exceed purchase cost.');
      err.statusCode = 400;
      throw err;
    }
    asset.residualValue = rv;
  }
  if (payload.usefulLifeYears !== undefined) asset.usefulLifeYears = Number(payload.usefulLifeYears);
  if (payload.depreciationRatePct !== undefined) asset.depreciationRatePct = Number(payload.depreciationRatePct);
  if (payload.depreciationMethod !== undefined && postedDepCount === 0) {
    asset.depreciationMethod = payload.depreciationMethod;
    asset.isDepreciable = payload.depreciationMethod !== 'None';
  }
  if (payload.status && ['Active', 'Under Maintenance', 'Inactive'].includes(payload.status)) {
    asset.status = payload.status;
  }

  // Track movement automatically if location/department/employee changed
  const nextLoc = payload.location !== undefined ? String(payload.location).trim() : asset.location;
  const nextDept = payload.department !== undefined ? String(payload.department).trim() : asset.department;
  const nextEmpId = payload.assignedEmployee !== undefined ? payload.assignedEmployee || null : asset.assignedEmployee;
  let nextEmpName = asset.assignedEmployeeName;
  if (payload.assignedEmployee !== undefined) {
    if (nextEmpId) {
      const emp = await User.findById(nextEmpId).select('name').lean();
      nextEmpName = emp?.name || payload.assignedEmployeeName || '';
    } else {
      nextEmpName = '';
    }
  }

  if (
    nextLoc !== asset.location ||
    nextDept !== asset.department ||
    String(nextEmpId || '') !== String(asset.assignedEmployee || '')
  ) {
    asset.movementHistory.push({
      movedAt: new Date(),
      fromLocation: asset.location,
      toLocation: nextLoc,
      fromDepartment: asset.department,
      toDepartment: nextDept,
      fromEmployee: asset.assignedEmployee,
      fromEmployeeName: asset.assignedEmployeeName,
      toEmployee: nextEmpId,
      toEmployeeName: nextEmpName,
      reason: payload.movementReason || 'Updated asset assignment / location',
      movedBy: user._id,
      movedByName: user.name,
    });
    asset.location = nextLoc;
    asset.department = nextDept;
    asset.assignedEmployee = nextEmpId;
    asset.assignedEmployeeName = nextEmpName;
  }

  asset.updatedBy = user._id;
  await asset.save();

  await logAssetAudit({
    action: 'update',
    voucherId: asset._id,
    voucherNumber: asset.assetCode,
    details: `Updated fixed asset "${asset.name}"`,
    amount: asset.currentBookValue,
    userId: user._id,
  });

  return asset;
};

const transferAssetLocation = async (assetId, payload, user) => {
  const asset = await FixedAsset.findById(assetId);
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }
  if (asset.status === 'Disposed') {
    const err = new Error('Cannot transfer a disposed asset.');
    err.statusCode = 409;
    throw err;
  }

  let toEmployeeName = '';
  const toEmployeeId = payload.toEmployee || null;
  if (toEmployeeId) {
    const emp = await User.findById(toEmployeeId).select('name').lean();
    if (!emp) {
      const err = new Error('Assigned employee not found.');
      err.statusCode = 404;
      throw err;
    }
    toEmployeeName = emp.name;
  }

  const nextLoc = payload.toLocation !== undefined ? String(payload.toLocation).trim() : asset.location;
  const nextDept = payload.toDepartment !== undefined ? String(payload.toDepartment).trim() : asset.department;

  asset.movementHistory.push({
    movedAt: payload.movedAt ? new Date(payload.movedAt) : new Date(),
    fromLocation: asset.location,
    toLocation: nextLoc,
    fromDepartment: asset.department,
    toDepartment: nextDept,
    fromEmployee: asset.assignedEmployee,
    fromEmployeeName: asset.assignedEmployeeName,
    toEmployee: toEmployeeId,
    toEmployeeName,
    reason: payload.reason || 'Internal asset movement / transfer',
    movedBy: user._id,
    movedByName: user.name,
  });

  asset.location = nextLoc;
  asset.department = nextDept;
  asset.assignedEmployee = toEmployeeId;
  asset.assignedEmployeeName = toEmployeeName;
  asset.updatedBy = user._id;
  await asset.save();

  await logAssetAudit({
    action: 'asset_transfer',
    voucherId: asset._id,
    voucherNumber: asset.assetCode,
    details: `Moved asset ${asset.assetCode} to ${nextLoc || 'Unassigned'} (${nextDept || 'General'})`,
    userId: user._id,
  });

  return asset;
};

const recordAssetMaintenance = async (assetId, payload, user) => {
  const asset = await FixedAsset.findById(assetId);
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }
  if (asset.status === 'Disposed') {
    const err = new Error('Cannot record maintenance on a disposed asset.');
    err.statusCode = 409;
    throw err;
  }

  const cost = round2(payload.cost || 0);
  asset.maintenanceHistory.push({
    maintenanceDate: payload.maintenanceDate ? new Date(payload.maintenanceDate) : new Date(),
    description: String(payload.description || '').trim(),
    vendorName: payload.vendorName || '',
    cost,
    nextDueDate: payload.nextDueDate ? new Date(payload.nextDueDate) : null,
    recordedBy: user._id,
    recordedByName: user.name,
  });

  if (payload.setStatus && ['Active', 'Under Maintenance'].includes(payload.setStatus)) {
    asset.status = payload.setStatus;
  }
  asset.updatedBy = user._id;
  await asset.save();

  await logAssetAudit({
    action: 'asset_maintenance',
    voucherId: asset._id,
    voucherNumber: asset.assetCode,
    details: `Maintenance recorded: ${payload.description}`,
    amount: cost,
    userId: user._id,
  });

  return asset;
};

// ── Depreciation Calculation & Posting Engine ────────────────────────────────

const getPeriodBounds = ({ periodType = 'monthly', financialYear, month }) => {
  if (periodType === 'monthly') {
    const targetMonth = String(month || new Date().toISOString().slice(0, 7)).trim();
    const m = targetMonth.match(/^(\d{4})-(\d{2})$/);
    if (!m) {
      const err = new Error('Monthly period must use YYYY-MM format (e.g., 2026-12).');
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

  // Yearly Indian Financial Year: e.g. '2026-27' -> Apr 1 2026 to Mar 31 2027
  const fy = String(financialYear || getFinancialYear(new Date())).trim();
  const fyMatch = fy.match(/^(\d{4})-(\d{2})$/);
  if (!fyMatch) {
    const err = new Error('Financial year must use YYYY-YY format (e.g., 2026-27).');
    err.statusCode = 400;
    throw err;
  }
  const startYr = parseInt(fyMatch[1], 10);
  const periodStart = new Date(Date.UTC(startYr, 3, 1, 0, 0, 0, 0)); // Apr 1
  const periodEnd = new Date(Date.UTC(startYr + 1, 2, 31, 23, 59, 59, 999)); // Mar 31
  return {
    periodType: 'yearly',
    periodKey: `FY${fy}`,
    financialYear: fy,
    periodStart,
    periodEnd,
  };
};

const computeAssetDepreciationForPeriod = (asset, periodInfo) => {
  if (!asset.isDepreciable || asset.depreciationMethod === 'None') {
    return { eligible: false, depreciationAmount: 0, reason: 'Non-depreciable category/asset policy (e.g., Land).' };
  }
  if (['Disposed', 'Inactive'].includes(asset.status)) {
    return { eligible: false, depreciationAmount: 0, reason: `Asset status is "${asset.status}".` };
  }

  const effectiveStart = new Date(asset.putToUseDate || asset.purchaseDate);
  if (effectiveStart > periodInfo.periodEnd) {
    return { eligible: false, depreciationAmount: 0, reason: 'Asset acquired/put-to-use after period end.' };
  }

  const openingBookValue = round2(asset.currentBookValue ?? asset.purchaseCost - (asset.accumulatedDepreciation || 0));
  const residualValue = round2(asset.residualValue || 0);
  const remainingDepreciable = round2(Math.max(0, openingBookValue - residualValue));

  if (remainingDepreciable <= 0) {
    return { eligible: false, depreciationAmount: 0, reason: 'Already depreciated down to residual value.' };
  }

  const periodStartMs = periodInfo.periodStart.getTime();
  const periodEndMs = periodInfo.periodEnd.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const totalDays = Math.max(1, Math.round((periodEndMs - periodStartMs + 1) / dayMs));

  const activeStartMs = Math.max(periodStartMs, Date.UTC(effectiveStart.getUTCFullYear(), effectiveStart.getUTCMonth(), effectiveStart.getUTCDate()));
  const activeEndMs = periodEndMs;
  const activeDays = Math.max(0, Math.round((activeEndMs - activeStartMs + 1) / dayMs));

  if (activeDays <= 0) {
    return { eligible: false, depreciationAmount: 0, reason: 'Zero active days in period.' };
  }

  let periodScale = 1;
  let policyNote = '';
  if (asset.proratePolicy === 'full_year' || (asset.proratePolicy === 'full_month' && periodInfo.periodType === 'monthly')) {
    periodScale = 1;
    policyNote = `${asset.proratePolicy} (100% of period)`;
  } else if (asset.proratePolicy === 'full_month' && periodInfo.periodType === 'yearly') {
    const startD = new Date(activeStartMs);
    const activeMonths =
      (periodInfo.periodEnd.getUTCFullYear() - startD.getUTCFullYear()) * 12 +
      (periodInfo.periodEnd.getUTCMonth() - startD.getUTCMonth()) +
      1;
    periodScale = Math.min(1, Math.max(0, activeMonths) / 12);
    policyNote = `Full-month pro-rata (${activeMonths}/12 months)`;
  } else {
    periodScale = Math.min(1, activeDays / totalDays);
    policyNote = activeDays < totalDays ? `Pro-rata actual days (${activeDays}/${totalDays} days)` : 'Full period';
  }

  let annualDep = 0;
  let effectiveRatePct = Number(asset.depreciationRatePct || 0);

  if (asset.depreciationMethod === 'SLM') {
    const life = Number(asset.usefulLifeYears || 0);
    if (life <= 0) {
      return { eligible: false, depreciationAmount: 0, reason: 'Useful life must be > 0 for SLM.' };
    }
    annualDep = (Number(asset.purchaseCost) - residualValue) / life;
    effectiveRatePct = round2(((annualDep / Number(asset.purchaseCost)) * 100) || 0);
  } else {
    // WDV: Annual Depreciation = Opening Written Down Value * Applicable Depreciation Rate
    if (effectiveRatePct <= 0) {
      return { eligible: false, depreciationAmount: 0, reason: 'Depreciation rate must be > 0% for WDV.' };
    }
    annualDep = openingBookValue * (effectiveRatePct / 100);
  }

  const basePeriodDep = periodInfo.periodType === 'monthly' ? annualDep / 12 : annualDep;
  const rawDep = round2(basePeriodDep * periodScale);
  const depreciationAmount = Math.min(rawDep, remainingDepreciable);

  if (depreciationAmount <= 0) {
    return { eligible: false, depreciationAmount: 0, reason: 'Computed depreciation rounded to zero.' };
  }

  const openingAccumulatedDep = round2(asset.accumulatedDepreciation || 0);
  const closingAccumulatedDep = round2(openingAccumulatedDep + depreciationAmount);
  const closingBookValue = round2(openingBookValue - depreciationAmount);

  return {
    eligible: true,
    method: asset.depreciationMethod,
    ratePct: round2(effectiveRatePct),
    usefulLifeYears: Number(asset.usefulLifeYears || 0),
    residualValue,
    openingBookValue,
    depreciationAmount,
    openingAccumulatedDep,
    closingAccumulatedDep,
    closingBookValue,
    policyNote,
  };
};

const calculateDepreciationRun = async ({ periodType = 'monthly', financialYear, month, assetId = null, saveDrafts = true }, user) => {
  const periodInfo = getPeriodBounds({ periodType, financialYear, month });
  const assetFilter = assetId ? { _id: assetId } : { status: { $nin: ['Disposed', 'Inactive'] } };
  const assets = await FixedAsset.find(assetFilter).sort({ assetCode: 1 }).lean();

  const existingPeriodDocs = await AssetDepreciation.find({
    periodKey: periodInfo.periodKey,
    status: { $in: ['Calculated', 'Posted'] },
  }).lean();
  const existingMap = new Map(existingPeriodDocs.map((d) => [String(d.asset), d]));

  const created = [];
  const skipped = [];

  for (const asset of assets) {
    const existing = existingMap.get(String(asset._id));
    if (existing) {
      skipped.push({
        assetId: asset._id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        reason: `Already ${existing.status.toLowerCase()} for ${periodInfo.periodKey} (${existing.depreciationNumber}).`,
      });
      continue;
    }

    const calc = computeAssetDepreciationForPeriod(asset, periodInfo);
    if (!calc.eligible) {
      skipped.push({
        assetId: asset._id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        reason: calc.reason,
      });
      continue;
    }

    if (saveDrafts) {
      const depreciationNumber = await generateSequentialNumber(AssetDepreciation, 'depreciationNumber', 'DEP-2627-');
      const doc = await AssetDepreciation.create({
        depreciationNumber,
        asset: asset._id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        category: asset.category,
        categoryName: asset.categoryName,
        periodType: periodInfo.periodType,
        periodKey: periodInfo.periodKey,
        financialYear: periodInfo.financialYear,
        periodStart: periodInfo.periodStart,
        periodEnd: periodInfo.periodEnd,
        method: calc.method,
        ratePct: calc.ratePct,
        usefulLifeYears: calc.usefulLifeYears,
        residualValue: calc.residualValue,
        openingBookValue: calc.openingBookValue,
        depreciationAmount: calc.depreciationAmount,
        openingAccumulatedDep: calc.openingAccumulatedDep,
        closingAccumulatedDep: calc.closingAccumulatedDep,
        closingBookValue: calc.closingBookValue,
        policyNote: calc.policyNote,
        status: 'Calculated',
        createdBy: user._id,
      });
      created.push(doc);
    } else {
      created.push({
        asset: asset._id,
        assetCode: asset.assetCode,
        assetName: asset.name,
        categoryName: asset.categoryName,
        ...periodInfo,
        ...calc,
        status: 'Preview',
      });
    }
  }

  return { period: periodInfo, created, skipped };
};

const postDepreciationEntry = async (depId, user) => {
  return runInTransaction(async (session) => {
    const dep = await withSession(AssetDepreciation.findById(depId), session);
    if (!dep) {
      const err = new Error('Depreciation record not found.');
      err.statusCode = 404;
      throw err;
    }
    if (dep.status === 'Posted') {
      const err = new Error(`Depreciation ${dep.depreciationNumber} is already posted to Ledger.`);
      err.statusCode = 409;
      throw err;
    }
    if (dep.status === 'Reversed') {
      const err = new Error(`Cannot post reversed depreciation entry ${dep.depreciationNumber}.`);
      err.statusCode = 409;
      throw err;
    }

    const dupPosted = await withSession(
      AssetDepreciation.findOne({
        _id: { $ne: dep._id },
        asset: dep.asset,
        periodKey: dep.periodKey,
        status: 'Posted',
      }).lean(),
      session
    );
    if (dupPosted) {
      const err = new Error(`Duplicate prevention: depreciation for ${dep.assetCode} in ${dep.periodKey} is already posted (${dupPosted.depreciationNumber}).`);
      err.statusCode = 409;
      throw err;
    }

    const asset = await withSession(FixedAsset.findById(dep.asset), session);
    if (!asset) {
      const err = new Error('Associated fixed asset not found.');
      err.statusCode = 404;
      throw err;
    }
    if (asset.status === 'Disposed') {
      const err = new Error(`Cannot post depreciation after disposal of asset ${asset.assetCode}.`);
      err.statusCode = 409;
      throw err;
    }

    // Recompute against live opening book value in case earlier periods posted after calculation
    const liveOpeningBook = round2(asset.purchaseCost - (asset.accumulatedDepreciation || 0));
    const remainingCap = round2(Math.max(0, liveOpeningBook - (asset.residualValue || 0)));
    if (remainingCap <= 0) {
      const err = new Error(`Asset ${asset.assetCode} has reached its residual value and cannot depreciate further.`);
      err.statusCode = 409;
      throw err;
    }

    const finalDepAmt = Math.min(round2(dep.depreciationAmount), remainingCap);
    const closingAccum = round2((asset.accumulatedDepreciation || 0) + finalDepAmt);
    const closingBook = round2(asset.purchaseCost - closingAccum);

    const accounts = await resolveAssetAccounts({}, null, user._id, session);
    const expAccId = asset.depExpenseAccount || accounts.depExpenseAccount;
    const accumAccId = asset.accumulatedDepAccount || accounts.accumulatedDepAccount;

    const [expAcc, accumAcc] = await Promise.all([
      withSession(ChartAccount.findById(expAccId).lean(), session),
      withSession(ChartAccount.findById(accumAccId).lean(), session),
    ]);

    const entryNumber = await generateVoucherNumber('JV-2627-', session);
    const [journalDoc] = await JournalEntry.create(
      [
        {
          entryNumber,
          voucherType: 'journal',
          entryDate: dep.periodEnd || new Date(),
          reference: dep.depreciationNumber,
          narration: `Depreciation (${dep.method}) for ${asset.assetCode} - ${asset.name} [${dep.periodKey}]`,
          status: 'Posted',
          lines: [
            {
              account: expAcc._id,
              accountCode: expAcc.code,
              accountName: expAcc.name,
              debit: finalDepAmt,
              credit: 0,
              lineNarration: `Depreciation expense ${asset.assetCode} (${dep.periodKey})`,
            },
            {
              account: accumAcc._id,
              accountCode: accumAcc.code,
              accountName: accumAcc.name,
              debit: 0,
              credit: finalDepAmt,
              lineNarration: `Accumulated depreciation ${asset.assetCode} (${dep.periodKey})`,
            },
          ],
          totalDebit: finalDepAmt,
          totalCredit: finalDepAmt,
          amount: finalDepAmt,
          createdBy: user._id,
        },
      ],
      session ? { session } : undefined
    );

    await postToLedger(journalDoc, user._id, 'post', session);

    dep.openingBookValue = liveOpeningBook;
    dep.openingAccumulatedDep = round2(asset.accumulatedDepreciation || 0);
    dep.depreciationAmount = finalDepAmt;
    dep.closingAccumulatedDep = closingAccum;
    dep.closingBookValue = closingBook;
    dep.status = 'Posted';
    dep.journalEntryId = journalDoc._id;
    dep.postedBy = user._id;
    dep.postedByName = user.name;
    dep.postedAt = new Date();
    await dep.save(session ? { session } : undefined);

    asset.accumulatedDepreciation = closingAccum;
    asset.currentBookValue = closingBook;
    asset.lastDepreciatedDate = dep.periodEnd;
    if (closingBook <= round2(asset.residualValue || 0)) {
      asset.status = 'Fully Depreciated';
    }
    asset.updatedBy = user._id;
    await asset.save(session ? { session } : undefined);

    await logAssetAudit({
      action: 'depreciation_post',
      voucherType: 'depreciation',
      voucherId: dep._id,
      voucherNumber: dep.depreciationNumber,
      details: `Posted ${dep.method} depreciation for ${asset.assetCode} (${dep.periodKey}) via ${entryNumber}`,
      amount: finalDepAmt,
      userId: user._id,
      session,
    });

    return AssetDepreciation.findById(dep._id).populate('journalEntryId', 'entryNumber entryDate').lean();
  });
};

const reverseDepreciationEntry = async (depId, user) => {
  return runInTransaction(async (session) => {
    const dep = await withSession(AssetDepreciation.findById(depId), session);
    if (!dep) {
      const err = new Error('Depreciation record not found.');
      err.statusCode = 404;
      throw err;
    }
    if (dep.status !== 'Posted') {
      const err = new Error('Only Posted depreciation entries can be reversed.');
      err.statusCode = 409;
      throw err;
    }

    const asset = await withSession(FixedAsset.findById(dep.asset), session);
    if (!asset) {
      const err = new Error('Associated fixed asset not found.');
      err.statusCode = 404;
      throw err;
    }
    if (asset.status === 'Disposed') {
      const err = new Error('Cannot reverse depreciation on a disposed asset.');
      err.statusCode = 409;
      throw err;
    }

    if (dep.journalEntryId) {
      const orig = await withSession(JournalEntry.findById(dep.journalEntryId), session);
      if (orig && orig.status === 'Posted') {
        const revNumber = await generateVoucherNumber('REV-2627-', session);
        const revLines = orig.lines.map((l) => ({
          account: l.account,
          accountCode: l.accountCode,
          accountName: l.accountName,
          debit: round2(l.credit),
          credit: round2(l.debit),
          lineNarration: `Reversal of ${orig.entryNumber}: ${l.lineNarration || ''}`,
        }));
        const [revJournal] = await JournalEntry.create(
          [
            {
              entryNumber: revNumber,
              voucherType: 'reversal',
              entryDate: new Date(),
              reference: orig.entryNumber,
              narration: `Reversal of Depreciation ${dep.depreciationNumber} (${dep.periodKey})`,
              status: 'Posted',
              lines: revLines,
              totalDebit: orig.totalCredit,
              totalCredit: orig.totalDebit,
              amount: orig.amount,
              reversedEntryId: orig._id,
              createdBy: user._id,
            },
          ],
          session ? { session } : undefined
        );
        await postToLedger(revJournal, user._id, 'reverse', session);
        orig.status = 'Reversed';
        orig.reversalEntryId = revJournal._id;
        orig.reversedAt = new Date();
        orig.reversedBy = user._id;
        await orig.save(session ? { session } : undefined);
        dep.reversalJournalEntryId = revJournal._id;
      }
    }

    asset.accumulatedDepreciation = round2(Math.max(0, (asset.accumulatedDepreciation || 0) - dep.depreciationAmount));
    asset.currentBookValue = round2(asset.purchaseCost - asset.accumulatedDepreciation);
    if (asset.status === 'Fully Depreciated' && asset.currentBookValue > round2(asset.residualValue || 0)) {
      asset.status = 'Active';
    }
    asset.updatedBy = user._id;
    await asset.save(session ? { session } : undefined);

    dep.status = 'Reversed';
    dep.reversedBy = user._id;
    dep.reversedAt = new Date();
    await dep.save(session ? { session } : undefined);

    await logAssetAudit({
      action: 'depreciation_reverse',
      voucherType: 'depreciation',
      voucherId: dep._id,
      voucherNumber: dep.depreciationNumber,
      details: `Reversed depreciation ${dep.depreciationNumber} for ${asset.assetCode}`,
      amount: dep.depreciationAmount,
      userId: user._id,
      session,
    });

    return dep;
  });
};

const generateAssetSchedule = async (assetId, periodType = 'yearly') => {
  const asset = await FixedAsset.findById(assetId).lean();
  if (!asset) {
    const err = new Error('Fixed asset not found.');
    err.statusCode = 404;
    throw err;
  }
  const postedRows = await AssetDepreciation.find({ asset: asset._id, status: { $ne: 'Reversed' } })
    .sort({ periodStart: 1 })
    .lean();
  const postedByKey = new Map(postedRows.map((r) => [r.periodKey, r]));

  if (!asset.isDepreciable || asset.depreciationMethod === 'None') {
    return { asset, postedRows, schedule: [], message: 'This asset is non-depreciable (e.g., Land).' };
  }

  const schedule = [];
  const startDate = new Date(asset.putToUseDate || asset.purchaseDate);
  let simBook = round2(asset.purchaseCost);
  let simAccum = 0;
  const residual = round2(asset.residualValue || 0);

  if (periodType === 'monthly') {
    const monthsTotal = Math.max(12, Math.min(60, Math.ceil((asset.usefulLifeYears || 5) * 12)));
    let curY = startDate.getUTCFullYear();
    let curM = startDate.getUTCMonth();

    for (let i = 0; i < monthsTotal && simBook > residual; i += 1) {
      const mStr = `${curY}-${String(curM + 1).padStart(2, '0')}`;
      const existing = postedByKey.get(mStr);
      if (existing) {
        simAccum = existing.closingAccumulatedDep;
        simBook = existing.closingBookValue;
        schedule.push({
          periodKey: mStr,
          financialYear: existing.financialYear,
          openingBookValue: existing.openingBookValue,
          depreciationAmount: existing.depreciationAmount,
          closingAccumulatedDep: existing.closingAccumulatedDep,
          closingBookValue: existing.closingBookValue,
          status: existing.status,
        });
      } else {
        const bounds = getPeriodBounds({ periodType: 'monthly', month: mStr });
        const simAsset = { ...asset, currentBookValue: simBook, accumulatedDepreciation: simAccum, status: 'Active' };
        const calc = computeAssetDepreciationForPeriod(simAsset, bounds);
        if (calc.eligible && calc.depreciationAmount > 0) {
          simAccum = calc.closingAccumulatedDep;
          simBook = calc.closingBookValue;
          schedule.push({
            periodKey: mStr,
            financialYear: bounds.financialYear,
            openingBookValue: calc.openingBookValue,
            depreciationAmount: calc.depreciationAmount,
            closingAccumulatedDep: calc.closingAccumulatedDep,
            closingBookValue: calc.closingBookValue,
            status: 'Projected',
          });
        }
      }
      curM += 1;
      if (curM > 11) {
        curM = 0;
        curY += 1;
      }
    }
  } else {
    const startFY = getFinancialYear(startDate);
    let fyStartYr = parseInt(startFY.slice(0, 4), 10);
    const maxYears = Math.max(1, Math.min(35, Math.ceil((asset.usefulLifeYears || 10) + 2)));

    for (let i = 0; i < maxYears && simBook > residual; i += 1) {
      const fy = `${fyStartYr}-${String((fyStartYr + 1) % 100).padStart(2, '0')}`;
      const periodKey = `FY${fy}`;
      const existing = postedByKey.get(periodKey);
      if (existing) {
        simAccum = existing.closingAccumulatedDep;
        simBook = existing.closingBookValue;
        schedule.push({
          periodKey,
          financialYear: fy,
          openingBookValue: existing.openingBookValue,
          depreciationAmount: existing.depreciationAmount,
          closingAccumulatedDep: existing.closingAccumulatedDep,
          closingBookValue: existing.closingBookValue,
          status: existing.status,
        });
      } else {
        const bounds = getPeriodBounds({ periodType: 'yearly', financialYear: fy });
        const simAsset = { ...asset, currentBookValue: simBook, accumulatedDepreciation: simAccum, status: 'Active' };
        const calc = computeAssetDepreciationForPeriod(simAsset, bounds);
        if (calc.eligible && calc.depreciationAmount > 0) {
          simAccum = calc.closingAccumulatedDep;
          simBook = calc.closingBookValue;
          schedule.push({
            periodKey,
            financialYear: fy,
            openingBookValue: calc.openingBookValue,
            depreciationAmount: calc.depreciationAmount,
            closingAccumulatedDep: calc.closingAccumulatedDep,
            closingBookValue: calc.closingBookValue,
            status: 'Projected',
          });
        }
      }
      fyStartYr += 1;
    }
  }

  return { asset, postedRows, schedule };
};

// ── Asset Disposal & Balanced Accounting ─────────────────────────────────────

const disposeFixedAsset = async (assetId, payload, user) => {
  return runInTransaction(async (session) => {
    const asset = await withSession(FixedAsset.findById(assetId), session);
    if (!asset) {
      const err = new Error('Fixed asset not found.');
      err.statusCode = 404;
      throw err;
    }
    if (asset.status === 'Disposed' || asset.disposal?.isDisposed) {
      const err = new Error(`Asset ${asset.assetCode} is already disposed.`);
      err.statusCode = 409;
      throw err;
    }

    const disposalDate = payload.disposalDate ? new Date(payload.disposalDate) : new Date();
    if (asset.purchaseDate && disposalDate < new Date(asset.purchaseDate)) {
      const err = new Error('Disposal date cannot be earlier than the asset purchase date.');
      err.statusCode = 400;
      throw err;
    }

    const purchaseCost = round2(asset.purchaseCost);
    const accumDep = round2(asset.accumulatedDepreciation || 0);
    const bookValueAtDisposal = round2(purchaseCost - accumDep);
    const settlementMode = payload.settlementMode || (Number(payload.disposalProceeds || 0) > 0 ? 'bank' : 'write_off');
    const proceeds = settlementMode === 'write_off' ? 0 : round2(payload.disposalProceeds || 0);
    const profitOrLoss = round2(proceeds - bookValueAtDisposal);
    const disposalType = profitOrLoss > 0 ? 'gain' : profitOrLoss < 0 ? 'loss' : 'break_even';

    const accounts = await resolveAssetAccounts({}, null, user._id, session);
    const assetAccId = asset.assetAccount || accounts.assetAccount;
    const accumAccId = asset.accumulatedDepAccount || accounts.accumulatedDepAccount;
    const gainLossAccId = asset.disposalGainLossAccount || accounts.disposalGainLossAccount;

    const [assetAcc, accumAcc, gainLossAcc] = await Promise.all([
      withSession(ChartAccount.findById(assetAccId).lean(), session),
      withSession(ChartAccount.findById(accumAccId).lean(), session),
      withSession(ChartAccount.findById(gainLossAccId).lean(), session),
    ]);

    const lines = [];
    // 1. Remove accumulated depreciation (Debit)
    if (accumDep > 0) {
      lines.push({
        account: accumAcc._id,
        accountCode: accumAcc.code,
        accountName: accumAcc.name,
        debit: accumDep,
        credit: 0,
        lineNarration: `Reverse accumulated depreciation on disposal of ${asset.assetCode}`,
      });
    }

    // 2. Record disposal proceeds (Debit Cash / Bank / Receivable)
    let bankDoc = null;
    let proceedsAcc = null;
    if (proceeds > 0) {
      if (settlementMode === 'bank') {
        if (!payload.bankAccount) {
          const err = new Error('Please select a company bank account for bank disposal proceeds.');
          err.statusCode = 400;
          throw err;
        }
        const resolved = await resolveBankAndLedger(payload.bankAccount, user._id, session);
        bankDoc = await withSession(BankMaster.findById(resolved.bank._id), session);
        proceedsAcc = resolved.ledgerAcc || resolved.ledgerAccount;
      } else if (settlementMode === 'cash') {
        proceedsAcc = await ensureControlAccount('CASH', user._id, session);
      } else {
        proceedsAcc = await ensureControlAccount('RECEIVABLE', user._id, session);
      }
      lines.push({
        account: proceedsAcc._id,
        accountCode: proceedsAcc.code,
        accountName: proceedsAcc.name,
        bankAccount: bankDoc?._id || null,
        debit: proceeds,
        credit: 0,
        lineNarration: `Disposal proceeds received (${settlementMode}) for ${asset.assetCode}`,
      });
    }

    // 3. Remove original asset cost (Credit)
    lines.push({
      account: assetAcc._id,
      accountCode: assetAcc.code,
      accountName: assetAcc.name,
      debit: 0,
      credit: purchaseCost,
      lineNarration: `Derecognize gross asset cost on disposal of ${asset.assetCode}`,
    });

    // 4. Gain (Credit) or Loss (Debit) on Disposal
    if (profitOrLoss > 0) {
      lines.push({
        account: gainLossAcc._id,
        accountCode: gainLossAcc.code,
        accountName: gainLossAcc.name,
        debit: 0,
        credit: profitOrLoss,
        lineNarration: `Gain on disposal of ${asset.assetCode}`,
      });
    } else if (profitOrLoss < 0) {
      lines.push({
        account: gainLossAcc._id,
        accountCode: gainLossAcc.code,
        accountName: gainLossAcc.name,
        debit: round2(Math.abs(profitOrLoss)),
        credit: 0,
        lineNarration: `Loss on disposal of ${asset.assetCode}`,
      });
    }

    const totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const totalCredit = round2(lines.reduce((s, l) => s + l.credit, 0));
    if (Math.abs(totalDebit - totalCredit) > 0.005) {
      const err = new Error(`Disposal journal unbalanced (Dr ${totalDebit} vs Cr ${totalCredit}).`);
      err.statusCode = 500;
      throw err;
    }

    const entryNumber = await generateVoucherNumber('JV-2627-', session);
    const [journalDoc] = await JournalEntry.create(
      [
        {
          entryNumber,
          voucherType: 'journal',
          entryDate: disposalDate,
          reference: payload.disposalReference || asset.assetCode,
          narration: `Asset Disposal (${disposalType.toUpperCase()}): ${asset.assetCode} - ${asset.name}`,
          status: 'Posted',
          lines,
          totalDebit,
          totalCredit,
          amount: totalDebit,
          partyType: payload.buyerName ? 'other' : 'none',
          partyName: payload.buyerName || '',
          paymentMode: settlementMode === 'bank' ? 'Bank Transfer' : settlementMode === 'cash' ? 'Cash' : 'Adjustment',
          bankAccount: bankDoc?._id || null,
          createdBy: user._id,
        },
      ],
      session ? { session } : undefined
    );

    await postToLedger(journalDoc, user._id, 'post', session);

    let bankingTxn = null;
    if (proceeds > 0 && bankDoc) {
      const txnNumber = await generateBankingNumber(BankingTransaction, 'transactionNumber', 'BTX-2627-', session);
      const [createdTxn] = await BankingTransaction.create(
        [
          {
            transactionNumber: txnNumber,
            transactionDate: disposalDate,
            type: 'deposit',
            account: bankDoc._id,
            accountName: `${bankDoc.bankName} - ${bankDoc.accountName}`,
            amount: proceeds,
            partyType: payload.buyerName ? 'other' : 'none',
            partyName: payload.buyerName || '',
            counterAccount: assetAcc._id,
            paymentMode: 'Bank Transfer (NEFT/RTGS)',
            referenceNumber: payload.disposalReference || entryNumber,
            category: 'Asset Disposal Proceeds',
            description: `Disposal proceeds for Fixed Asset ${asset.assetCode} - ${asset.name}`,
            status: 'Posted',
            linkedJournalEntryId: journalDoc._id,
            linkedJournalEntryNumber: entryNumber,
            linkedFixedAssetId: asset._id,
            createdBy: user._id,
          },
        ],
        session ? { session } : undefined
      );
      bankingTxn = createdTxn;
      bankDoc.currentBalance = round2((bankDoc.currentBalance ?? bankDoc.openingBalance ?? 0) + proceeds);
      await bankDoc.save(session ? { session } : undefined);
    }

    asset.status = 'Disposed';
    asset.currentBookValue = 0;
    asset.updatedBy = user._id;
    asset.disposal = {
      isDisposed: true,
      disposalDate,
      disposalReason: payload.disposalReason || 'Sold / Retired',
      disposalProceeds: proceeds,
      buyerName: payload.buyerName || '',
      buyerContact: payload.buyerContact || '',
      disposalReference: payload.disposalReference || entryNumber,
      disposalNotes: payload.disposalNotes || '',
      settlementMode,
      bankAccount: bankDoc?._id || null,
      bankAccountName: bankDoc ? `${bankDoc.bankName} (${bankDoc.accountNumber})` : '',
      bookValueAtDisposal,
      profitOrLoss,
      disposalType,
      journalEntryId: journalDoc._id,
      bankingTransactionId: bankingTxn?._id || null,
      disposedBy: user._id,
      disposedByName: user.name,
      disposedAt: new Date(),
    };

    await asset.save(session ? { session } : undefined);

    await logAssetAudit({
      action: 'asset_dispose',
      voucherType: 'asset_disposal',
      voucherId: asset._id,
      voucherNumber: asset.assetCode,
      details: `Disposed ${asset.assetCode}: Proceeds ₹${proceeds}, Book ₹${bookValueAtDisposal}, ${disposalType} ₹${Math.abs(profitOrLoss)} (${entryNumber})`,
      amount: proceeds,
      userId: user._id,
      session,
    });

    return FixedAsset.findById(asset._id)
      .populate('disposal.journalEntryId', 'entryNumber entryDate')
      .populate('disposal.bankAccount', 'bankName accountNumber')
      .lean();
  });
};

// ── KPIs & Reports ───────────────────────────────────────────────────────────

const getAssetKpis = async () => {
  const assets = await FixedAsset.find({}).select('purchaseCost accumulatedDepreciation currentBookValue status').lean();
  let totalAssetCost = 0;
  let accumulatedDepreciation = 0;
  let currentNetBookValue = 0;
  let activeAssets = 0;
  let underMaintenanceAssets = 0;
  let fullyDepreciatedAssets = 0;
  let disposedAssets = 0;

  for (const a of assets) {
    if (a.status === 'Disposed') {
      disposedAssets += 1;
      continue;
    }
    totalAssetCost = round2(totalAssetCost + Number(a.purchaseCost || 0));
    accumulatedDepreciation = round2(accumulatedDepreciation + Number(a.accumulatedDepreciation || 0));
    currentNetBookValue = round2(currentNetBookValue + Number(a.currentBookValue || 0));
    if (a.status === 'Active') activeAssets += 1;
    else if (a.status === 'Under Maintenance') underMaintenanceAssets += 1;
    else if (a.status === 'Fully Depreciated') fullyDepreciatedAssets += 1;
  }

  return {
    totalAssetsCount: assets.length,
    totalAssetCost,
    accumulatedDepreciation,
    currentNetBookValue,
    activeAssets,
    underMaintenanceAssets,
    fullyDepreciatedAssets,
    disposedAssets,
  };
};

const getAssetReports = async () => {
  const [assets, depEntries] = await Promise.all([
    FixedAsset.find({}).sort({ assetCode: 1 }).lean(),
    AssetDepreciation.find({ status: 'Posted' }).lean(),
  ]);

  const byCategoryMap = new Map();
  const byDepartmentMap = new Map();

  for (const a of assets) {
    const catKey = a.categoryName || 'Uncategorized';
    const catEntry = byCategoryMap.get(catKey) || {
      categoryName: catKey,
      assetCount: 0,
      disposedCount: 0,
      grossCost: 0,
      accumulatedDepreciation: 0,
      netBookValue: 0,
      postedDepreciationTotal: 0,
    };
    catEntry.assetCount += 1;
    if (a.status === 'Disposed') {
      catEntry.disposedCount += 1;
    } else {
      catEntry.grossCost = round2(catEntry.grossCost + Number(a.purchaseCost || 0));
      catEntry.accumulatedDepreciation = round2(catEntry.accumulatedDepreciation + Number(a.accumulatedDepreciation || 0));
      catEntry.netBookValue = round2(catEntry.netBookValue + Number(a.currentBookValue || 0));
    }
    byCategoryMap.set(catKey, catEntry);

    const deptKey = a.department || 'Unassigned';
    const deptEntry = byDepartmentMap.get(deptKey) || {
      department: deptKey,
      assetCount: 0,
      grossCost: 0,
      netBookValue: 0,
    };
    if (a.status !== 'Disposed') {
      deptEntry.assetCount += 1;
      deptEntry.grossCost = round2(deptEntry.grossCost + Number(a.purchaseCost || 0));
      deptEntry.netBookValue = round2(deptEntry.netBookValue + Number(a.currentBookValue || 0));
    }
    byDepartmentMap.set(deptKey, deptEntry);
  }

  for (const d of depEntries) {
    const catKey = d.categoryName || 'Uncategorized';
    const catEntry = byCategoryMap.get(catKey);
    if (catEntry) {
      catEntry.postedDepreciationTotal = round2(catEntry.postedDepreciationTotal + Number(d.depreciationAmount || 0));
    }
  }

  return {
    kpis: await getAssetKpis(),
    byCategory: Array.from(byCategoryMap.values()),
    byDepartment: Array.from(byDepartmentMap.values()),
    disposals: assets
      .filter((a) => a.status === 'Disposed' && a.disposal?.isDisposed)
      .map((a) => ({
        assetId: a._id,
        assetCode: a.assetCode,
        assetName: a.name,
        categoryName: a.categoryName,
        purchaseCost: a.purchaseCost,
        accumulatedDepreciation: a.accumulatedDepreciation,
        ...a.disposal,
      })),
  };
};

module.exports = {
  ensureDefaultAssetCategories,
  ensureAssetControlAccount,
  listAssetCategories,
  createAssetCategory,
  updateAssetCategory,
  createFixedAsset,
  updateFixedAsset,
  transferAssetLocation,
  recordAssetMaintenance,
  saveAssetAttachment,
  resolveAssetAttachmentFile,
  getPeriodBounds,
  computeAssetDepreciationForPeriod,
  calculateDepreciationRun,
  postDepreciationEntry,
  reverseDepreciationEntry,
  generateAssetSchedule,
  disposeFixedAsset,
  getAssetKpis,
  getAssetReports,
};
