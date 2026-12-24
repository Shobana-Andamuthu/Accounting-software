const SalesEnquiry = require('../models/SalesEnquiry');
const SalesOrder = require('../models/SalesOrder');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Company = require('../models/Company');
const BankMaster = require('../models/BankMaster');
const { successResponse, errorResponse } = require('../utils/response');
const {
  round2,
  computeLineItemsAndTotals,
  resolveCustomerSnapshot,
  generateNextDocNumber,
  adjustProductStock,
  adjustBankBalance,
} = require('../services/salesCalculator');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

const buildSort = (query, dateField, numberField) => {
  const dir = query.sortOrder === 'asc' ? 1 : -1;
  switch (query.sortBy) {
    case 'amount':
      return { grandTotal: dir, createdAt: -1 };
    case 'number':
      return { [numberField]: dir };
    default:
      return { [dateField]: dir, createdAt: dir };
  }
};

const titleCaseStatus = (s) => {
  if (!s) return 'Draft';
  const low = String(s).toLowerCase();
  const map = {
    draft: 'Draft',
    sent: 'Sent',
    accepted: 'Accepted',
    rejected: 'Rejected',
    expired: 'Expired',
    unpaid: 'Unpaid',
    partially_paid: 'Partially Paid',
    'partially paid': 'Partially Paid',
    paid: 'Paid',
  };
  return map[low] || s;
};

const normalizeInvoiceDisplayStatus = (inv) => {
  if (!inv) return 'Draft';
  if (String(inv.status || '').toLowerCase() === 'draft') return 'Draft';
  const bal = Number(inv.balanceAmount ?? inv.grandTotal ?? 0);
  const paid = Number(inv.paidAmount || 0);
  if (bal <= 0 || String(inv.paymentStatus || '').toLowerCase() === 'paid') return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Unpaid';
};

const toPlain = (d) => (d && typeof d.toObject === 'function' ? d.toObject() : d);

const serializeSaleDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  if (d.saleType === 'quotation') {
    d.displayStatus = titleCaseStatus(d.quotationStatus || d.status);
  } else if (d.saleType === 'invoice') {
    d.displayStatus = normalizeInvoiceDisplayStatus(d);
  } else if (d.saleType === 'credit_note') {
    d.displayStatus = d.refundStatus || 'Credited';
  }
  return d;
};

// ── Shared Lookups for Sales Forms ────────────────────────────────────────────

const getSalesLookups = async (req, res, next) => {
  try {
    const [customers, productsRaw, companiesRaw, banksRaw, invoicesRaw] = await Promise.all([
      Customer.find({ isActive: { $ne: false } })
        .select('name phone email gstin billingAddress creditLimit openingBalance paymentTermsDays company')
        .sort({ name: 1 })
        .lean(),
      Product.find({ isActive: { $ne: false } })
        .select('sku name itemType type category hsnSacCode hsnSac unit sellingPrice purchasePrice buyingPrice gstRate currentStock')
        .sort({ name: 1 })
        .lean(),
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name businessName tradeName registrationNumber gstin pan tan phone email address billingAddress shippingAddress logo taxConfig numberFormat isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind accountType bankName accountNumber ifscCode upiId currentBalance isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      Sale.find({ saleType: 'invoice', status: { $ne: 'draft' } })
        .select('invoiceNumber customer customerName invoiceDate grandTotal paidAmount balanceAmount items isInterstate company')
        .sort({ invoiceDate: -1 })
        .limit(100)
        .lean(),
    ]);

    const products = productsRaw.map((p) => ({
      ...p,
      itemType: p.itemType || (p.type === 'service' ? 'service' : 'goods'),
      hsnSac: p.hsnSacCode || p.hsnSac || '',
      sellingPrice: Number(p.sellingPrice || 0),
      gstRate: Number(p.gstRate ?? 18),
    }));

    const companies = companiesRaw.map((c) => ({
      ...c,
      name: c.name || c.businessName || 'Company',
      companyCode: c.companyCode || `COMP-${String(c._id).slice(-4).toUpperCase()}`,
    }));

    const banks = banksRaw.map((b) => ({
      ...b,
      accountKind: b.accountKind || b.accountType || 'bank',
    }));

    return successResponse(res, 200, 'Sales lookups retrieved successfully.', {
      customers,
      products,
      companies,
      banks,
      invoices: invoicesRaw,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Enquiry Management ─────────────────────────────────────────────────────

const getEnquiries = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.priority && req.query.priority !== 'all') filter.priority = req.query.priority;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ enquiryNumber: rx }, { customerName: rx }, { requirementsSummary: rx }];
    }

    const [records, total, allCount, openCount, quotedCount, valAgg] = await Promise.all([
      SalesEnquiry.find(filter)
        .sort(buildSort(req.query, 'enquiryDate', 'enquiryNumber'))
        .skip(skip)
        .limit(limit)
        .populate([{ path: 'customer', select: 'name phone gstin' }, { path: 'company', select: 'name businessName companyCode' }]),
      SalesEnquiry.countDocuments(filter),
      SalesEnquiry.countDocuments({}),
      SalesEnquiry.countDocuments({ status: { $in: ['New', 'In Progress'] } }),
      SalesEnquiry.countDocuments({ status: 'Quoted' }),
      SalesEnquiry.aggregate([{ $group: { _id: null, total: { $sum: '$grandTotal' } } }]),
    ]);

    return successResponse(res, 200, 'Enquiries retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allCount, open: openCount, quoted: quotedCount, pipelineValue: round2(valAgg[0]?.total || 0) },
    });
  } catch (error) {
    next(error);
  }
};

const getEnquiryById = async (req, res, next) => {
  try {
    const record = await SalesEnquiry.findById(req.params.id).populate([
      { path: 'customer', select: 'name phone email gstin billingAddress' },
      { path: 'company', select: 'name businessName gstin address phone email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Enquiry not found.');
    return successResponse(res, 200, 'Enquiry retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createEnquiry = async (req, res, next) => {
  try {
    const custSnap = await resolveCustomerSnapshot(req.body.customer);
    const hasItems = Array.isArray(req.body.items) && req.body.items.length > 0;
    const calc = hasItems
      ? await computeLineItemsAndTotals(req.body.items, Boolean(req.body.isInterstate), false)
      : { items: [], subtotal: 0, totalDiscount: 0, cgstTotal: 0, sgstTotal: 0, igstTotal: 0, totalTax: 0, roundOff: 0, grandTotal: 0 };

    const enquiryNumber = await generateNextDocNumber(SalesEnquiry, 'enquiryNumber', 'ENQ-2627-');

    const record = await SalesEnquiry.create({
      enquiryNumber,
      ...custSnap,
      company: req.body.company || null,
      enquiryDate: req.body.enquiryDate || new Date(),
      expectedCloseDate: req.body.expectedCloseDate || null,
      source: req.body.source || 'Phone',
      priority: req.body.priority || 'Medium',
      status: req.body.status || 'New',
      isInterstate: Boolean(req.body.isInterstate),
      requirementsSummary: req.body.requirementsSummary || '',
      ...calc,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, 'Enquiry created successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const updateEnquiry = async (req, res, next) => {
  try {
    const existing = await SalesEnquiry.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Enquiry not found.');

    const updates = {};
    if (req.body.customer) {
      Object.assign(updates, await resolveCustomerSnapshot(req.body.customer));
    }
    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      const calc = await computeLineItemsAndTotals(req.body.items, isInterstate, false);
      Object.assign(updates, calc);
    }

    for (const f of ['company', 'enquiryDate', 'expectedCloseDate', 'source', 'priority', 'status', 'isInterstate', 'requirementsSummary', 'notes']) {
      if (req.body[f] !== undefined) updates[f] = req.body[f] === '' && f === 'company' ? null : req.body[f];
    }

    const record = await SalesEnquiry.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Enquiry updated successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const deleteEnquiry = async (req, res, next) => {
  try {
    const existing = await SalesEnquiry.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Enquiry not found.');
    if (existing.convertedQuotationId) {
      return errorResponse(res, 409, `Cannot delete enquiry linked to quotation ${existing.convertedQuotationNumber}.`);
    }
    await SalesEnquiry.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Enquiry deleted successfully.');
  } catch (error) {
    next(error);
  }
};

const convertEnquiryToQuotation = async (req, res, next) => {
  try {
    const enquiry = await SalesEnquiry.findById(req.params.id);
    if (!enquiry) return errorResponse(res, 404, 'Enquiry not found.');
    if (enquiry.convertedQuotationId) {
      return errorResponse(res, 409, `Enquiry already converted to Quotation ${enquiry.convertedQuotationNumber}.`);
    }
    if (enquiry.status === 'Lost') {
      return errorResponse(res, 409, 'Cannot convert a Lost enquiry into a Quotation.');
    }

    const rawItems = Array.isArray(req.body?.items) && req.body.items.length > 0 ? req.body.items : enquiry.items;
    if (!rawItems || rawItems.length === 0) {
      return errorResponse(res, 400, 'Please add at least one product item on the enquiry before converting to a quotation.');
    }

    const custSnap = await resolveCustomerSnapshot(enquiry.customer);
    const calc = await computeLineItemsAndTotals(rawItems, enquiry.isInterstate, true);
    const quotationNumber = await generateNextDocNumber(Sale, 'invoiceNumber', 'QTN-2627-', { saleType: 'quotation' });
    const validUntil = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);

    const quotation = await Sale.create({
      saleType: 'quotation',
      invoiceNumber: quotationNumber,
      ...custSnap,
      company: enquiry.company || null,
      invoiceDate: new Date(),
      validUntil,
      isInterstate: enquiry.isInterstate,
      ...calc,
      quotationStatus: 'Draft',
      status: 'Draft',
      linkedEnquiryId: enquiry._id,
      linkedEnquiryNumber: enquiry.enquiryNumber,
      notes: enquiry.notes || enquiry.requirementsSummary || '',
      createdBy: req.user._id,
    });

    enquiry.status = 'Quoted';
    enquiry.convertedQuotationId = quotation._id;
    enquiry.convertedQuotationNumber = quotation.invoiceNumber;
    await enquiry.save();

    return successResponse(res, 201, `Converted Enquiry to Quotation ${quotation.invoiceNumber}.`, {
      record: serializeSaleDoc(quotation),
      enquiry,
    });
  } catch (error) {
    next(error);
  }
};

// ── 2. Quotation Management ───────────────────────────────────────────────────

const getQuotations = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = { saleType: 'quotation' };

    if (req.query.status && req.query.status !== 'all') {
      filter.quotationStatus = new RegExp(`^${escapeRegex(req.query.status)}$`, 'i');
    }
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ invoiceNumber: rx }, { customerName: rx }, { linkedEnquiryNumber: rx }];
    }

    const [recordsRaw, total, allQuotes] = await Promise.all([
      Sale.find(filter)
        .sort(buildSort(req.query, 'invoiceDate', 'invoiceNumber'))
        .skip(skip)
        .limit(limit)
        .populate([{ path: 'customer', select: 'name phone gstin' }, { path: 'company', select: 'name businessName companyCode' }]),
      Sale.countDocuments(filter),
      Sale.find({ saleType: 'quotation' }).select('quotationStatus status grandTotal').lean(),
    ]);

    let accepted = 0;
    let totalValue = 0;
    for (const q of allQuotes) {
      totalValue += Number(q.grandTotal || 0);
      if (String(q.quotationStatus || q.status || '').toLowerCase() === 'accepted') accepted += 1;
    }

    return successResponse(res, 200, 'Quotations retrieved successfully.', {
      records: recordsRaw.map(serializeSaleDoc),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allQuotes.length, accepted, totalValue: round2(totalValue) },
    });
  } catch (error) {
    next(error);
  }
};

const getQuotationById = async (req, res, next) => {
  try {
    const record = await Sale.findOne({ _id: req.params.id, saleType: 'quotation' }).populate([
      { path: 'customer', select: 'name phone email gstin billingAddress' },
      { path: 'company', select: 'name businessName gstin pan address phone email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Quotation not found.');
    return successResponse(res, 200, 'Quotation retrieved successfully.', { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createQuotation = async (req, res, next) => {
  try {
    const custSnap = await resolveCustomerSnapshot(req.body.customer);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computeLineItemsAndTotals(req.body.items, isInterstate, true);
    const invoiceNumber = await generateNextDocNumber(Sale, 'invoiceNumber', 'QTN-2627-', { saleType: 'quotation' });
    const status = titleCaseStatus(req.body.quotationStatus || 'Draft');

    const record = await Sale.create({
      saleType: 'quotation',
      invoiceNumber,
      ...custSnap,
      company: req.body.company || null,
      invoiceDate: req.body.invoiceDate || new Date(),
      validUntil: req.body.validUntil || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
      paymentTerms: req.body.paymentTerms || custSnap.paymentTerms,
      isInterstate,
      ...calc,
      quotationStatus: status,
      status,
      notes: req.body.notes || '',
      termsConditions: req.body.termsConditions || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, 'Quotation created successfully.', { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateQuotation = async (req, res, next) => {
  try {
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'quotation' });
    if (!existing) return errorResponse(res, 404, 'Quotation not found.');
    if (existing.convertedOrderId || existing.convertedInvoiceId) {
      return errorResponse(res, 409, 'Converted quotations cannot be modified.');
    }

    const updates = {};
    if (req.body.customer) Object.assign(updates, await resolveCustomerSnapshot(req.body.customer));
    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      Object.assign(updates, await computeLineItemsAndTotals(req.body.items, isInterstate, true));
    }
    if (req.body.quotationStatus) {
      const s = titleCaseStatus(req.body.quotationStatus);
      updates.quotationStatus = s;
      updates.status = s;
    }
    for (const f of ['company', 'invoiceDate', 'validUntil', 'paymentTerms', 'isInterstate', 'notes', 'termsConditions']) {
      if (req.body[f] !== undefined) updates[f] = req.body[f] === '' && f === 'company' ? null : req.body[f];
    }

    const record = await Sale.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Quotation updated successfully.', { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateQuotationStatus = async (req, res, next) => {
  try {
    const status = titleCaseStatus(req.body.status);
    if (!['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'].includes(status)) {
      return errorResponse(res, 400, 'Quotation status must be Draft, Sent, Accepted, Rejected, or Expired.');
    }
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'quotation' });
    if (!existing) return errorResponse(res, 404, 'Quotation not found.');
    if (existing.convertedOrderId && ['Draft', 'Rejected', 'Expired'].includes(status)) {
      return errorResponse(res, 409, 'Quotation already converted to a Sales Order.');
    }

    existing.quotationStatus = status;
    existing.status = status;
    await existing.save();

    if (status === 'Accepted' && existing.linkedEnquiryId) {
      await SalesEnquiry.findByIdAndUpdate(existing.linkedEnquiryId, { status: 'Won' });
    }

    return successResponse(res, 200, `Quotation marked as ${status}.`, { record: serializeSaleDoc(existing) });
  } catch (error) {
    next(error);
  }
};

const deleteQuotation = async (req, res, next) => {
  try {
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'quotation' });
    if (!existing) return errorResponse(res, 404, 'Quotation not found.');
    if (existing.convertedOrderId || existing.convertedInvoiceId) {
      return errorResponse(res, 409, 'Cannot delete a quotation that has been converted to an order or invoice.');
    }
    if (existing.linkedEnquiryId) {
      await SalesEnquiry.findByIdAndUpdate(existing.linkedEnquiryId, {
        convertedQuotationId: null,
        convertedQuotationNumber: '',
        status: 'In Progress',
      });
    }
    await Sale.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Quotation deleted successfully.');
  } catch (error) {
    next(error);
  }
};

const convertQuotationToOrder = async (req, res, next) => {
  try {
    const quotation = await Sale.findOne({ _id: req.params.id, saleType: 'quotation' });
    if (!quotation) return errorResponse(res, 404, 'Quotation not found.');
    if (quotation.convertedOrderId) {
      return errorResponse(res, 409, `Quotation already converted to Sales Order ${quotation.convertedOrderNumber}.`);
    }
    const qStatus = titleCaseStatus(quotation.quotationStatus || quotation.status);
    if (qStatus !== 'Accepted') {
      return errorResponse(res, 409, `Only Accepted quotations can be converted to a Sales Order (current: ${qStatus}).`);
    }

    const custSnap = await resolveCustomerSnapshot(quotation.customer);
    const orderNumber = await generateNextDocNumber(SalesOrder, 'orderNumber', 'SO-2627-');
    const itemsClean = quotation.items.map((i) => ({
      product: i.product,
      name: i.name,
      sku: i.sku,
      hsnSac: i.hsnSac,
      quantity: i.quantity,
      unit: i.unit,
      rate: i.rate,
      discountPct: i.discountPct,
      discountAmount: i.discountAmount,
      taxableAmount: i.taxableAmount,
      gstRate: i.gstRate,
      cgstAmount: i.cgstAmount,
      sgstAmount: i.sgstAmount,
      igstAmount: i.igstAmount,
      totalTax: i.totalTax,
      total: i.total,
    }));

    const order = await SalesOrder.create({
      orderNumber,
      ...custSnap,
      company: quotation.company || null,
      orderDate: new Date(),
      expectedDeliveryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      paymentTerms: quotation.paymentTerms || custSnap.paymentTerms,
      status: 'Confirmed',
      isInterstate: quotation.isInterstate,
      items: itemsClean,
      subtotal: quotation.subtotal,
      totalDiscount: quotation.totalDiscount,
      cgstTotal: quotation.cgstTotal,
      sgstTotal: quotation.sgstTotal,
      igstTotal: quotation.igstTotal,
      totalTax: quotation.totalTax,
      roundOff: quotation.roundOff,
      grandTotal: quotation.grandTotal,
      linkedEnquiryId: quotation.linkedEnquiryId || null,
      linkedEnquiryNumber: quotation.linkedEnquiryNumber || '',
      linkedQuotationId: quotation._id,
      linkedQuotationNumber: quotation.invoiceNumber,
      notes: quotation.notes || '',
      termsConditions: quotation.termsConditions || '',
      createdBy: req.user._id,
    });

    quotation.convertedOrderId = order._id;
    quotation.convertedOrderNumber = order.orderNumber;
    await quotation.save();

    if (quotation.linkedEnquiryId) {
      await SalesEnquiry.findByIdAndUpdate(quotation.linkedEnquiryId, { status: 'Won' });
    }

    return successResponse(res, 201, `Converted Quotation to Sales Order ${order.orderNumber}.`, {
      record: order,
      quotation: serializeSaleDoc(quotation),
    });
  } catch (error) {
    next(error);
  }
};

// ── 3. Sales Order Management ─────────────────────────────────────────────────

const getOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ orderNumber: rx }, { customerName: rx }, { linkedQuotationNumber: rx }];
    }

    const [records, total, allOrders] = await Promise.all([
      SalesOrder.find(filter)
        .sort(buildSort(req.query, 'orderDate', 'orderNumber'))
        .skip(skip)
        .limit(limit)
        .populate([{ path: 'customer', select: 'name phone gstin' }, { path: 'company', select: 'name businessName companyCode' }]),
      SalesOrder.countDocuments(filter),
      SalesOrder.find({}).select('status grandTotal').lean(),
    ]);

    let pendingCount = 0;
    let totalValue = 0;
    for (const o of allOrders) {
      if (!['Invoiced', 'Cancelled'].includes(o.status)) pendingCount += 1;
      if (o.status !== 'Cancelled') totalValue += Number(o.grandTotal || 0);
    }

    return successResponse(res, 200, 'Sales orders retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allOrders.length, pendingDispatch: pendingCount, totalValue: round2(totalValue) },
    });
  } catch (error) {
    next(error);
  }
};

const getOrderById = async (req, res, next) => {
  try {
    const record = await SalesOrder.findById(req.params.id).populate([
      { path: 'customer', select: 'name phone email gstin billingAddress' },
      { path: 'company', select: 'name businessName gstin pan address phone email' },
    ]);
    if (!record) return errorResponse(res, 404, 'Sales order not found.');
    return successResponse(res, 200, 'Sales order retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createOrder = async (req, res, next) => {
  try {
    const custSnap = await resolveCustomerSnapshot(req.body.customer);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computeLineItemsAndTotals(req.body.items, isInterstate, true);
    const orderNumber = await generateNextDocNumber(SalesOrder, 'orderNumber', 'SO-2627-');

    const record = await SalesOrder.create({
      orderNumber,
      ...custSnap,
      company: req.body.company || null,
      orderDate: req.body.orderDate || new Date(),
      expectedDeliveryDate: req.body.expectedDeliveryDate || null,
      paymentTerms: req.body.paymentTerms || custSnap.paymentTerms,
      status: req.body.status || 'Confirmed',
      isInterstate,
      ...calc,
      notes: req.body.notes || '',
      termsConditions: req.body.termsConditions || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, 'Sales order created successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const updateOrder = async (req, res, next) => {
  try {
    const existing = await SalesOrder.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Sales order not found.');
    if (existing.convertedInvoiceId) {
      return errorResponse(res, 409, 'Invoiced sales orders cannot be modified.');
    }

    const updates = {};
    if (req.body.customer) Object.assign(updates, await resolveCustomerSnapshot(req.body.customer));
    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      Object.assign(updates, await computeLineItemsAndTotals(req.body.items, isInterstate, true));
    }
    for (const f of ['company', 'orderDate', 'expectedDeliveryDate', 'paymentTerms', 'status', 'isInterstate', 'notes', 'termsConditions']) {
      if (req.body[f] !== undefined) updates[f] = req.body[f] === '' && f === 'company' ? null : req.body[f];
    }

    const record = await SalesOrder.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Sales order updated successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const updateOrderStatus = async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Cancelled'].includes(status)) {
      return errorResponse(res, 400, 'Invalid sales order status update.');
    }
    const existing = await SalesOrder.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Sales order not found.');
    if (existing.convertedInvoiceId) {
      return errorResponse(res, 409, 'Order is already invoiced.');
    }
    existing.status = status;
    await existing.save();
    return successResponse(res, 200, `Sales order marked as ${status}.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteOrder = async (req, res, next) => {
  try {
    const existing = await SalesOrder.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Sales order not found.');
    if (existing.convertedInvoiceId) {
      return errorResponse(res, 409, `Cannot delete sales order linked to Invoice ${existing.convertedInvoiceNumber}.`);
    }
    if (existing.linkedQuotationId) {
      await Sale.findByIdAndUpdate(existing.linkedQuotationId, {
        convertedOrderId: null,
        convertedOrderNumber: '',
      });
    }
    await SalesOrder.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Sales order deleted successfully.');
  } catch (error) {
    next(error);
  }
};

const convertOrderToInvoice = async (req, res, next) => {
  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order) return errorResponse(res, 404, 'Sales order not found.');
    if (order.convertedInvoiceId) {
      return errorResponse(res, 409, `Sales order already converted to Invoice ${order.convertedInvoiceNumber}.`);
    }
    if (['Cancelled', 'Draft'].includes(order.status)) {
      return errorResponse(res, 409, `Cannot invoice a ${order.status} sales order.`);
    }

    const custSnap = await resolveCustomerSnapshot(order.customer);
    const invoiceNumber = await generateNextDocNumber(Sale, 'invoiceNumber', 'INV-2627-', { saleType: 'invoice' });
    const itemsClean = order.items.map((i) => ({
      product: i.product,
      name: i.name,
      sku: i.sku,
      hsnSac: i.hsnSac,
      quantity: i.quantity,
      unit: i.unit,
      rate: i.rate,
      discountPct: i.discountPct,
      discountAmount: i.discountAmount,
      taxableAmount: i.taxableAmount,
      gstRate: i.gstRate,
      cgstAmount: i.cgstAmount,
      sgstAmount: i.sgstAmount,
      igstAmount: i.igstAmount,
      totalTax: i.totalTax,
      total: i.total,
    }));

    const invoice = await Sale.create({
      saleType: 'invoice',
      invoiceNumber,
      saleMode: 'credit',
      ...custSnap,
      company: order.company || null,
      invoiceDate: new Date(),
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentTerms: order.paymentTerms || custSnap.paymentTerms,
      isInterstate: order.isInterstate,
      items: itemsClean,
      subtotal: order.subtotal,
      totalDiscount: order.totalDiscount,
      cgstTotal: order.cgstTotal,
      sgstTotal: order.sgstTotal,
      igstTotal: order.igstTotal,
      totalTax: order.totalTax,
      roundOff: order.roundOff,
      grandTotal: order.grandTotal,
      paidAmount: 0,
      balanceAmount: order.grandTotal,
      paymentStatus: 'unpaid',
      status: 'issued',
      linkedEnquiryId: order.linkedEnquiryId || null,
      linkedEnquiryNumber: order.linkedEnquiryNumber || '',
      linkedOrderId: order._id,
      linkedOrderNumber: order.orderNumber,
      notes: order.notes || '',
      termsConditions: order.termsConditions || '',
      createdBy: req.user._id,
    });

    await adjustProductStock(itemsClean, -1, {
      voucherType: 'sales_invoice',
      voucherId: invoice._id,
      voucherNumber: invoice.invoiceNumber,
      userId: req.user._id,
    });

    order.status = 'Invoiced';
    order.convertedInvoiceId = invoice._id;
    order.convertedInvoiceNumber = invoice.invoiceNumber;
    await order.save();

    if (order.linkedQuotationId) {
      await Sale.findByIdAndUpdate(order.linkedQuotationId, { convertedInvoiceId: invoice._id });
    }

    return successResponse(res, 201, `Generated Sales Invoice ${invoice.invoiceNumber}.`, {
      record: serializeSaleDoc(invoice),
      order,
    });
  } catch (error) {
    next(error);
  }
};

// ── 4. Sales Invoice & Customer Payment Management ────────────────────────────

const getInvoices = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = { saleType: 'invoice' };

    const stFilter = req.query.status;
    if (stFilter && stFilter !== 'all') {
      if (stFilter === 'Draft') {
        filter.status = 'draft';
      } else if (stFilter === 'Paid') {
        filter.status = { $ne: 'draft' };
        filter.balanceAmount = { $lte: 0 };
      } else if (stFilter === 'Partially Paid') {
        filter.status = { $ne: 'draft' };
        filter.paidAmount = { $gt: 0 };
        filter.balanceAmount = { $gt: 0 };
      } else if (stFilter === 'Unpaid') {
        filter.status = { $ne: 'draft' };
        filter.paidAmount = { $lte: 0 };
        filter.balanceAmount = { $gt: 0 };
      }
    }

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ invoiceNumber: rx }, { customerName: rx }, { linkedOrderNumber: rx }];
    }

    const [recordsRaw, total, allInv] = await Promise.all([
      Sale.find(filter)
        .sort(buildSort(req.query, 'invoiceDate', 'invoiceNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'customer', select: 'name phone email gstin billingAddress' },
          { path: 'company', select: 'name businessName tradeName gstin pan phone email address' },
        ]),
      Sale.countDocuments(filter),
      Sale.find({ saleType: 'invoice' }).select('status grandTotal paidAmount balanceAmount paymentStatus').lean(),
    ]);

    let totalBilled = 0;
    let totalCollected = 0;
    let totalReceivable = 0;
    for (const inv of allInv) {
      if (String(inv.status || '').toLowerCase() === 'draft') continue;
      totalBilled += Number(inv.grandTotal || 0);
      totalCollected += Number(inv.paidAmount || 0);
      totalReceivable += Math.max(0, Number(inv.balanceAmount || 0));
    }

    return successResponse(res, 200, 'Sales invoices retrieved successfully.', {
      records: recordsRaw.map(serializeSaleDoc),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        total: allInv.length,
        totalBilled: round2(totalBilled),
        totalCollected: round2(totalCollected),
        totalReceivable: round2(totalReceivable),
      },
    });
  } catch (error) {
    next(error);
  }
};

const getInvoiceById = async (req, res, next) => {
  try {
    const [record, payments, returns] = await Promise.all([
      Sale.findOne({ _id: req.params.id, saleType: 'invoice' }).populate([
        { path: 'customer', select: 'name phone email gstin billingAddress' },
        { path: 'company', select: 'name businessName tradeName gstin pan phone email address' },
      ]),
      CustomerPayment.find({ 'allocatedInvoices.invoice': req.params.id }).sort({ paymentDate: -1 }).lean(),
      Sale.find({ saleType: 'credit_note', originalInvoice: req.params.id }).select('invoiceNumber invoiceDate grandTotal returnReason refundStatus').lean(),
    ]);
    if (!record) return errorResponse(res, 404, 'Sales invoice not found.');
    return successResponse(res, 200, 'Sales invoice retrieved successfully.', {
      record: serializeSaleDoc(record),
      payments,
      returns,
    });
  } catch (error) {
    next(error);
  }
};

const createInvoice = async (req, res, next) => {
  try {
    const custSnap = await resolveCustomerSnapshot(req.body.customer);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computeLineItemsAndTotals(req.body.items, isInterstate, true);
    const invoiceNumber = await generateNextDocNumber(Sale, 'invoiceNumber', 'INV-2627-', { saleType: 'invoice' });
    const isDraft = String(req.body.status || '').toLowerCase() === 'draft';

    const record = await Sale.create({
      saleType: 'invoice',
      invoiceNumber,
      saleMode: req.body.saleMode || 'credit',
      ...custSnap,
      company: req.body.company || null,
      invoiceDate: req.body.invoiceDate || new Date(),
      dueDate: req.body.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentTerms: req.body.paymentTerms || custSnap.paymentTerms,
      isInterstate,
      ...calc,
      paidAmount: 0,
      balanceAmount: calc.grandTotal,
      paymentStatus: 'unpaid',
      status: isDraft ? 'draft' : 'issued',
      notes: req.body.notes || '',
      termsConditions: req.body.termsConditions || '',
      createdBy: req.user._id,
    });

    if (!isDraft) {
      await adjustProductStock(calc.items, -1, {
        voucherType: 'sales_invoice',
        voucherId: record._id,
        voucherNumber: invoiceNumber,
        userId: req.user._id,
      });
    }

    return successResponse(res, 201, `Sales invoice ${invoiceNumber} created.`, { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const updateInvoice = async (req, res, next) => {
  try {
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'invoice' });
    if (!existing) return errorResponse(res, 404, 'Sales invoice not found.');
    if (Number(existing.paidAmount || 0) > 0) {
      return errorResponse(res, 409, 'Invoices with recorded payments cannot be edited.');
    }

    const wasIssued = String(existing.status || '').toLowerCase() !== 'draft';
    const updates = {};
    if (req.body.customer) Object.assign(updates, await resolveCustomerSnapshot(req.body.customer));

    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      if (wasIssued) await adjustProductStock(existing.items, +1);
      const calc = await computeLineItemsAndTotals(req.body.items, isInterstate, true);
      Object.assign(updates, calc, { balanceAmount: calc.grandTotal });
      if (wasIssued) await adjustProductStock(calc.items, -1);
    }

    if (req.body.status !== undefined) {
      const wantDraft = String(req.body.status).toLowerCase() === 'draft';
      updates.status = wantDraft ? 'draft' : 'issued';
      if (!wasIssued && !wantDraft && !req.body.items) {
        await adjustProductStock(existing.items, -1, {
      voucherType: 'sales_return_reversal',
      voucherId: existing._id,
      voucherNumber: existing.invoiceNumber,
      notes: 'Reversed deleted sales return',
      userId: req.user._id,
    });
      } else if (wasIssued && wantDraft && !req.body.items) {
        await adjustProductStock(existing.items, +1);
      }
    }

    for (const f of ['company', 'invoiceDate', 'dueDate', 'paymentTerms', 'isInterstate', 'notes', 'termsConditions']) {
      if (req.body[f] !== undefined) updates[f] = req.body[f] === '' && f === 'company' ? null : req.body[f];
    }

    const record = await Sale.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Sales invoice updated successfully.', { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const issueDraftInvoice = async (req, res, next) => {
  try {
    const invoice = await Sale.findOne({ _id: req.params.id, saleType: 'invoice' });
    if (!invoice) return errorResponse(res, 404, 'Sales invoice not found.');
    if (String(invoice.status || '').toLowerCase() !== 'draft') {
      return errorResponse(res, 409, 'Invoice is already issued.');
    }
    invoice.status = 'issued';
    invoice.paymentStatus = 'unpaid';
    await invoice.save();
    await adjustProductStock(invoice.items, -1, {
      voucherType: 'sales_invoice',
      voucherId: invoice._id,
      voucherNumber: invoice.invoiceNumber,
      userId: req.user._id,
    });
    return successResponse(res, 200, `Invoice ${invoice.invoiceNumber} issued to customer.`, {
      record: serializeSaleDoc(invoice),
    });
  } catch (error) {
    next(error);
  }
};

const deleteInvoice = async (req, res, next) => {
  try {
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'invoice' });
    if (!existing) return errorResponse(res, 404, 'Sales invoice not found.');
    if (Number(existing.paidAmount || 0) > 0) {
      return errorResponse(res, 409, 'Cannot delete an invoice with recorded payments.');
    }
    const returnsCount = await Sale.countDocuments({ saleType: 'credit_note', originalInvoice: existing._id });
    if (returnsCount > 0) {
      return errorResponse(res, 409, 'Cannot delete an invoice linked to sales returns.');
    }

    if (String(existing.status || '').toLowerCase() !== 'draft') {
      await adjustProductStock(existing.items, +1, {
        voucherType: 'sales_invoice_reversal',
        voucherId: existing._id,
        voucherNumber: existing.invoiceNumber,
        notes: 'Restored on deleted sales invoice',
        userId: req.user._id,
      });
    }
    if (existing.linkedOrderId) {
      await SalesOrder.findByIdAndUpdate(existing.linkedOrderId, {
        convertedInvoiceId: null,
        convertedInvoiceNumber: '',
        status: 'Confirmed',
      });
    }

    await Sale.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Sales invoice deleted successfully.');
  } catch (error) {
    next(error);
  }
};

const recordInvoicePayment = async (req, res, next) => {
  try {
    const invoice = await Sale.findOne({ _id: req.params.id, saleType: 'invoice' });
    if (!invoice) return errorResponse(res, 404, 'Sales invoice not found.');
    if (String(invoice.status || '').toLowerCase() === 'draft') {
      return errorResponse(res, 409, 'Issue the draft invoice before recording payment.');
    }

    const amount = round2(req.body.amount);
    const balance = round2(invoice.balanceAmount ?? invoice.grandTotal);
    if (balance <= 0) {
      return errorResponse(res, 409, 'Invoice is already fully paid.');
    }
    if (amount > balance) {
      return errorResponse(res, 400, `Payment amount (₹${amount}) exceeds pending balance (₹${balance}).`);
    }

    let depositLabel = req.body.depositAccount || 'Cash / Bank';
    let bankAccountId = req.body.bankAccount || null;
    if (bankAccountId) {
      const bankDoc = await BankMaster.findById(bankAccountId).select('accountName').lean();
      if (!bankDoc) return errorResponse(res, 404, 'Selected deposit bank account was not found in Masters.');
      depositLabel = bankDoc.accountName;
    }

    const receiptNumber = await generateNextDocNumber(CustomerPayment, 'receiptNumber', 'RCPT-2627-');
    const payment = await CustomerPayment.create({
      receiptNumber,
      customer: invoice.customer,
      customerName: invoice.customerName,
      paymentDate: req.body.paymentDate || new Date(),
      amount,
      paymentMode: req.body.paymentMode || 'Bank Transfer (NEFT/RTGS)',
      reference: req.body.reference || '',
      bankAccount: bankAccountId,
      depositAccount: depositLabel,
      allocatedInvoices: [
        { invoice: invoice._id, invoiceNumber: invoice.invoiceNumber, amountAllocated: amount },
      ],
      notes: req.body.notes || `Payment for ${invoice.invoiceNumber}`,
      createdBy: req.user._id,
    });

    if (bankAccountId) {
      await adjustBankBalance(bankAccountId, amount);
    }

    invoice.paidAmount = round2(Number(invoice.paidAmount || 0) + amount);
    invoice.balanceAmount = Math.max(0, round2(Number(invoice.grandTotal || 0) - invoice.paidAmount));
    invoice.paymentStatus = invoice.balanceAmount <= 0 ? 'paid' : 'partially_paid';
    await invoice.save();

    return successResponse(res, 201, `Recorded payment ${receiptNumber} (₹${amount}).`, {
      payment,
      record: serializeSaleDoc(invoice),
    });
  } catch (error) {
    next(error);
  }
};

const getInvoicePayments = async (req, res, next) => {
  try {
    const payments = await CustomerPayment.find({ 'allocatedInvoices.invoice': req.params.id })
      .sort({ paymentDate: -1 })
      .populate('bankAccount', 'accountName bankName')
      .lean();
    return successResponse(res, 200, 'Invoice payments retrieved successfully.', { payments });
  } catch (error) {
    next(error);
  }
};

// ── 5. Sales Returns Management ───────────────────────────────────────────────

const getReturns = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = { saleType: 'credit_note' };
    if (req.query.status && req.query.status !== 'all') {
      filter.refundStatus = req.query.status;
    }
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ invoiceNumber: rx }, { customerName: rx }, { originalInvoiceNumber: rx }, { returnReason: rx }];
    }

    const [recordsRaw, total, allReturns] = await Promise.all([
      Sale.find(filter)
        .sort(buildSort(req.query, 'invoiceDate', 'invoiceNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'customer', select: 'name phone gstin' },
          { path: 'originalInvoice', select: 'invoiceNumber grandTotal' },
          { path: 'bankAccount', select: 'accountName' },
        ]),
      Sale.countDocuments(filter),
      Sale.find({ saleType: 'credit_note' }).select('grandTotal refundStatus').lean(),
    ]);

    let totalReturnedValue = 0;
    let refundedCount = 0;
    for (const r of allReturns) {
      totalReturnedValue += Number(r.grandTotal || 0);
      if (r.refundStatus === 'Refunded') refundedCount += 1;
    }

    return successResponse(res, 200, 'Sales returns retrieved successfully.', {
      records: recordsRaw.map(serializeSaleDoc),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allReturns.length, refundedCount, totalReturnedValue: round2(totalReturnedValue) },
    });
  } catch (error) {
    next(error);
  }
};

const getReturnById = async (req, res, next) => {
  try {
    const record = await Sale.findOne({ _id: req.params.id, saleType: 'credit_note' }).populate([
      { path: 'customer', select: 'name phone email gstin billingAddress' },
      { path: 'originalInvoice', select: 'invoiceNumber invoiceDate grandTotal' },
      { path: 'bankAccount', select: 'accountName bankName' },
    ]);
    if (!record) return errorResponse(res, 404, 'Sales return not found.');
    return successResponse(res, 200, 'Sales return retrieved successfully.', { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const createReturn = async (req, res, next) => {
  try {
    const orig = await Sale.findOne({ _id: req.body.originalInvoice, saleType: 'invoice' });
    if (!orig) return errorResponse(res, 404, 'Original sales invoice not found.');
    if (String(orig.status || '').toLowerCase() === 'draft') {
      return errorResponse(res, 409, 'Cannot create a sales return for a draft invoice.');
    }

    // Validate return quantities against original invoice quantities minus prior returns
    const priorReturns = await Sale.find({ saleType: 'credit_note', originalInvoice: orig._id }).select('items').lean();
    const returnedQtyByKey = new Map();
    for (const pr of priorReturns) {
      for (const it of pr.items || []) {
        const key = String(it.product || it.name);
        returnedQtyByKey.set(key, (returnedQtyByKey.get(key) || 0) + Number(it.quantity || 0));
      }
    }

    const soldQtyByKey = new Map();
    for (const it of orig.items || []) {
      const key = String(it.product || it.name);
      soldQtyByKey.set(key, (soldQtyByKey.get(key) || 0) + Number(it.quantity || 0));
    }

    for (const reqItem of req.body.items || []) {
      const key = String(reqItem.product || reqItem.name);
      const soldQty = soldQtyByKey.get(key);
      if (soldQty === undefined) {
        return errorResponse(res, 400, `Returned item "${reqItem.name || key}" does not belong to invoice ${orig.invoiceNumber}.`);
      }
      const already = returnedQtyByKey.get(key) || 0;
      const qty = Number(reqItem.quantity || 0);
      if (qty > soldQty - already + 0.0001) {
        return errorResponse(
          res,
          400,
          `Return quantity (${qty}) exceeds remaining returnable quantity (${round2(soldQty - already)}) on ${orig.invoiceNumber}.`
        );
      }
    }

    const custSnap = await resolveCustomerSnapshot(orig.customer);
    const calc = await computeLineItemsAndTotals(req.body.items, orig.isInterstate, true);
    const returnNumber = await generateNextDocNumber(Sale, 'invoiceNumber', 'CN-2627-', { saleType: 'credit_note' });
    const refundStatus = req.body.refundStatus || 'Credited';
    const bankAccountId = refundStatus === 'Refunded' ? (req.body.bankAccount || null) : null;

    const record = await Sale.create({
      saleType: 'credit_note',
      invoiceNumber: returnNumber,
      ...custSnap,
      company: orig.company || null,
      invoiceDate: req.body.returnDate || new Date(),
      isInterstate: orig.isInterstate,
      ...calc,
      paidAmount: refundStatus === 'Refunded' ? calc.grandTotal : 0,
      balanceAmount: 0,
      paymentStatus: 'paid',
      status: 'issued',
      originalInvoice: orig._id,
      originalInvoiceNumber: orig.invoiceNumber,
      returnReason: req.body.returnReason,
      refundStatus,
      bankAccount: bankAccountId,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    // Restore stock for returned goods
    await adjustProductStock(calc.items, +1, {
      voucherType: 'sales_return',
      voucherId: record._id,
      voucherNumber: returnNumber,
      reason: req.body.returnReason,
      notes: `Returned against ${orig.invoiceNumber}`,
      userId: req.user._id,
    });

    // If refunded via Bank/Cash, deduct bank balance; otherwise credit against pending invoice balance
    if (refundStatus === 'Refunded' && bankAccountId) {
      await adjustBankBalance(bankAccountId, -calc.grandTotal);
    } else if (refundStatus === 'Credited' && Number(orig.balanceAmount || 0) > 0) {
      const creditApplied = Math.min(Number(orig.balanceAmount), calc.grandTotal);
      orig.balanceAmount = Math.max(0, round2(Number(orig.balanceAmount) - creditApplied));
      if (orig.balanceAmount <= 0) orig.paymentStatus = 'paid';
      else if (orig.paidAmount > 0 || creditApplied > 0) orig.paymentStatus = 'partially_paid';
      await orig.save();
    }

    return successResponse(res, 201, `Sales return ${returnNumber} recorded.`, { record: serializeSaleDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteReturn = async (req, res, next) => {
  try {
    const existing = await Sale.findOne({ _id: req.params.id, saleType: 'credit_note' });
    if (!existing) return errorResponse(res, 404, 'Sales return not found.');

    await adjustProductStock(existing.items, -1, {
      voucherType: 'sales_return_reversal',
      voucherId: existing._id,
      voucherNumber: existing.invoiceNumber,
      notes: 'Reversed deleted sales return',
      userId: req.user._id,
    });
    if (existing.refundStatus === 'Refunded' && existing.bankAccount) {
      await adjustBankBalance(existing.bankAccount, existing.grandTotal);
    }

    await Sale.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Sales return deleted successfully.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSalesLookups,
  getEnquiries,
  getEnquiryById,
  createEnquiry,
  updateEnquiry,
  deleteEnquiry,
  convertEnquiryToQuotation,
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  updateQuotationStatus,
  deleteQuotation,
  convertQuotationToOrder,
  getOrders,
  getOrderById,
  createOrder,
  updateOrder,
  updateOrderStatus,
  deleteOrder,
  convertOrderToInvoice,
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  issueDraftInvoice,
  deleteInvoice,
  recordInvoicePayment,
  getInvoicePayments,
  getReturns,
  getReturnById,
  createReturn,
  deleteReturn,
};
