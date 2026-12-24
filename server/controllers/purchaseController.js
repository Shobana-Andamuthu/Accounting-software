const PurchaseRequisition = require('../models/PurchaseRequisition');
const PurchaseRfq = require('../models/PurchaseRfq');
const PurchaseOrder = require('../models/PurchaseOrder');
const PurchaseGrn = require('../models/PurchaseGrn');
const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Company = require('../models/Company');
const BankMaster = require('../models/BankMaster');
const { successResponse, errorResponse } = require('../utils/response');
const {
  round2,
  generateNextDocNumber,
  adjustBankBalance,
  computePurchaseItemsAndTotals,
  resolveSupplierSnapshot,
  applyPurchaseStockMovement,
  adjustSupplierOutstanding,
} = require('../services/purchaseCalculator');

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

const toPlain = (d) => (d && typeof d.toObject === 'function' ? d.toObject() : d);

const normalizeBillDisplayStatus = (bill) => {
  if (!bill) return 'Unpaid';
  const bal = Number(bill.balanceAmount ?? bill.grandTotal ?? 0);
  const paid = Number(bill.paidAmount || 0);
  if (bal <= 0 || String(bill.paymentStatus || '').toLowerCase() === 'paid') return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Unpaid';
};

const serializePurchaseDoc = (raw) => {
  const d = toPlain(raw);
  if (!d) return d;
  if (d.purchaseType === 'bill') {
    d.displayStatus = normalizeBillDisplayStatus(d);
  } else if (d.purchaseType === 'debit_note') {
    d.displayStatus = d.refundStatus || 'Credited';
  }
  return d;
};

// ── Shared Lookups for Purchase Workflow ──────────────────────────────────────

const getPurchaseLookups = async (req, res, next) => {
  try {
    const [suppliersRaw, productsRaw, companiesRaw, banksRaw, openPos, confirmedGrns, billsRaw, debitNotesRaw] = await Promise.all([
      Supplier.find({})
        .select('supplierCode name phone email gstin billingAddress address paymentTerms paymentTermsDays outstandingBalance isActive')
        .sort({ isActive: -1, name: 1 })
        .lean(),
      Product.find({ isActive: { $ne: false } })
        .select('sku name itemType type category hsnSacCode hsnSac unit purchasePrice buyingPrice sellingPrice gstRate currentStock')
        .sort({ name: 1 })
        .lean(),
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name businessName tradeName registrationNumber gstin pan tan phone email address billingAddress shippingAddress logo taxConfig numberFormat isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      BankMaster.find({ isActive: { $ne: false } })
        .select('accountName accountKind accountType bankName accountNumber ifscCode currentBalance isDefault')
        .sort({ isDefault: -1, accountName: 1 })
        .lean(),
      PurchaseOrder.find({ status: { $in: ['Approved', 'Sent', 'Partially Received'] } })
        .select('poNumber supplier supplierName poDate items isInterstate company')
        .sort({ poDate: -1 })
        .lean(),
      PurchaseGrn.find({ status: 'Confirmed', convertedBillId: null })
        .select('grnNumber poNumber purchaseOrder supplier supplierName grnDate items grandTotal isInterstate company')
        .sort({ grnDate: -1 })
        .lean(),
      Purchase.find({ purchaseType: 'bill' })
        .select('billNumber vendorInvoiceNo supplier supplierName billDate grandTotal paidAmount balanceAmount items isInterstate company')
        .sort({ billDate: -1 })
        .limit(100)
        .lean(),
      Purchase.find({ purchaseType: 'debit_note', originalPurchase: { $ne: null } })
        .select('originalPurchase items')
        .lean(),
    ]);

    const returnedByBillItem = new Map();
    for (const dn of debitNotesRaw) {
      const billKey = String(dn.originalPurchase);
      for (const it of dn.items || []) {
        const key = `${billKey}::${String(it.product || it.name)}`;
        returnedByBillItem.set(key, round2((returnedByBillItem.get(key) || 0) + Number(it.quantity || 0)));
      }
    }

    const bills = billsRaw.map((b) => {
      const items = (b.items || []).map((it) => {
        const key = `${String(b._id)}::${String(it.product || it.name)}`;
        const returnedQuantity = returnedByBillItem.get(key) || 0;
        const remainingQuantity = round2(Math.max(0, Number(it.quantity || 0) - returnedQuantity));
        return {
          ...it,
          returnedQuantity,
          remainingQuantity,
        };
      });
      const remainingReturnableQty = round2(items.reduce((sum, it) => sum + it.remainingQuantity, 0));
      return {
        ...b,
        items,
        remainingReturnableQty,
      };
    });

    const suppliers = suppliersRaw.map((s) => ({
      ...s,
      supplierCode: s.supplierCode || `SUP-${String(s._id).slice(-4).toUpperCase()}`,
      isActive: s.isActive !== false,
    }));

    const products = productsRaw.map((p) => ({
      ...p,
      itemType: p.itemType || (p.type === 'service' ? 'service' : 'goods'),
      hsnSac: p.hsnSacCode || p.hsnSac || '',
      purchasePrice: Number(p.purchasePrice ?? p.buyingPrice ?? 0),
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

    return successResponse(res, 200, 'Purchase lookups retrieved successfully.', {
      suppliers,
      products,
      companies,
      banks,
      openPos,
      confirmedGrns,
      bills,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Purchase Requisition Management ────────────────────────────────────────

const getRequisitions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.priority && req.query.priority !== 'all') filter.priority = req.query.priority;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ prNumber: rx }, { department: rx }, { requestedByName: rx }, { notes: rx }];
    }

    const [records, total, allCount, approvedCount, valAgg] = await Promise.all([
      PurchaseRequisition.find(filter)
        .sort(buildSort(req.query, 'prDate', 'prNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'preferredSupplier', select: 'name supplierCode' },
          { path: 'company', select: 'name businessName companyCode' },
        ]),
      PurchaseRequisition.countDocuments(filter),
      PurchaseRequisition.countDocuments({}),
      PurchaseRequisition.countDocuments({ status: 'Approved' }),
      PurchaseRequisition.aggregate([{ $group: { _id: null, total: { $sum: '$grandTotal' } } }]),
    ]);

    return successResponse(res, 200, 'Purchase requisitions retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allCount, approved: approvedCount, estimatedValue: round2(valAgg[0]?.total || 0) },
    });
  } catch (error) {
    next(error);
  }
};

const getRequisitionById = async (req, res, next) => {
  try {
    const record = await PurchaseRequisition.findById(req.params.id).populate([
      { path: 'preferredSupplier', select: 'name supplierCode phone gstin' },
      { path: 'company', select: 'name businessName companyCode gstin' },
    ]);
    if (!record) return errorResponse(res, 404, 'Purchase requisition not found.');
    return successResponse(res, 200, 'Purchase requisition retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createRequisition = async (req, res, next) => {
  try {
    const calc = await computePurchaseItemsAndTotals(req.body.items, false, true);
    const prNumber = await generateNextDocNumber(PurchaseRequisition, 'prNumber', 'PR-2627-');

    const record = await PurchaseRequisition.create({
      prNumber,
      requestedByName: req.body.requestedByName || req.user?.name || 'Requester',
      department: req.body.department || 'Operations',
      company: req.body.company || null,
      preferredSupplier: req.body.preferredSupplier || null,
      prDate: req.body.prDate || new Date(),
      requiredByDate: req.body.requiredByDate || null,
      priority: req.body.priority || 'Medium',
      status: req.body.status || 'Submitted',
      items: calc.items,
      subtotal: calc.subtotal,
      totalDiscount: calc.totalDiscount,
      totalTax: calc.totalTax,
      grandTotal: calc.grandTotal,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, `Purchase requisition ${prNumber} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateRequisition = async (req, res, next) => {
  try {
    const existing = await PurchaseRequisition.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Purchase requisition not found.');
    if (existing.convertedRfqId) {
      return errorResponse(res, 409, 'Requisitions converted to an RFQ cannot be modified.');
    }

    const updates = {};
    if (req.body.items !== undefined) {
      const calc = await computePurchaseItemsAndTotals(req.body.items, false, true);
      Object.assign(updates, {
        items: calc.items,
        subtotal: calc.subtotal,
        totalDiscount: calc.totalDiscount,
        totalTax: calc.totalTax,
        grandTotal: calc.grandTotal,
      });
    }

    for (const f of ['requestedByName', 'department', 'company', 'preferredSupplier', 'prDate', 'requiredByDate', 'priority', 'status', 'notes']) {
      if (req.body[f] !== undefined) {
        updates[f] = ['company', 'preferredSupplier'].includes(f) && req.body[f] === '' ? null : req.body[f];
      }
    }

    const record = await PurchaseRequisition.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Purchase requisition updated.', { record });
  } catch (error) {
    next(error);
  }
};

const updateRequisitionStatus = async (req, res, next) => {
  try {
    const status = req.body.status;
    if (!['Draft', 'Submitted', 'Approved', 'Rejected'].includes(status)) {
      return errorResponse(res, 400, 'Status must be Draft, Submitted, Approved, or Rejected.');
    }
    const existing = await PurchaseRequisition.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Purchase requisition not found.');
    if (existing.convertedRfqId) {
      return errorResponse(res, 409, 'Requisition already converted to an RFQ.');
    }

    existing.status = status;
    await existing.save();
    return successResponse(res, 200, `Requisition marked as ${status}.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteRequisition = async (req, res, next) => {
  try {
    const existing = await PurchaseRequisition.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Purchase requisition not found.');
    if (existing.convertedRfqId) {
      return errorResponse(res, 409, `Cannot delete requisition converted to RFQ ${existing.convertedRfqNumber}.`);
    }
    await PurchaseRequisition.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Purchase requisition deleted.');
  } catch (error) {
    next(error);
  }
};

const convertRequisitionToRfq = async (req, res, next) => {
  try {
    const pr = await PurchaseRequisition.findById(req.params.id);
    if (!pr) return errorResponse(res, 404, 'Purchase requisition not found.');
    if (pr.convertedRfqId) {
      return errorResponse(res, 409, `Requisition already converted to RFQ ${pr.convertedRfqNumber}.`);
    }
    if (pr.status === 'Rejected') {
      return errorResponse(res, 409, 'Cannot convert a Rejected requisition into an RFQ.');
    }
    if (pr.status !== 'Approved') {
      return errorResponse(res, 409, `Requisition must be Approved before converting to an RFQ (current: ${pr.status}).`);
    }

    const rfqNumber = await generateNextDocNumber(PurchaseRfq, 'rfqNumber', 'RFQ-2627-');
    const invitedSuppliers =
      Array.isArray(req.body?.invitedSuppliers) && req.body.invitedSuppliers.length > 0
        ? req.body.invitedSuppliers
        : pr.preferredSupplier
        ? [pr.preferredSupplier]
        : [];

    const rfq = await PurchaseRfq.create({
      rfqNumber,
      title: `RFQ for ${pr.prNumber} (${pr.department})`,
      company: pr.company || null,
      rfqDate: new Date(),
      dueDate: pr.requiredByDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: invitedSuppliers.length > 0 ? 'Sent' : 'Draft',
      linkedPrId: pr._id,
      linkedPrNumber: pr.prNumber,
      invitedSuppliers,
      items: pr.items.map((i) => ({
        product: i.product,
        name: i.name,
        sku: i.sku,
        hsnSac: i.hsnSac,
        quantity: i.quantity,
        unit: i.unit,
        rate: i.rate,
        discountPct: i.discountPct,
        gstRate: i.gstRate,
        total: i.total,
      })),
      subtotal: pr.subtotal,
      totalDiscount: pr.totalDiscount,
      totalTax: pr.totalTax,
      grandTotal: pr.grandTotal,
      notes: pr.notes || '',
      createdBy: req.user._id,
    });

    pr.status = 'Converted';
    pr.convertedRfqId = rfq._id;
    pr.convertedRfqNumber = rfq.rfqNumber;
    await pr.save();

    return successResponse(res, 201, `Converted Requisition to RFQ ${rfq.rfqNumber}.`, { record: rfq, requisition: pr });
  } catch (error) {
    next(error);
  }
};

// ── 2. RFQ & Supplier Quotation Comparison Management ─────────────────────────

const getRfqs = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ rfqNumber: rx }, { title: rx }, { linkedPrNumber: rx }, { selectedSupplierName: rx }];
    }

    const [records, total, allCount, awardedCount, awaitingCount] = await Promise.all([
      PurchaseRfq.find(filter)
        .sort(buildSort(req.query, 'rfqDate', 'rfqNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'invitedSuppliers', select: 'name supplierCode' },
          { path: 'selectedSupplier', select: 'name supplierCode' },
          { path: 'company', select: 'name businessName companyCode' },
        ]),
      PurchaseRfq.countDocuments(filter),
      PurchaseRfq.countDocuments({}),
      PurchaseRfq.countDocuments({ status: 'Awarded' }),
      PurchaseRfq.countDocuments({ status: { $in: ['Sent', 'Responses Received'] } }),
    ]);

    return successResponse(res, 200, 'RFQs retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allCount, awaitingQuotes: awaitingCount, awarded: awardedCount },
    });
  } catch (error) {
    next(error);
  }
};

const getRfqById = async (req, res, next) => {
  try {
    const record = await PurchaseRfq.findById(req.params.id).populate([
      { path: 'invitedSuppliers', select: 'name supplierCode phone gstin' },
      { path: 'selectedSupplier', select: 'name supplierCode phone gstin' },
      { path: 'company', select: 'name businessName companyCode' },
    ]);
    if (!record) return errorResponse(res, 404, 'RFQ not found.');
    return successResponse(res, 200, 'RFQ retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createRfq = async (req, res, next) => {
  try {
    const calc = await computePurchaseItemsAndTotals(req.body.items, false, true);
    const rfqNumber = await generateNextDocNumber(PurchaseRfq, 'rfqNumber', 'RFQ-2627-');

    const record = await PurchaseRfq.create({
      rfqNumber,
      title: req.body.title || `Vendor Quotation Request`,
      company: req.body.company || null,
      rfqDate: req.body.rfqDate || new Date(),
      dueDate: req.body.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      status: req.body.status || 'Draft',
      invitedSuppliers: req.body.invitedSuppliers || [],
      items: calc.items,
      subtotal: calc.subtotal,
      totalDiscount: calc.totalDiscount,
      totalTax: calc.totalTax,
      grandTotal: calc.grandTotal,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, `RFQ ${rfqNumber} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateRfq = async (req, res, next) => {
  try {
    const existing = await PurchaseRfq.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'RFQ not found.');
    if (existing.convertedPoId) {
      return errorResponse(res, 409, 'RFQs converted to a Purchase Order cannot be modified.');
    }

    const updates = {};
    if (req.body.items !== undefined) {
      const calc = await computePurchaseItemsAndTotals(req.body.items, false, true);
      Object.assign(updates, {
        items: calc.items,
        subtotal: calc.subtotal,
        totalDiscount: calc.totalDiscount,
        totalTax: calc.totalTax,
        grandTotal: calc.grandTotal,
      });
    }
    for (const f of ['title', 'company', 'rfqDate', 'dueDate', 'status', 'invitedSuppliers', 'notes']) {
      if (req.body[f] !== undefined) updates[f] = f === 'company' && req.body[f] === '' ? null : req.body[f];
    }

    const record = await PurchaseRfq.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'RFQ updated.', { record });
  } catch (error) {
    next(error);
  }
};

const deleteRfq = async (req, res, next) => {
  try {
    const existing = await PurchaseRfq.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'RFQ not found.');
    if (existing.convertedPoId) {
      return errorResponse(res, 409, `Cannot delete RFQ linked to Purchase Order ${existing.convertedPoNumber}.`);
    }
    if (existing.linkedPrId) {
      await PurchaseRequisition.findByIdAndUpdate(existing.linkedPrId, {
        convertedRfqId: null,
        convertedRfqNumber: '',
        status: 'Approved',
      });
    }
    await PurchaseRfq.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'RFQ deleted.');
  } catch (error) {
    next(error);
  }
};

const sendRfq = async (req, res, next) => {
  try {
    const rfq = await PurchaseRfq.findById(req.params.id);
    if (!rfq) return errorResponse(res, 404, 'RFQ not found.');
    if (rfq.convertedPoId) return errorResponse(res, 409, 'RFQ already awarded and converted.');
    rfq.status = 'Sent';
    await rfq.save();
    return successResponse(res, 200, `RFQ ${rfq.rfqNumber} marked as Sent to suppliers.`, { record: rfq });
  } catch (error) {
    next(error);
  }
};

const addSupplierQuote = async (req, res, next) => {
  try {
    const rfq = await PurchaseRfq.findById(req.params.id);
    if (!rfq) return errorResponse(res, 404, 'RFQ not found.');
    if (rfq.convertedPoId) return errorResponse(res, 409, 'Cannot add quotations after PO conversion.');

    const supSnap = await resolveSupplierSnapshot(req.body.supplier);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computePurchaseItemsAndTotals(req.body.items, isInterstate, true);

    const newQuote = {
      supplier: supSnap.supplier,
      supplierName: supSnap.supplierName,
      supplierGstin: supSnap.supplierGstin,
      quoteReference: req.body.quoteReference || '',
      quoteDate: req.body.quoteDate || new Date(),
      deliveryDays: Number(req.body.deliveryDays ?? 7),
      qualityRating: Math.min(5, Math.max(1, Number(req.body.qualityRating ?? 4))),
      paymentTerms: req.body.paymentTerms || supSnap.paymentTerms,
      isInterstate,
      ...calc,
      isSelected: false,
      notes: req.body.notes || '',
    };

    // Replace existing quote from same supplier cleanly if already recorded, else append
    const existingIdx = rfq.quotations.findIndex((q) => String(q.supplier) === String(supSnap.supplier));
    if (existingIdx >= 0) {
      const wasSelected = rfq.quotations[existingIdx].isSelected;
      rfq.quotations[existingIdx] = { ...newQuote, isSelected: wasSelected };
    } else {
      rfq.quotations.push(newQuote);
    }

    if (!rfq.invitedSuppliers.some((s) => String(s) === String(supSnap.supplier))) {
      rfq.invitedSuppliers.push(supSnap.supplier);
    }
    if (['Draft', 'Sent'].includes(rfq.status)) {
      rfq.status = 'Responses Received';
    }
    await rfq.save();

    return successResponse(res, 201, `Recorded quotation from ${supSnap.supplierName}.`, { record: rfq });
  } catch (error) {
    next(error);
  }
};

const selectWinningQuote = async (req, res, next) => {
  try {
    const rfq = await PurchaseRfq.findById(req.params.id);
    if (!rfq) return errorResponse(res, 404, 'RFQ not found.');
    if (rfq.convertedPoId) return errorResponse(res, 409, 'RFQ already converted to Purchase Order.');

    const target = rfq.quotations.id(req.params.quoteId);
    if (!target) return errorResponse(res, 404, 'Supplier quotation not found in this RFQ.');

    rfq.quotations.forEach((q) => {
      q.isSelected = String(q._id) === String(req.params.quoteId);
    });
    rfq.selectedSupplier = target.supplier;
    rfq.selectedSupplierName = target.supplierName;
    rfq.selectedQuotationId = target._id;
    rfq.status = 'Awarded';
    rfq.grandTotal = target.grandTotal;
    rfq.subtotal = target.subtotal;
    rfq.totalDiscount = target.totalDiscount;
    rfq.totalTax = target.totalTax;
    await rfq.save();

    return successResponse(res, 200, `Selected ${target.supplierName} (${target.grandTotal}) as winning supplier.`, {
      record: rfq,
    });
  } catch (error) {
    next(error);
  }
};

const convertRfqToPo = async (req, res, next) => {
  try {
    const rfq = await PurchaseRfq.findById(req.params.id);
    if (!rfq) return errorResponse(res, 404, 'RFQ not found.');
    if (rfq.convertedPoId) {
      return errorResponse(res, 409, `RFQ already converted to Purchase Order ${rfq.convertedPoNumber}.`);
    }

    const winner =
      rfq.quotations.find((q) => q.isSelected || String(q._id) === String(rfq.selectedQuotationId)) || null;
    if (!winner) {
      return errorResponse(res, 409, 'Select the best supplier quotation before converting RFQ to Purchase Order.');
    }

    const supSnap = await resolveSupplierSnapshot(winner.supplier);
    const poNumber = await generateNextDocNumber(PurchaseOrder, 'poNumber', 'PO-2627-');

    const po = await PurchaseOrder.create({
      poNumber,
      ...supSnap,
      company: rfq.company || null,
      poDate: new Date(),
      expectedDeliveryDate: new Date(Date.now() + Number(winner.deliveryDays || 7) * 24 * 60 * 60 * 1000),
      paymentTerms: winner.paymentTerms || supSnap.paymentTerms,
      status: 'Approved',
      approvedBy: req.user._id,
      approvedAt: new Date(),
      isInterstate: Boolean(winner.isInterstate),
      items: winner.items.map((i) => ({
        product: i.product,
        name: i.name,
        sku: i.sku,
        hsnSac: i.hsnSac,
        quantity: i.quantity,
        receivedQuantity: 0,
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
      })),
      subtotal: winner.subtotal,
      totalDiscount: winner.totalDiscount,
      cgstTotal: winner.cgstTotal,
      sgstTotal: winner.sgstTotal,
      igstTotal: winner.igstTotal,
      totalTax: winner.totalTax,
      roundOff: winner.roundOff,
      grandTotal: winner.grandTotal,
      linkedPrId: rfq.linkedPrId || null,
      linkedPrNumber: rfq.linkedPrNumber || '',
      linkedRfqId: rfq._id,
      linkedRfqNumber: rfq.rfqNumber,
      notes: winner.notes || rfq.notes || '',
      createdBy: req.user._id,
    });

    rfq.convertedPoId = po._id;
    rfq.convertedPoNumber = po.poNumber;
    rfq.status = 'Awarded';
    await rfq.save();

    return successResponse(res, 201, `Generated Purchase Order ${po.poNumber} for ${supSnap.supplierName}.`, {
      record: po,
      rfq,
    });
  } catch (error) {
    next(error);
  }
};

// ── 3. Purchase Order Management ──────────────────────────────────────────────

const getPurchaseOrders = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ poNumber: rx }, { supplierName: rx }, { linkedRfqNumber: rx }];
    }

    const [records, total, allPos] = await Promise.all([
      PurchaseOrder.find(filter)
        .sort(buildSort(req.query, 'poDate', 'poNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'supplier', select: 'name supplierCode phone gstin' },
          { path: 'company', select: 'name businessName companyCode' },
        ]),
      PurchaseOrder.countDocuments(filter),
      PurchaseOrder.find({}).select('status grandTotal').lean(),
    ]);

    let pendingReceipt = 0;
    let totalValue = 0;
    for (const o of allPos) {
      if (['Approved', 'Sent', 'Partially Received'].includes(o.status)) pendingReceipt += 1;
      if (o.status !== 'Cancelled') totalValue += Number(o.grandTotal || 0);
    }

    return successResponse(res, 200, 'Purchase orders retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allPos.length, pendingReceipt, totalValue: round2(totalValue) },
    });
  } catch (error) {
    next(error);
  }
};

const getPurchaseOrderById = async (req, res, next) => {
  try {
    const record = await PurchaseOrder.findById(req.params.id).populate([
      { path: 'supplier', select: 'name supplierCode phone email gstin billingAddress' },
      { path: 'company', select: 'name businessName gstin pan phone email address' },
    ]);
    if (!record) return errorResponse(res, 404, 'Purchase order not found.');
    return successResponse(res, 200, 'Purchase order retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createPurchaseOrder = async (req, res, next) => {
  try {
    const supSnap = await resolveSupplierSnapshot(req.body.supplier);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computePurchaseItemsAndTotals(req.body.items, isInterstate, true);
    const poNumber = await generateNextDocNumber(PurchaseOrder, 'poNumber', 'PO-2627-');
    const status = req.body.status || 'Draft';

    const record = await PurchaseOrder.create({
      poNumber,
      ...supSnap,
      company: req.body.company || null,
      poDate: req.body.poDate || new Date(),
      expectedDeliveryDate: req.body.expectedDeliveryDate || null,
      paymentTerms: req.body.paymentTerms || supSnap.paymentTerms,
      status,
      isInterstate,
      items: calc.items.map((i) => ({ ...i, receivedQuantity: 0 })),
      subtotal: calc.subtotal,
      totalDiscount: calc.totalDiscount,
      cgstTotal: calc.cgstTotal,
      sgstTotal: calc.sgstTotal,
      igstTotal: calc.igstTotal,
      totalTax: calc.totalTax,
      roundOff: calc.roundOff,
      grandTotal: calc.grandTotal,
      approvedBy: status === 'Approved' ? req.user._id : null,
      approvedAt: status === 'Approved' ? new Date() : null,
      notes: req.body.notes || '',
      termsConditions: req.body.termsConditions || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, `Purchase order ${poNumber} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updatePurchaseOrder = async (req, res, next) => {
  try {
    const existing = await PurchaseOrder.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Purchase order not found.');
    if (['Partially Received', 'Completed'].includes(existing.status) || existing.grnNumbers.length > 0) {
      return errorResponse(res, 409, 'Orders with goods receipts cannot be modified.');
    }

    const updates = {};
    if (req.body.supplier) Object.assign(updates, await resolveSupplierSnapshot(req.body.supplier));
    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      const calc = await computePurchaseItemsAndTotals(req.body.items, isInterstate, true);
      Object.assign(updates, {
        ...calc,
        items: calc.items.map((i) => ({ ...i, receivedQuantity: 0 })),
      });
    }
    for (const f of ['company', 'poDate', 'expectedDeliveryDate', 'paymentTerms', 'status', 'isInterstate', 'notes', 'termsConditions']) {
      if (req.body[f] !== undefined) updates[f] = f === 'company' && req.body[f] === '' ? null : req.body[f];
    }

    const record = await PurchaseOrder.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Purchase order updated.', { record });
  } catch (error) {
    next(error);
  }
};

const updatePurchaseOrderStatus = async (req, res, next) => {
  try {
    const nextStatus = req.body.status;
    if (!['Draft', 'Pending Approval', 'Approved', 'Sent', 'Cancelled'].includes(nextStatus)) {
      return errorResponse(res, 400, 'Invalid manual PO status transition.');
    }
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return errorResponse(res, 404, 'Purchase order not found.');
    if (['Partially Received', 'Completed'].includes(po.status)) {
      return errorResponse(res, 409, `PO status "${po.status}" is locked by GRN receipts.`);
    }

    po.status = nextStatus;
    if (nextStatus === 'Approved' && !po.approvedAt) {
      po.approvedBy = req.user._id;
      po.approvedAt = new Date();
    }
    await po.save();
    return successResponse(res, 200, `Purchase order ${po.poNumber} marked as ${nextStatus}.`, { record: po });
  } catch (error) {
    next(error);
  }
};

const deletePurchaseOrder = async (req, res, next) => {
  try {
    const existing = await PurchaseOrder.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Purchase order not found.');
    if (existing.grnNumbers.length > 0 || ['Partially Received', 'Completed'].includes(existing.status)) {
      return errorResponse(res, 409, 'Cannot delete a Purchase Order linked to GRNs.');
    }
    if (existing.linkedRfqId) {
      await PurchaseRfq.findByIdAndUpdate(existing.linkedRfqId, {
        convertedPoId: null,
        convertedPoNumber: '',
      });
    }
    await PurchaseOrder.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Purchase order deleted.');
  } catch (error) {
    next(error);
  }
};

// ── 4. GRN (Goods Receipt Note) & Inventory Stock Integration ─────────────────

const getGrns = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ grnNumber: rx }, { poNumber: rx }, { supplierName: rx }, { deliveryNoteNo: rx }];
    }

    const [records, total, allGrns] = await Promise.all([
      PurchaseGrn.find(filter)
        .sort(buildSort(req.query, 'grnDate', 'grnNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'purchaseOrder', select: 'poNumber status' },
          { path: 'supplier', select: 'name supplierCode' },
        ]),
      PurchaseGrn.countDocuments(filter),
      PurchaseGrn.find({}).select('status grandTotal convertedBillId').lean(),
    ]);

    let confirmed = 0;
    let pendingBill = 0;
    let totalValue = 0;
    for (const g of allGrns) {
      if (g.status === 'Confirmed') {
        confirmed += 1;
        if (!g.convertedBillId) pendingBill += 1;
      }
      totalValue += Number(g.grandTotal || 0);
    }

    return successResponse(res, 200, 'GRNs retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allGrns.length, confirmed, pendingBill, totalValue: round2(totalValue) },
    });
  } catch (error) {
    next(error);
  }
};

const getGrnById = async (req, res, next) => {
  try {
    const record = await PurchaseGrn.findById(req.params.id).populate([
      { path: 'purchaseOrder', select: 'poNumber poDate status items' },
      { path: 'supplier', select: 'name supplierCode phone gstin billingAddress' },
      { path: 'company', select: 'name businessName gstin address phone' },
    ]);
    if (!record) return errorResponse(res, 404, 'GRN not found.');
    return successResponse(res, 200, 'GRN retrieved successfully.', { record });
  } catch (error) {
    next(error);
  }
};

const createGrn = async (req, res, next) => {
  try {
    const po = await PurchaseOrder.findById(req.body.purchaseOrder);
    if (!po) return errorResponse(res, 404, 'Purchase Order not found.');
    if (['Draft', 'Pending Approval', 'Cancelled', 'Completed'].includes(po.status)) {
      return errorResponse(res, 409, `Cannot receive goods against a "${po.status}" Purchase Order.`);
    }

    const poItemMap = new Map(po.items.map((it) => [String(it._id), it]));
    const validatedItems = [];

    for (const raw of req.body.items || []) {
      const poItem = raw.poItemId
        ? poItemMap.get(String(raw.poItemId))
        : po.items.find((i) => String(i.product || i.name) === String(raw.product || raw.name));

      const qty = Number(raw.quantity || 0);
      if (qty <= 0) continue;

      if (poItem) {
        const remaining = round2(Number(poItem.quantity) - Number(poItem.receivedQuantity || 0));
        if (qty > remaining + 0.0001) {
          return errorResponse(
            res,
            400,
            `Received quantity (${qty}) for "${poItem.name}" exceeds pending PO quantity (${remaining}).`
          );
        }
        validatedItems.push({
          poItemId: poItem._id,
          product: poItem.product,
          name: poItem.name,
          sku: poItem.sku,
          hsnSac: poItem.hsnSac,
          unit: poItem.unit,
          orderedQuantity: poItem.quantity,
          previouslyReceivedQty: poItem.receivedQuantity || 0,
          quantity: qty,
          rejectedQuantity: Number(raw.rejectedQuantity || 0),
          rate: raw.rate !== undefined ? Number(raw.rate) : poItem.rate,
          discountPct: raw.discountPct !== undefined ? Number(raw.discountPct) : poItem.discountPct,
          gstRate: raw.gstRate !== undefined ? Number(raw.gstRate) : poItem.gstRate,
        });
      } else {
        return errorResponse(res, 400, `Item "${raw.name || raw.product}" is not part of Purchase Order ${po.poNumber}.`);
      }
    }

    if (validatedItems.length === 0) {
      return errorResponse(res, 400, 'Enter a positive received quantity for at least one ordered item.');
    }

    const calc = await computePurchaseItemsAndTotals(validatedItems, po.isInterstate, true);
    const grnNumber = await generateNextDocNumber(PurchaseGrn, 'grnNumber', 'GRN-2627-');

    const record = await PurchaseGrn.create({
      grnNumber,
      purchaseOrder: po._id,
      poNumber: po.poNumber,
      supplier: po.supplier,
      supplierName: po.supplierName,
      company: req.body.company || po.company || null,
      grnDate: req.body.grnDate || new Date(),
      deliveryNoteNo: req.body.deliveryNoteNo || '',
      vehicleNumber: req.body.vehicleNumber || '',
      warehouseLocation: req.body.warehouseLocation || 'Main Warehouse',
      status: 'Draft',
      isInterstate: po.isInterstate,
      ...calc,
      stockUpdated: false,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    if (req.body.confirmImmediately) {
      return await confirmGrnInternal(record, po, req, res, 201);
    }

    return successResponse(res, 201, `GRN ${grnNumber} created as Draft.`, { record });
  } catch (error) {
    next(error);
  }
};

const confirmGrnInternal = async (grn, po, req, res, statusCode = 200) => {
  if (grn.status === 'Confirmed' || grn.stockUpdated) {
    return errorResponse(res, 409, `GRN ${grn.grnNumber} is already confirmed and stock updated.`);
  }

  // Re-verify remaining quantities before confirming
  for (const gItem of grn.items) {
    const poItem =
      (gItem.poItemId && po.items.id(gItem.poItemId)) ||
      po.items.find((i) => String(i.product || i.name) === String(gItem.product || gItem.name));
    if (poItem) {
      const remaining = round2(Number(poItem.quantity) - Number(poItem.receivedQuantity || 0));
      if (Number(gItem.quantity) > remaining + 0.0001) {
        return errorResponse(
          res,
          409,
          `Cannot confirm GRN: quantity (${gItem.quantity}) for "${gItem.name}" exceeds remaining PO qty (${remaining}).`
        );
      }
    }
  }

  // Increment PO received quantities
  for (const gItem of grn.items) {
    const poItem =
      (gItem.poItemId && po.items.id(gItem.poItemId)) ||
      po.items.find((i) => String(i.product || i.name) === String(gItem.product || gItem.name));
    if (poItem) {
      poItem.receivedQuantity = round2(Number(poItem.receivedQuantity || 0) + Number(gItem.quantity));
    }
  }

  const allComplete = po.items.every((i) => Number(i.receivedQuantity || 0) >= Number(i.quantity) - 0.0001);
  po.status = allComplete ? 'Completed' : 'Partially Received';
  if (!po.grnNumbers.includes(grn.grnNumber)) {
    po.grnNumbers.push(grn.grnNumber);
  }
  await po.save();

  // Update Product inventory stock + create StockMovement log
  await applyPurchaseStockMovement({
    items: grn.items,
    direction: 1,
    voucherType: 'grn',
    voucherId: grn._id,
    voucherNumber: grn.grnNumber,
    location: grn.warehouseLocation || 'Main Warehouse',
    notes: `Goods received against ${po.poNumber}`,
    userId: req.user._id,
  });

  grn.status = 'Confirmed';
  grn.stockUpdated = true;
  grn.confirmedBy = req.user._id;
  grn.confirmedAt = new Date();
  await grn.save();

  return successResponse(
    res,
    statusCode,
    `GRN ${grn.grnNumber} confirmed. Inventory stock updated and PO marked ${po.status}.`,
    { record: grn, order: po }
  );
};

const confirmGrn = async (req, res, next) => {
  try {
    const grn = await PurchaseGrn.findById(req.params.id);
    if (!grn) return errorResponse(res, 404, 'GRN not found.');
    const po = await PurchaseOrder.findById(grn.purchaseOrder);
    if (!po) return errorResponse(res, 404, 'Linked Purchase Order not found.');
    return await confirmGrnInternal(grn, po, req, res, 200);
  } catch (error) {
    next(error);
  }
};

const deleteGrn = async (req, res, next) => {
  try {
    const existing = await PurchaseGrn.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'GRN not found.');
    if (existing.status === 'Confirmed' || existing.stockUpdated || existing.convertedBillId) {
      return errorResponse(res, 409, 'Confirmed GRNs with posted stock entries cannot be deleted.');
    }
    await PurchaseGrn.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Draft GRN deleted.');
  } catch (error) {
    next(error);
  }
};

const convertGrnToBill = async (req, res, next) => {
  try {
    const grn = await PurchaseGrn.findById(req.params.id);
    if (!grn) return errorResponse(res, 404, 'GRN not found.');
    if (grn.status !== 'Confirmed') {
      return errorResponse(res, 409, 'Confirm GRN receipt before generating a Purchase Bill.');
    }
    if (grn.convertedBillId) {
      return errorResponse(res, 409, `GRN already billed as ${grn.convertedBillNumber}.`);
    }

    const supSnap = await resolveSupplierSnapshot(grn.supplier);
    const billNumber = await generateNextDocNumber(Purchase, 'billNumber', 'BILL-2627-', { purchaseType: 'bill' });
    const itemsClean = grn.items.map((i) => ({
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

    const bill = await Purchase.create({
      purchaseType: 'bill',
      billNumber,
      vendorInvoiceNo: req.body?.vendorInvoiceNo || grn.deliveryNoteNo || '',
      ...supSnap,
      company: grn.company || null,
      billDate: req.body?.billDate || new Date(),
      dueDate: req.body?.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isInterstate: grn.isInterstate,
      items: itemsClean,
      subtotal: grn.subtotal,
      totalDiscount: grn.totalDiscount,
      cgstTotal: grn.cgstTotal,
      sgstTotal: grn.sgstTotal,
      igstTotal: grn.igstTotal,
      totalTax: grn.totalTax,
      roundOff: grn.roundOff,
      grandTotal: grn.grandTotal,
      paidAmount: 0,
      balanceAmount: grn.grandTotal,
      paymentStatus: 'unpaid',
      status: 'received',
      linkedPoId: grn.purchaseOrder,
      linkedPoNumber: grn.poNumber,
      linkedGrnId: grn._id,
      linkedGrnNumber: grn.grnNumber,
      poVerified: true,
      grnVerified: true,
      notes: grn.notes || `Billed from ${grn.grnNumber} (${grn.poNumber})`,
      createdBy: req.user._id,
    });

    await adjustSupplierOutstanding(grn.supplier, grn.grandTotal);

    grn.convertedBillId = bill._id;
    grn.convertedBillNumber = bill.billNumber;
    await grn.save();

    return successResponse(res, 201, `Purchase Bill ${bill.billNumber} generated from ${grn.grnNumber}.`, {
      record: serializePurchaseDoc(bill),
      grn,
    });
  } catch (error) {
    next(error);
  }
};

// ── 5. Purchase Bill & Supplier Payment Management ────────────────────────────

const getBills = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = { purchaseType: 'bill' };

    const st = req.query.status;
    if (st && st !== 'all') {
      if (st === 'Paid') filter.balanceAmount = { $lte: 0 };
      else if (st === 'Partially Paid') {
        filter.paidAmount = { $gt: 0 };
        filter.balanceAmount = { $gt: 0 };
      } else if (st === 'Unpaid') {
        filter.paidAmount = { $lte: 0 };
        filter.balanceAmount = { $gt: 0 };
      }
    }

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ billNumber: rx }, { vendorInvoiceNo: rx }, { supplierName: rx }, { linkedPoNumber: rx }, { linkedGrnNumber: rx }];
    }

    const [recordsRaw, total, allBills] = await Promise.all([
      Purchase.find(filter)
        .sort(buildSort(req.query, 'billDate', 'billNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'supplier', select: 'name supplierCode phone gstin' },
          { path: 'company', select: 'name businessName gstin' },
        ]),
      Purchase.countDocuments(filter),
      Purchase.find({ purchaseType: 'bill' }).select('grandTotal paidAmount balanceAmount').lean(),
    ]);

    let totalBilled = 0;
    let totalPaid = 0;
    let totalPayable = 0;
    for (const b of allBills) {
      totalBilled += Number(b.grandTotal || 0);
      totalPaid += Number(b.paidAmount || 0);
      totalPayable += Math.max(0, Number(b.balanceAmount || 0));
    }

    return successResponse(res, 200, 'Purchase bills retrieved successfully.', {
      records: recordsRaw.map(serializePurchaseDoc),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        total: allBills.length,
        totalBilled: round2(totalBilled),
        totalPaid: round2(totalPaid),
        totalPayable: round2(totalPayable),
      },
    });
  } catch (error) {
    next(error);
  }
};

const getBillById = async (req, res, next) => {
  try {
    const [record, payments, returns] = await Promise.all([
      Purchase.findOne({ _id: req.params.id, purchaseType: 'bill' }).populate([
        { path: 'supplier', select: 'name supplierCode phone email gstin billingAddress' },
        { path: 'company', select: 'name businessName gstin pan phone email address' },
      ]),
      SupplierPayment.find({ 'allocatedInvoices.purchase': req.params.id }).sort({ paymentDate: -1 }).lean(),
      Purchase.find({ purchaseType: 'debit_note', originalPurchase: req.params.id })
        .select('billNumber billDate grandTotal returnReason refundStatus')
        .lean(),
    ]);
    if (!record) return errorResponse(res, 404, 'Purchase bill not found.');
    return successResponse(res, 200, 'Purchase bill retrieved successfully.', {
      record: serializePurchaseDoc(record),
      payments,
      returns,
    });
  } catch (error) {
    next(error);
  }
};

const createBill = async (req, res, next) => {
  try {
    const supSnap = await resolveSupplierSnapshot(req.body.supplier);
    const isInterstate = Boolean(req.body.isInterstate);
    const calc = await computePurchaseItemsAndTotals(req.body.items, isInterstate, true);
    const billNumber = await generateNextDocNumber(Purchase, 'billNumber', 'BILL-2627-', { purchaseType: 'bill' });

    let linkedPoNumber = '';
    let linkedGrnNumber = '';
    if (req.body.linkedPoId) {
      const po = await PurchaseOrder.findById(req.body.linkedPoId).select('poNumber').lean();
      if (po) linkedPoNumber = po.poNumber;
    }
    if (req.body.linkedGrnId) {
      const grn = await PurchaseGrn.findById(req.body.linkedGrnId);
      if (grn) {
        if (grn.convertedBillId) return errorResponse(res, 409, `GRN ${grn.grnNumber} is already billed.`);
        linkedGrnNumber = grn.grnNumber;
      }
    }

    const record = await Purchase.create({
      purchaseType: 'bill',
      billNumber,
      vendorInvoiceNo: req.body.vendorInvoiceNo || '',
      ...supSnap,
      company: req.body.company || null,
      billDate: req.body.billDate || new Date(),
      dueDate: req.body.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isInterstate,
      ...calc,
      paidAmount: 0,
      balanceAmount: calc.grandTotal,
      paymentStatus: 'unpaid',
      status: 'received',
      linkedPoId: req.body.linkedPoId || null,
      linkedPoNumber,
      linkedGrnId: req.body.linkedGrnId || null,
      linkedGrnNumber,
      poVerified: Boolean(req.body.linkedPoId),
      grnVerified: Boolean(req.body.linkedGrnId),
      notes: req.body.notes || '',
      termsConditions: req.body.termsConditions || '',
      createdBy: req.user._id,
    });

    if (req.body.linkedGrnId) {
      await PurchaseGrn.findByIdAndUpdate(req.body.linkedGrnId, {
        convertedBillId: record._id,
        convertedBillNumber: record.billNumber,
      });
    }

    await adjustSupplierOutstanding(supSnap.supplier, calc.grandTotal);

    return successResponse(res, 201, `Purchase bill ${billNumber} recorded.`, {
      record: serializePurchaseDoc(record),
    });
  } catch (error) {
    next(error);
  }
};

const updateBill = async (req, res, next) => {
  try {
    const existing = await Purchase.findOne({ _id: req.params.id, purchaseType: 'bill' });
    if (!existing) return errorResponse(res, 404, 'Purchase bill not found.');
    if (Number(existing.paidAmount || 0) > 0) {
      return errorResponse(res, 409, 'Bills with recorded payments cannot be edited.');
    }

    const updates = {};
    if (req.body.supplier) Object.assign(updates, await resolveSupplierSnapshot(req.body.supplier));
    const isInterstate = req.body.isInterstate !== undefined ? Boolean(req.body.isInterstate) : existing.isInterstate;
    if (req.body.items !== undefined) {
      const oldTotal = Number(existing.grandTotal || 0);
      const calc = await computePurchaseItemsAndTotals(req.body.items, isInterstate, true);
      Object.assign(updates, calc, { balanceAmount: calc.grandTotal });
      await adjustSupplierOutstanding(existing.supplier, calc.grandTotal - oldTotal);
    }

    for (const f of ['vendorInvoiceNo', 'company', 'billDate', 'dueDate', 'isInterstate', 'notes', 'termsConditions']) {
      if (req.body[f] !== undefined) updates[f] = f === 'company' && req.body[f] === '' ? null : req.body[f];
    }

    const record = await Purchase.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    return successResponse(res, 200, 'Purchase bill updated.', { record: serializePurchaseDoc(record) });
  } catch (error) {
    next(error);
  }
};

const deleteBill = async (req, res, next) => {
  try {
    const existing = await Purchase.findOne({ _id: req.params.id, purchaseType: 'bill' });
    if (!existing) return errorResponse(res, 404, 'Purchase bill not found.');
    if (Number(existing.paidAmount || 0) > 0) {
      return errorResponse(res, 409, 'Cannot delete a purchase bill with recorded payments.');
    }
    const returnsCount = await Purchase.countDocuments({ purchaseType: 'debit_note', originalPurchase: existing._id });
    if (returnsCount > 0) {
      return errorResponse(res, 409, 'Cannot delete a purchase bill linked to debit notes / returns.');
    }

    await adjustSupplierOutstanding(existing.supplier, -Number(existing.grandTotal || 0));
    if (existing.linkedGrnId) {
      await PurchaseGrn.findByIdAndUpdate(existing.linkedGrnId, { convertedBillId: null, convertedBillNumber: '' });
    }
    await Purchase.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Purchase bill deleted.');
  } catch (error) {
    next(error);
  }
};

const recordBillPayment = async (req, res, next) => {
  try {
    const bill = await Purchase.findOne({ _id: req.params.id, purchaseType: 'bill' });
    if (!bill) return errorResponse(res, 404, 'Purchase bill not found.');

    const amount = round2(req.body.amount);
    const balance = round2(bill.balanceAmount ?? bill.grandTotal);
    if (balance <= 0) {
      return errorResponse(res, 409, 'Purchase bill is already fully paid.');
    }
    if (amount > balance) {
      return errorResponse(res, 400, `Payment amount (₹${amount}) exceeds pending payable (₹${balance}).`);
    }

    let bankLabel = req.body.bankAccount || 'Cash / Bank';
    let bankAccountId = req.body.bankAccountId || null;
    if (bankAccountId) {
      const bankDoc = await BankMaster.findById(bankAccountId).select('accountName').lean();
      if (!bankDoc) return errorResponse(res, 404, 'Selected bank account was not found in Masters.');
      bankLabel = bankDoc.accountName;
    }

    const paymentNumber = await generateNextDocNumber(SupplierPayment, 'paymentNumber', 'PMT-2627-');
    const payment = await SupplierPayment.create({
      paymentNumber,
      supplier: bill.supplier,
      supplierName: bill.supplierName,
      paymentDate: req.body.paymentDate || new Date(),
      amount,
      paymentMode: req.body.paymentMode || 'Bank Transfer (NEFT/RTGS)',
      reference: req.body.reference || '',
      bankAccount: bankLabel,
      bankAccountId,
      allocatedInvoices: [
        { purchase: bill._id, billNumber: bill.billNumber, amountAllocated: amount },
      ],
      notes: req.body.notes || `Payment for ${bill.billNumber}`,
      createdBy: req.user._id,
    });

    if (bankAccountId) {
      await adjustBankBalance(bankAccountId, -amount);
    }
    await adjustSupplierOutstanding(bill.supplier, -amount);

    bill.paidAmount = round2(Number(bill.paidAmount || 0) + amount);
    bill.balanceAmount = Math.max(0, round2(Number(bill.grandTotal || 0) - bill.paidAmount));
    bill.paymentStatus = bill.balanceAmount <= 0 ? 'paid' : 'partially_paid';
    await bill.save();

    return successResponse(res, 201, `Recorded supplier payment ${paymentNumber} (₹${amount}).`, {
      payment,
      record: serializePurchaseDoc(bill),
    });
  } catch (error) {
    next(error);
  }
};

// ── 6. Purchase Returns / Debit Notes ─────────────────────────────────────────

const getPurchaseReturns = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = { purchaseType: 'debit_note' };
    if (req.query.status && req.query.status !== 'all') filter.refundStatus = req.query.status;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ billNumber: rx }, { supplierName: rx }, { originalBillNumber: rx }, { returnReason: rx }];
    }

    const [recordsRaw, total, allReturns] = await Promise.all([
      Purchase.find(filter)
        .sort(buildSort(req.query, 'billDate', 'billNumber'))
        .skip(skip)
        .limit(limit)
        .populate([
          { path: 'supplier', select: 'name supplierCode gstin' },
          { path: 'originalPurchase', select: 'billNumber grandTotal' },
        ]),
      Purchase.countDocuments(filter),
      Purchase.find({ purchaseType: 'debit_note' }).select('grandTotal refundStatus').lean(),
    ]);

    let totalValue = 0;
    let refundedCount = 0;
    for (const r of allReturns) {
      totalValue += Number(r.grandTotal || 0);
      if (r.refundStatus === 'Refunded') refundedCount += 1;
    }

    return successResponse(res, 200, 'Purchase returns retrieved successfully.', {
      records: recordsRaw.map(serializePurchaseDoc),
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allReturns.length, refundedCount, totalValue: round2(totalValue) },
    });
  } catch (error) {
    next(error);
  }
};

const createPurchaseReturn = async (req, res, next) => {
  try {
    const orig = await Purchase.findOne({ _id: req.body.originalPurchase, purchaseType: 'bill' });
    if (!orig) return errorResponse(res, 404, 'Original Purchase Bill not found.');

    const priorReturns = await Purchase.find({ purchaseType: 'debit_note', originalPurchase: orig._id }).select('items').lean();
    const returnedByKey = new Map();
    for (const pr of priorReturns) {
      for (const it of pr.items || []) {
        const key = String(it.product || it.name);
        returnedByKey.set(key, (returnedByKey.get(key) || 0) + Number(it.quantity || 0));
      }
    }

    const billedByKey = new Map();
    for (const it of orig.items || []) {
      const key = String(it.product || it.name);
      billedByKey.set(key, (billedByKey.get(key) || 0) + Number(it.quantity || 0));
    }

    for (const reqItem of req.body.items || []) {
      const key = String(reqItem.product || reqItem.name);
      const billedQty = billedByKey.get(key);
      if (billedQty === undefined) {
        return errorResponse(res, 400, `Item "${reqItem.name || key}" does not belong to bill ${orig.billNumber}.`);
      }
      const already = returnedByKey.get(key) || 0;
      const qty = Number(reqItem.quantity || 0);
      if (qty > billedQty - already + 0.0001) {
        return errorResponse(
          res,
          400,
          `Return quantity (${qty}) exceeds remaining returnable quantity (${round2(billedQty - already)}) on ${orig.billNumber}.`
        );
      }
    }

    const supSnap = await resolveSupplierSnapshot(orig.supplier);
    const calc = await computePurchaseItemsAndTotals(req.body.items, orig.isInterstate, true);
    const dnNumber = await generateNextDocNumber(Purchase, 'billNumber', 'DN-2627-', { purchaseType: 'debit_note' });
    const refundStatus = req.body.refundStatus || 'Credited';
    const bankAccountId = refundStatus === 'Refunded' ? (req.body.bankAccountId || null) : null;

    const record = await Purchase.create({
      purchaseType: 'debit_note',
      billNumber: dnNumber,
      ...supSnap,
      company: orig.company || null,
      billDate: req.body.returnDate || new Date(),
      isInterstate: orig.isInterstate,
      ...calc,
      paidAmount: refundStatus === 'Refunded' ? calc.grandTotal : 0,
      balanceAmount: 0,
      paymentStatus: 'paid',
      status: 'received',
      originalPurchase: orig._id,
      originalBillNumber: orig.billNumber,
      returnReason: req.body.returnReason,
      refundStatus,
      bankAccountId,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    // Deduct stock for outward purchase return & log StockMovement
    await applyPurchaseStockMovement({
      items: calc.items,
      direction: -1,
      voucherType: 'purchase_return',
      voucherId: record._id,
      voucherNumber: dnNumber,
      reason: req.body.returnReason,
      notes: `Returned against ${orig.billNumber}`,
      userId: req.user._id,
    });

    if (refundStatus === 'Refunded' && bankAccountId) {
      await adjustBankBalance(bankAccountId, calc.grandTotal);
    } else if (refundStatus === 'Credited') {
      await adjustSupplierOutstanding(orig.supplier, -calc.grandTotal);
      if (Number(orig.balanceAmount || 0) > 0) {
        const applied = Math.min(Number(orig.balanceAmount), calc.grandTotal);
        orig.balanceAmount = Math.max(0, round2(Number(orig.balanceAmount) - applied));
        if (orig.balanceAmount <= 0) orig.paymentStatus = 'paid';
        else if (orig.paidAmount > 0 || applied > 0) orig.paymentStatus = 'partially_paid';
        await orig.save();
      }
    }

    return successResponse(res, 201, `Purchase return ${dnNumber} recorded.`, {
      record: serializePurchaseDoc(record),
    });
  } catch (error) {
    next(error);
  }
};

const deletePurchaseReturn = async (req, res, next) => {
  try {
    const existing = await Purchase.findOne({ _id: req.params.id, purchaseType: 'debit_note' });
    if (!existing) return errorResponse(res, 404, 'Purchase return not found.');

    await applyPurchaseStockMovement({
      items: existing.items,
      direction: 1,
      voucherType: 'purchase_return_reversal',
      voucherId: existing._id,
      voucherNumber: existing.billNumber,
      notes: 'Reversed deleted purchase return',
      userId: req.user._id,
    });
    if (existing.refundStatus === 'Refunded' && existing.bankAccountId) {
      await adjustBankBalance(existing.bankAccountId, -existing.grandTotal);
    } else if (existing.refundStatus === 'Credited') {
      await adjustSupplierOutstanding(existing.supplier, existing.grandTotal);
    }

    await Purchase.findByIdAndDelete(req.params.id);
    return successResponse(res, 200, 'Purchase return deleted.');
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPurchaseLookups,
  getRequisitions,
  getRequisitionById,
  createRequisition,
  updateRequisition,
  updateRequisitionStatus,
  deleteRequisition,
  convertRequisitionToRfq,
  getRfqs,
  getRfqById,
  createRfq,
  updateRfq,
  deleteRfq,
  sendRfq,
  addSupplierQuote,
  selectWinningQuote,
  convertRfqToPo,
  getPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  updatePurchaseOrderStatus,
  deletePurchaseOrder,
  getGrns,
  getGrnById,
  createGrn,
  confirmGrn,
  deleteGrn,
  convertGrnToBill,
  getBills,
  getBillById,
  createBill,
  updateBill,
  deleteBill,
  recordBillPayment,
  getPurchaseReturns,
  createPurchaseReturn,
  deletePurchaseReturn,
};
