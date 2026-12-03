const Company = require('../models/Company');
const ChartAccount = require('../models/ChartAccount');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const TaxMaster = require('../models/TaxMaster');
const BankMaster = require('../models/BankMaster');
const { successResponse, errorResponse } = require('../utils/response');

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

const normalizeOptionalRefs = (obj, refFields) => {
  const cleaned = { ...obj };
  for (const field of refFields) {
    if (cleaned[field] === '') cleaned[field] = null;
  }
  return cleaned;
};

const toPlain = (doc) => (doc && typeof doc.toObject === 'function' ? doc.toObject() : doc);

const normalizeCompanyDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  return {
    ...d,
    companyCode: d.companyCode || `COMP-${String(d._id).slice(-4).toUpperCase()}`,
    name: d.name || d.businessName || 'Unnamed Company',
    legalName: d.legalName || d.tradeName || '',
    financialYearStart:
      d.financialYearStart || (d.financialYear?.currentFY ? `FY ${d.financialYear.currentFY}` : 'April'),
    currency: d.currency || 'INR',
    isActive: d.isActive !== false,
  };
};

const normalizeAccountDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  const acctType = d.accountType || d.type || 'Asset';
  const rawBalType = (d.balanceType || d.normalBalance || '').toLowerCase();
  const balanceType =
    rawBalType === 'credit' || rawBalType === 'debit'
      ? rawBalType
      : ['Asset', 'Expense'].includes(acctType)
      ? 'debit'
      : 'credit';
  return {
    ...d,
    accountType: acctType,
    balanceType,
    isActive: d.isActive !== false,
  };
};

const normalizeSupplierDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  return {
    ...d,
    supplierCode: d.supplierCode || `SUP-${String(d._id).slice(-4).toUpperCase()}`,
    billingAddress: d.billingAddress || d.address || {},
    paymentTermsDays: d.paymentTermsDays ?? (parseInt(String(d.paymentTerms || '').replace(/\D+/g, ''), 10) || 30),
    isActive: d.isActive !== false,
  };
};

const normalizeProductDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  const itemType = d.itemType || (d.type === 'service' ? 'service' : 'goods');
  return {
    ...d,
    itemType,
    hsnSacCode: d.hsnSacCode || d.hsnSac || '',
    purchasePrice: d.purchasePrice ?? d.buyingPrice ?? 0,
    sellingPrice: d.sellingPrice ?? 0,
    isActive: d.isActive !== false,
  };
};

const normalizeBankDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  return {
    ...d,
    accountKind: d.accountKind || d.accountType || 'bank',
    notes: d.notes || d.description || '',
    isActive: d.isActive !== false,
  };
};

const computeTaxComponents = (taxType, rateNum) => {
  const rate = Math.max(0, Math.min(100, Number(rateNum) || 0));
  if (taxType === 'GST') {
    const half = Math.round((rate / 2) * 100) / 100;
    return { rate, cgstRate: half, sgstRate: half, igstRate: rate };
  }
  if (taxType === 'IGST') {
    return { rate, cgstRate: 0, sgstRate: 0, igstRate: rate };
  }
  return { rate, cgstRate: 0, sgstRate: 0, igstRate: 0 };
};

const listResource = async ({
  Model,
  req,
  searchFields,
  extraFilter = {},
  sort = { createdAt: -1 },
  populate = [],
  normalizer = (d) => d,
  summaryBuilder,
}) => {
  const { page, limit, skip } = parsePagination(req.query);
  const search = (req.query.search || '').trim();
  const status = req.query.status;

  const filter = { ...extraFilter };
  if (status === 'active') filter.isActive = { $ne: false };
  if (status === 'inactive') filter.isActive = false;

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = searchFields.map((f) => ({ [f]: regex }));
  }

  let query = Model.find(filter).sort(sort).skip(skip).limit(limit);
  if (populate.length > 0) {
    query = query.populate(populate);
  }

  const [items, total, summary] = await Promise.all([
    query,
    Model.countDocuments(filter),
    summaryBuilder ? summaryBuilder() : Promise.resolve({}),
  ]);

  return {
    items: (items || []).map(normalizer),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
    summary,
  };
};

// ── Lookups for Relational Dropdowns ──────────────────────────────────────────

const getMastersLookups = async (req, res, next) => {
  try {
    const [companiesRaw, accountsRaw, taxes, suppliersRaw] = await Promise.all([
      Company.find({ isActive: { $ne: false } }).sort({ isDefault: -1, name: 1 }).lean(),
      ChartAccount.find({ isActive: { $ne: false } }).sort({ code: 1 }).lean(),
      TaxMaster.find({ isActive: { $ne: false } }).select('code name taxType rate scope isDefault').sort({ rate: 1, name: 1 }).lean(),
      Supplier.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean(),
    ]);

    return successResponse(res, 200, 'Masters lookups retrieved successfully.', {
      companies: (companiesRaw || []).map(normalizeCompanyDoc).map((c) => ({
        _id: c._id,
        name: c.name,
        companyCode: c.companyCode,
        isDefault: c.isDefault,
        gstin: c.gstin,
      })),
      accounts: (accountsRaw || []).map(normalizeAccountDoc).map((a) => ({
        _id: a._id,
        code: a.code,
        name: a.name,
        accountType: a.accountType,
        subType: a.subType,
        company: a.company,
      })),
      taxes,
      suppliers: (suppliersRaw || []).map(normalizeSupplierDoc).map((s) => ({
        _id: s._id,
        supplierCode: s.supplierCode,
        name: s.name,
        phone: s.phone,
        gstin: s.gstin,
      })),
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Company Management ─────────────────────────────────────────────────────

const getCompanies = async (req, res, next) => {
  try {
    const result = await listResource({
      Model: Company,
      req,
      searchFields: ['name', 'businessName', 'tradeName', 'companyCode', 'legalName', 'gstin', 'pan', 'email', 'address.city', 'address.state'],
      sort: { isDefault: -1, createdAt: -1 },
      populate: [{ path: 'createdBy', select: 'name email' }],
      normalizer: normalizeCompanyDoc,
      summaryBuilder: async () => {
        const [total, active, gstCount] = await Promise.all([
          Company.countDocuments({}),
          Company.countDocuments({ isActive: { $ne: false } }),
          Company.countDocuments({ gstin: { $nin: ['', null] } }),
        ]);
        return { total, active, gstRegistered: gstCount };
      },
    });
    return successResponse(res, 200, 'Companies retrieved successfully.', {
      records: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (error) {
    next(error);
  }
};

const getCompanyById = async (req, res, next) => {
  try {
    const record = await Company.findById(req.params.id).populate('createdBy', 'name email');
    if (!record) return errorResponse(res, 404, 'Company not found.');
    return successResponse(res, 200, 'Company retrieved successfully.', { record: normalizeCompanyDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createCompany = async (req, res, next) => {
  try {
    const payload = {
      companyCode: req.body.companyCode,
      name: req.body.name,
      legalName: req.body.legalName || '',
      gstin: req.body.gstin || '',
      pan: req.body.pan || '',
      email: req.body.email || '',
      phone: req.body.phone,
      website: req.body.website || '',
      address: req.body.address || {},
      financialYearStart: req.body.financialYearStart || 'April',
      currency: req.body.currency || 'INR',
      isDefault: Boolean(req.body.isDefault),
      isActive: req.body.isActive !== undefined ? req.body.isActive : true,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    };

    if (payload.isDefault) {
      await Company.updateMany({}, { isDefault: false });
    }

    const record = await Company.create(payload);
    return successResponse(res, 201, 'Company created successfully.', { record: normalizeCompanyDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateCompany = async (req, res, next) => {
  try {
    const allowed = [
      'companyCode', 'name', 'legalName', 'gstin', 'pan', 'email', 'phone',
      'website', 'address', 'financialYearStart', 'currency', 'isDefault', 'isActive', 'notes',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.name) updates.businessName = updates.name;

    if (updates.isDefault) {
      await Company.updateMany({ _id: { $ne: req.params.id } }, { isDefault: false });
    }

    const record = await Company.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!record) return errorResponse(res, 404, 'Company not found.');
    return successResponse(res, 200, 'Company updated successfully.', { record: normalizeCompanyDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteCompany = async (req, res, next) => {
  try {
    const id = req.params.id;
    const [accRefs, custRefs, supRefs, prodRefs, taxRefs, bankRefs] = await Promise.all([
      ChartAccount.countDocuments({ company: id }),
      Customer.countDocuments({ company: id }),
      Supplier.countDocuments({ company: id }),
      Product.countDocuments({ company: id }),
      TaxMaster.countDocuments({ company: id }),
      BankMaster.countDocuments({ company: id }),
    ]);
    const totalRefs = accRefs + custRefs + supRefs + prodRefs + taxRefs + bankRefs;
    if (totalRefs > 0) {
      return errorResponse(
        res,
        409,
        `Cannot delete company because it is linked to ${totalRefs} master record(s). Deactivate it instead.`
      );
    }

    const deleted = await Company.findByIdAndDelete(id);
    if (!deleted) return errorResponse(res, 404, 'Company not found.');
    return successResponse(res, 200, 'Company deleted successfully.');
  } catch (error) {
    next(error);
  }
};

// ── 2. Chart of Accounts ──────────────────────────────────────────────────────

const getAccounts = async (req, res, next) => {
  try {
    const extraFilter = {};
    if (req.query.accountType && req.query.accountType !== 'all') {
      extraFilter.$or = [
        { accountType: req.query.accountType },
        { type: req.query.accountType },
      ];
    }
    if (req.query.company && req.query.company !== 'all') {
      extraFilter.company = req.query.company;
    }

    const search = (req.query.search || '').trim();
    const filter = { ...extraFilter };
    if (req.query.status === 'active') filter.isActive = { $ne: false };
    if (req.query.status === 'inactive') filter.isActive = false;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const searchCond = ['code', 'name', 'subType', 'description'].map((f) => ({ [f]: regex }));
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [items, total, allForSummary] = await Promise.all([
      ChartAccount.find(filter)
        .sort({ code: 1 })
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'company', select: 'name businessName companyCode' },
          { path: 'parentAccount', select: 'code name' },
          { path: 'createdBy', select: 'name email' },
        ]),
      ChartAccount.countDocuments(filter),
      ChartAccount.find({}).select('accountType type isActive').lean(),
    ]);

    const byType = {};
    let activeCount = 0;
    for (const a of allForSummary) {
      if (a.isActive !== false) activeCount += 1;
      const t = a.accountType || a.type || 'Other';
      byType[t] = (byType[t] || 0) + 1;
    }

    return successResponse(res, 200, 'Chart of accounts retrieved successfully.', {
      records: (items || []).map(normalizeAccountDoc),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: { total: allForSummary.length, active: activeCount, byType },
    });
  } catch (error) {
    next(error);
  }
};

const getAccountById = async (req, res, next) => {
  try {
    const record = await ChartAccount.findById(req.params.id).populate([
      { path: 'company', select: 'name businessName companyCode' },
      { path: 'parentAccount', select: 'code name' },
      { path: 'createdBy', select: 'name email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Account not found.');
    return successResponse(res, 200, 'Account retrieved successfully.', { record: normalizeAccountDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createAccount = async (req, res, next) => {
  try {
    const body = normalizeOptionalRefs(req.body, ['company', 'parentAccount']);
    const acctType = body.accountType;
    const balanceType = body.balanceType || (['Asset', 'Expense'].includes(acctType) ? 'debit' : 'credit');
    const record = await ChartAccount.create({
      code: body.code,
      name: body.name,
      accountType: acctType,
      type: acctType,
      subType: body.subType || 'General',
      company: body.company || null,
      parentAccount: body.parentAccount || null,
      openingBalance: Number(body.openingBalance) || 0,
      balanceType,
      normalBalance: balanceType === 'debit' ? 'Debit' : 'Credit',
      isActive: body.isActive !== undefined ? body.isActive : true,
      description: body.description || '',
      createdBy: req.user._id,
    });
    return successResponse(res, 201, 'Account created successfully.', { record: normalizeAccountDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateAccount = async (req, res, next) => {
  try {
    const allowed = [
      'code', 'name', 'accountType', 'subType', 'company', 'parentAccount',
      'openingBalance', 'balanceType', 'isActive', 'description',
    ];
    const body = normalizeOptionalRefs(req.body, ['company', 'parentAccount']);
    const updates = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (updates.accountType) updates.type = updates.accountType;
    if (updates.balanceType) updates.normalBalance = updates.balanceType === 'debit' ? 'Debit' : 'Credit';

    if (updates.parentAccount && updates.parentAccount === req.params.id) {
      return errorResponse(res, 400, 'An account cannot be its own parent.');
    }

    const record = await ChartAccount.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!record) return errorResponse(res, 404, 'Account not found.');
    return successResponse(res, 200, 'Account updated successfully.', { record: normalizeAccountDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteAccount = async (req, res, next) => {
  try {
    const id = req.params.id;
    const [childRefs, custRefs, supRefs, prodRefs, taxRefs, bankRefs] = await Promise.all([
      ChartAccount.countDocuments({ parentAccount: id }),
      Customer.countDocuments({ ledgerAccount: id }),
      Supplier.countDocuments({ ledgerAccount: id }),
      Product.countDocuments({ $or: [{ incomeAccount: id }, { expenseAccount: id }] }),
      TaxMaster.countDocuments({ $or: [{ outputAccount: id }, { inputAccount: id }] }),
      BankMaster.countDocuments({ ledgerAccount: id }),
    ]);
    const totalRefs = childRefs + custRefs + supRefs + prodRefs + taxRefs + bankRefs;
    if (totalRefs > 0) {
      return errorResponse(
        res,
        409,
        `Cannot delete account because it is linked to ${totalRefs} master record(s).`
      );
    }

    const deleted = await ChartAccount.findByIdAndDelete(id);
    if (!deleted) return errorResponse(res, 404, 'Account not found.');
    return successResponse(res, 200, 'Account deleted successfully.');
  } catch (error) {
    next(error);
  }
};

const seedDefaultAccounts = async (req, res, next) => {
  try {
    const defaultCompany = await Company.findOne({ isDefault: true }).select('_id').lean();
    const companyId = defaultCompany?._id || null;

    const template = [
      { code: '1001', name: 'Cash in Hand', accountType: 'Asset', type: 'Asset', subType: 'Cash', balanceType: 'debit', normalBalance: 'Debit' },
      { code: '1010', name: 'Bank Accounts', accountType: 'Asset', type: 'Asset', subType: 'Bank', balanceType: 'debit', normalBalance: 'Debit' },
      { code: '1100', name: 'Accounts Receivable', accountType: 'Asset', type: 'Asset', subType: 'Accounts Receivable', balanceType: 'debit', normalBalance: 'Debit' },
      { code: '1200', name: 'Input GST Credit', accountType: 'Asset', type: 'Asset', subType: 'Tax Asset', balanceType: 'debit', normalBalance: 'Debit' },
      { code: '2001', name: 'Accounts Payable', accountType: 'Liability', type: 'Liability', subType: 'Accounts Payable', balanceType: 'credit', normalBalance: 'Credit' },
      { code: '2100', name: 'Output GST Payable', accountType: 'Liability', type: 'Liability', subType: 'Tax Liability', balanceType: 'credit', normalBalance: 'Credit' },
      { code: '3001', name: 'Owner Capital', accountType: 'Equity', type: 'Equity', subType: 'Capital', balanceType: 'credit', normalBalance: 'Credit' },
      { code: '4001', name: 'Sales Revenue', accountType: 'Income', type: 'Income', subType: 'Direct Income', balanceType: 'credit', normalBalance: 'Credit' },
      { code: '5001', name: 'Cost of Goods Sold', accountType: 'Expense', type: 'Expense', subType: 'Direct Expense', balanceType: 'debit', normalBalance: 'Debit' },
      { code: '5100', name: 'Operating Expenses', accountType: 'Expense', type: 'Expense', subType: 'Indirect Expense', balanceType: 'debit', normalBalance: 'Debit' },
    ];

    const existingCodes = new Set(
      (await ChartAccount.find({ code: { $in: template.map((t) => t.code) } }).select('code').lean()).map((a) => a.code)
    );

    const toCreate = template
      .filter((t) => !existingCodes.has(t.code))
      .map((t) => ({
        ...t,
        company: companyId,
        isSystem: true,
        isActive: true,
        createdBy: req.user._id,
      }));

    if (toCreate.length > 0) {
      await ChartAccount.insertMany(toCreate);
    }

    return successResponse(
      res,
      200,
      toCreate.length > 0
        ? `Added ${toCreate.length} standard chart of account(s).`
        : 'All standard accounts already exist.',
      { createdCount: toCreate.length }
    );
  } catch (error) {
    next(error);
  }
};

// ── 3. Supplier Management ────────────────────────────────────────────────────

const getSuppliers = async (req, res, next) => {
  try {
    const result = await listResource({
      Model: Supplier,
      req,
      searchFields: ['supplierCode', 'name', 'contactPerson', 'phone', 'email', 'gstin', 'billingAddress.city', 'address.city'],
      populate: [
        { path: 'company', select: 'name businessName companyCode' },
        { path: 'ledgerAccount', select: 'code name' },
        { path: 'defaultTax', select: 'code name rate' },
        { path: 'createdBy', select: 'name email' },
      ],
      normalizer: normalizeSupplierDoc,
      summaryBuilder: async () => {
        const [total, active, payAgg] = await Promise.all([
          Supplier.countDocuments({}),
          Supplier.countDocuments({ isActive: { $ne: false } }),
          Supplier.aggregate([
            { $match: { balanceType: 'payable' } },
            { $group: { _id: null, total: { $sum: '$openingBalance' } } },
          ]),
        ]);
        return { total, active, totalPayable: payAgg[0]?.total || 0 };
      },
    });
    return successResponse(res, 200, 'Suppliers retrieved successfully.', {
      records: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (error) {
    next(error);
  }
};

const getSupplierById = async (req, res, next) => {
  try {
    const record = await Supplier.findById(req.params.id).populate([
      { path: 'company', select: 'name businessName companyCode' },
      { path: 'ledgerAccount', select: 'code name' },
      { path: 'defaultTax', select: 'code name rate' },
      { path: 'createdBy', select: 'name email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Supplier not found.');
    return successResponse(res, 200, 'Supplier retrieved successfully.', { record: normalizeSupplierDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createSupplier = async (req, res, next) => {
  try {
    const body = normalizeOptionalRefs(req.body, ['company', 'ledgerAccount', 'defaultTax']);
    const record = await Supplier.create({
      supplierCode: body.supplierCode,
      name: body.name,
      contactPerson: body.contactPerson || '',
      phone: body.phone,
      email: body.email || '',
      gstin: body.gstin || '',
      pan: body.pan || '',
      billingAddress: body.billingAddress || {},
      paymentTermsDays: body.paymentTermsDays !== undefined ? Number(body.paymentTermsDays) : 30,
      creditLimit: Number(body.creditLimit) || 0,
      openingBalance: Number(body.openingBalance) || 0,
      balanceType: body.balanceType || 'payable',
      company: body.company || null,
      ledgerAccount: body.ledgerAccount || null,
      defaultTax: body.defaultTax || null,
      isActive: body.isActive !== undefined ? body.isActive : true,
      notes: body.notes || '',
      createdBy: req.user._id,
    });
    return successResponse(res, 201, 'Supplier created successfully.', { record: normalizeSupplierDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateSupplier = async (req, res, next) => {
  try {
    const allowed = [
      'supplierCode', 'name', 'contactPerson', 'phone', 'email', 'gstin', 'pan',
      'billingAddress', 'paymentTermsDays', 'creditLimit', 'openingBalance', 'balanceType',
      'company', 'ledgerAccount', 'defaultTax', 'isActive', 'notes',
    ];
    const body = normalizeOptionalRefs(req.body, ['company', 'ledgerAccount', 'defaultTax']);
    const updates = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    const record = await Supplier.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!record) return errorResponse(res, 404, 'Supplier not found.');
    return successResponse(res, 200, 'Supplier updated successfully.', { record: normalizeSupplierDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteSupplier = async (req, res, next) => {
  try {
    const linkedProducts = await Product.countDocuments({ preferredSupplier: req.params.id });
    if (linkedProducts > 0) {
      return errorResponse(
        res,
        409,
        `Cannot delete supplier because it is linked to ${linkedProducts} product(s).`
      );
    }
    const deleted = await Supplier.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 404, 'Supplier not found.');
    return successResponse(res, 200, 'Supplier deleted successfully.');
  } catch (error) {
    next(error);
  }
};

// ── 4. Product Management ─────────────────────────────────────────────────────

const getProducts = async (req, res, next) => {
  try {
    const extraFilter = {};
    if (req.query.itemType && req.query.itemType !== 'all') {
      extraFilter.$or =
        req.query.itemType === 'goods'
          ? [{ itemType: 'goods' }, { type: 'product' }]
          : [{ itemType: 'service' }, { type: 'service' }];
    }

    const search = (req.query.search || '').trim();
    const filter = { ...extraFilter };
    if (req.query.status === 'active') filter.isActive = { $ne: false };
    if (req.query.status === 'inactive') filter.isActive = false;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const searchCond = ['sku', 'name', 'category', 'hsnSacCode', 'hsnSac', 'description'].map((f) => ({ [f]: regex }));
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [items, total, allProds] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'company', select: 'name businessName companyCode' },
          { path: 'preferredSupplier', select: 'name supplierCode' },
          { path: 'tax', select: 'code name rate' },
          { path: 'incomeAccount', select: 'code name' },
          { path: 'expenseAccount', select: 'code name' },
          { path: 'createdBy', select: 'name email' },
        ]),
      Product.countDocuments(filter),
      Product.find({}).select('itemType type currentStock reorderLevel purchasePrice buyingPrice isActive').lean(),
    ]);

    let active = 0;
    let lowStock = 0;
    let inventoryValue = 0;
    for (const p of allProds) {
      if (p.isActive !== false) active += 1;
      const isGoods = (p.itemType || (p.type === 'service' ? 'service' : 'goods')) === 'goods';
      if (isGoods) {
        const stock = Number(p.currentStock || 0);
        const price = Number(p.purchasePrice ?? p.buyingPrice ?? 0);
        inventoryValue += stock * price;
        if (stock <= Number(p.reorderLevel || 0)) lowStock += 1;
      }
    }

    return successResponse(res, 200, 'Products retrieved successfully.', {
      records: (items || []).map(normalizeProductDoc),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: {
        total: allProds.length,
        active,
        lowStock,
        inventoryValue: Math.round(inventoryValue * 100) / 100,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getProductById = async (req, res, next) => {
  try {
    const record = await Product.findById(req.params.id).populate([
      { path: 'company', select: 'name businessName companyCode' },
      { path: 'preferredSupplier', select: 'name supplierCode' },
      { path: 'tax', select: 'code name rate' },
      { path: 'incomeAccount', select: 'code name' },
      { path: 'expenseAccount', select: 'code name' },
      { path: 'createdBy', select: 'name email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Product not found.');
    return successResponse(res, 200, 'Product retrieved successfully.', { record: normalizeProductDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createProduct = async (req, res, next) => {
  try {
    const body = normalizeOptionalRefs(req.body, [
      'company', 'preferredSupplier', 'tax', 'incomeAccount', 'expenseAccount',
    ]);
    let resolvedGst = body.gstRate !== undefined ? Number(body.gstRate) : 18;
    if (body.tax && body.gstRate === undefined) {
      const taxDoc = await TaxMaster.findById(body.tax).select('rate').lean();
      if (taxDoc) resolvedGst = taxDoc.rate;
    }

    const openingStock = Number(body.openingStock) || 0;
    const currentStock =
      body.currentStock !== undefined ? Number(body.currentStock) : openingStock;
    const purchasePrice = Number(body.purchasePrice) || 0;

    const record = await Product.create({
      sku: body.sku,
      name: body.name,
      itemType: body.itemType || 'goods',
      category: body.category || 'General',
      hsnSacCode: body.hsnSacCode || '',
      unit: body.unit || 'pcs',
      purchasePrice,
      buyingPrice: purchasePrice,
      sellingPrice: Number(body.sellingPrice) || 0,
      mrp: Number(body.mrp) || 0,
      openingStock,
      currentStock,
      reorderLevel: body.reorderLevel !== undefined ? Number(body.reorderLevel) : 10,
      gstRate: resolvedGst,
      company: body.company || null,
      preferredSupplier: body.preferredSupplier || null,
      tax: body.tax || null,
      incomeAccount: body.incomeAccount || null,
      expenseAccount: body.expenseAccount || null,
      isActive: body.isActive !== undefined ? body.isActive : true,
      description: body.description || '',
      createdBy: req.user._id,
    });
    return successResponse(res, 201, 'Product created successfully.', { record: normalizeProductDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    const allowed = [
      'sku', 'name', 'itemType', 'category', 'hsnSacCode', 'unit',
      'purchasePrice', 'sellingPrice', 'mrp', 'openingStock', 'currentStock',
      'reorderLevel', 'gstRate', 'company', 'preferredSupplier', 'tax',
      'incomeAccount', 'expenseAccount', 'isActive', 'description',
    ];
    const body = normalizeOptionalRefs(req.body, [
      'company', 'preferredSupplier', 'tax', 'incomeAccount', 'expenseAccount',
    ]);
    const updates = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (updates.purchasePrice !== undefined) updates.buyingPrice = updates.purchasePrice;
    if (updates.hsnSacCode !== undefined) updates.hsnSac = updates.hsnSacCode;

    const record = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!record) return errorResponse(res, 404, 'Product not found.');
    return successResponse(res, 200, 'Product updated successfully.', { record: normalizeProductDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteProduct = async (req, res, next) => {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 404, 'Product not found.');
    return successResponse(res, 200, 'Product deleted successfully.');
  } catch (error) {
    next(error);
  }
};

// ── 5. Tax Management ─────────────────────────────────────────────────────────

const getTaxes = async (req, res, next) => {
  try {
    const extraFilter = {};
    if (req.query.taxType && req.query.taxType !== 'all') {
      extraFilter.taxType = req.query.taxType;
    }

    const result = await listResource({
      Model: TaxMaster,
      req,
      searchFields: ['code', 'name', 'taxType', 'description'],
      extraFilter,
      sort: { rate: 1, createdAt: -1 },
      populate: [
        { path: 'company', select: 'name businessName companyCode' },
        { path: 'outputAccount', select: 'code name' },
        { path: 'inputAccount', select: 'code name' },
        { path: 'createdBy', select: 'name email' },
      ],
      summaryBuilder: async () => {
        const [total, active, defaultTax] = await Promise.all([
          TaxMaster.countDocuments({}),
          TaxMaster.countDocuments({ isActive: { $ne: false } }),
          TaxMaster.findOne({ isDefault: true }).select('name rate').lean(),
        ]);
        return { total, active, defaultTaxLabel: defaultTax ? `${defaultTax.name} (${defaultTax.rate}%)` : 'None' };
      },
    });
    return successResponse(res, 200, 'Tax configurations retrieved successfully.', {
      records: result.items,
      pagination: result.pagination,
      summary: result.summary,
    });
  } catch (error) {
    next(error);
  }
};

const getTaxById = async (req, res, next) => {
  try {
    const record = await TaxMaster.findById(req.params.id).populate([
      { path: 'company', select: 'name businessName companyCode' },
      { path: 'outputAccount', select: 'code name' },
      { path: 'inputAccount', select: 'code name' },
      { path: 'createdBy', select: 'name email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Tax rule not found.');
    return successResponse(res, 200, 'Tax rule retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createTax = async (req, res, next) => {
  try {
    const body = normalizeOptionalRefs(req.body, ['company', 'outputAccount', 'inputAccount']);
    const taxType = body.taxType || 'GST';
    const breakdown = computeTaxComponents(taxType, body.rate);

    if (body.isDefault) {
      await TaxMaster.updateMany({}, { isDefault: false });
    }

    const record = await TaxMaster.create({
      code: body.code,
      name: body.name,
      taxType,
      ...breakdown,
      scope: body.scope || 'both',
      company: body.company || null,
      outputAccount: body.outputAccount || null,
      inputAccount: body.inputAccount || null,
      isDefault: Boolean(body.isDefault),
      isActive: body.isActive !== undefined ? body.isActive : true,
      description: body.description || '',
      createdBy: req.user._id,
    });
    return successResponse(res, 201, 'Tax rule created successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const updateTax = async (req, res, next) => {
  try {
    const existing = await TaxMaster.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Tax rule not found.');

    const body = normalizeOptionalRefs(req.body, ['company', 'outputAccount', 'inputAccount']);
    const taxType = body.taxType || existing.taxType;
    const rate = body.rate !== undefined ? body.rate : existing.rate;
    const breakdown = computeTaxComponents(taxType, rate);

    const allowed = [
      'code', 'name', 'taxType', 'scope', 'company', 'outputAccount',
      'inputAccount', 'isDefault', 'isActive', 'description',
    ];
    const updates = { ...breakdown };
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    if (updates.isDefault) {
      await TaxMaster.updateMany({ _id: { $ne: req.params.id } }, { isDefault: false });
    }

    const record = await TaxMaster.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    return successResponse(res, 200, 'Tax rule updated successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const deleteTax = async (req, res, next) => {
  try {
    const id = req.params.id;
    const [custRefs, supRefs, prodRefs] = await Promise.all([
      Customer.countDocuments({ defaultTax: id }),
      Supplier.countDocuments({ defaultTax: id }),
      Product.countDocuments({ tax: id }),
    ]);
    const totalRefs = custRefs + supRefs + prodRefs;
    if (totalRefs > 0) {
      return errorResponse(
        res,
        409,
        `Cannot delete tax rule because it is assigned to ${totalRefs} master record(s).`
      );
    }

    const deleted = await TaxMaster.findByIdAndDelete(id);
    if (!deleted) return errorResponse(res, 404, 'Tax rule not found.');
    return successResponse(res, 200, 'Tax rule deleted successfully.');
  } catch (error) {
    next(error);
  }
};

// ── 6. Banking Management ─────────────────────────────────────────────────────

const getBanks = async (req, res, next) => {
  try {
    const extraFilter = {};
    if (req.query.accountKind && req.query.accountKind !== 'all') {
      extraFilter.$or = [
        { accountKind: req.query.accountKind },
        { accountType: req.query.accountKind },
      ];
    }

    const search = (req.query.search || '').trim();
    const filter = { ...extraFilter };
    if (req.query.status === 'active') filter.isActive = { $ne: false };
    if (req.query.status === 'inactive') filter.isActive = false;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const searchCond = ['accountName', 'bankName', 'accountNumber', 'ifscCode', 'branchName', 'upiId'].map((f) => ({ [f]: regex }));
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [items, total, allBanks] = await Promise.all([
      BankMaster.find(filter)
        .sort({ isDefault: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'company', select: 'name businessName companyCode' },
          { path: 'ledgerAccount', select: 'code name' },
          { path: 'createdBy', select: 'name email' },
        ]),
      BankMaster.countDocuments(filter),
      BankMaster.find({}).select('currentBalance isActive').lean(),
    ]);

    let active = 0;
    let totalBalance = 0;
    for (const b of allBanks) {
      if (b.isActive !== false) {
        active += 1;
        totalBalance += Number(b.currentBalance || 0);
      }
    }

    return successResponse(res, 200, 'Banking accounts retrieved successfully.', {
      records: (items || []).map(normalizeBankDoc),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      summary: { total: allBanks.length, active, totalBalance: Math.round(totalBalance * 100) / 100 },
    });
  } catch (error) {
    next(error);
  }
};

const getBankById = async (req, res, next) => {
  try {
    const record = await BankMaster.findById(req.params.id).populate([
      { path: 'company', select: 'name businessName companyCode' },
      { path: 'ledgerAccount', select: 'code name' },
      { path: 'createdBy', select: 'name email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Bank account not found.');
    return successResponse(res, 200, 'Bank account retrieved successfully.', { record: normalizeBankDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createBank = async (req, res, next) => {
  try {
    const body = normalizeOptionalRefs(req.body, ['company', 'ledgerAccount']);
    const openingBalance = Number(body.openingBalance) || 0;
    const currentBalance =
      body.currentBalance !== undefined ? Number(body.currentBalance) : openingBalance;
    const kind = body.accountKind || 'bank';

    if (body.isDefault) {
      await BankMaster.updateMany({}, { isDefault: false });
    }

    const record = await BankMaster.create({
      accountName: body.accountName,
      accountKind: kind,
      accountType: kind,
      bankName: body.bankName || '',
      accountNumber: body.accountNumber || '',
      ifscCode: body.ifscCode || '',
      branchName: body.branchName || '',
      upiId: body.upiId || '',
      openingBalance,
      currentBalance,
      company: body.company || null,
      ledgerAccount: body.ledgerAccount || null,
      isDefault: Boolean(body.isDefault),
      isActive: body.isActive !== undefined ? body.isActive : true,
      notes: body.notes || '',
      createdBy: req.user._id,
    });
    return successResponse(res, 201, 'Bank/Cash account created successfully.', { record: normalizeBankDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateBank = async (req, res, next) => {
  try {
    const allowed = [
      'accountName', 'accountKind', 'bankName', 'accountNumber', 'ifscCode',
      'branchName', 'upiId', 'openingBalance', 'currentBalance', 'company',
      'ledgerAccount', 'isDefault', 'isActive', 'notes',
    ];
    const body = normalizeOptionalRefs(req.body, ['company', 'ledgerAccount']);
    const updates = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (updates.accountKind) updates.accountType = updates.accountKind;

    if (updates.isDefault) {
      await BankMaster.updateMany({ _id: { $ne: req.params.id } }, { isDefault: false });
    }

    const record = await BankMaster.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!record) return errorResponse(res, 404, 'Bank account not found.');
    return successResponse(res, 200, 'Bank/Cash account updated successfully.', { record: normalizeBankDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteBank = async (req, res, next) => {
  try {
    const deleted = await BankMaster.findByIdAndDelete(req.params.id);
    if (!deleted) return errorResponse(res, 404, 'Bank account not found.');
    return successResponse(res, 200, 'Bank/Cash account deleted successfully.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMastersLookups,
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  getAccounts,
  getAccountById,
  createAccount,
  updateAccount,
  deleteAccount,
  seedDefaultAccounts,
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getTaxes,
  getTaxById,
  createTax,
  updateTax,
  deleteTax,
  getBanks,
  getBankById,
  createBank,
  updateBank,
  deleteBank,
};
