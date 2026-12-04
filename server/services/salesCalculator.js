const Customer = require('../models/Customer');
const Product = require('../models/Product');
const BankMaster = require('../models/BankMaster');

const round2 = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

/**
 * Compute authoritative financial totals on the backend from line items + Masters Product metadata.
 */
const computeLineItemsAndTotals = async (rawItems = [], isInterstate = false, requireItems = true) => {
  if (requireItems && (!Array.isArray(rawItems) || rawItems.length === 0)) {
    const err = new Error('At least one product/service line item is required.');
    err.statusCode = 400;
    throw err;
  }

  const productIds = rawItems
    .map((i) => (i.product ? String(i.product) : ''))
    .filter(Boolean);

  const productDocs =
    productIds.length > 0
      ? await Product.find({ _id: { $in: productIds } })
          .select('name sku hsnSacCode hsnSac unit sellingPrice gstRate itemType type')
          .lean()
      : [];

  const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

  let subtotal = 0;
  let totalDiscount = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let totalTax = 0;

  const computedItems = rawItems.map((raw) => {
    const prod = raw.product ? productMap.get(String(raw.product)) : null;
    if (raw.product && !prod) {
      const err = new Error('Selected product does not exist in Masters.');
      err.statusCode = 400;
      throw err;
    }

    const quantity = Math.max(0.01, Number(raw.quantity || 1));
    const rate =
      raw.rate !== undefined && raw.rate !== ''
        ? Math.max(0, Number(raw.rate))
        : Number(prod?.sellingPrice || 0);
    const discountPct = Math.min(100, Math.max(0, Number(raw.discountPct || 0)));
    const gstRate =
      raw.gstRate !== undefined && raw.gstRate !== ''
        ? Math.min(100, Math.max(0, Number(raw.gstRate)))
        : Number(prod?.gstRate ?? 18);

    const gross = round2(quantity * rate);
    const discountAmount = round2(gross * (discountPct / 100));
    const taxableAmount = round2(gross - discountAmount);
    const lineTax = round2(taxableAmount * (gstRate / 100));

    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    if (isInterstate) {
      igstAmount = lineTax;
    } else {
      cgstAmount = round2(lineTax / 2);
      sgstAmount = round2(lineTax - cgstAmount);
    }

    const total = round2(taxableAmount + lineTax);

    subtotal = round2(subtotal + taxableAmount);
    totalDiscount = round2(totalDiscount + discountAmount);
    cgstTotal = round2(cgstTotal + cgstAmount);
    sgstTotal = round2(sgstTotal + sgstAmount);
    igstTotal = round2(igstTotal + igstAmount);
    totalTax = round2(totalTax + lineTax);

    return {
      product: prod?._id || raw.product || null,
      name: (raw.name || prod?.name || 'Line Item').trim(),
      sku: (raw.sku || prod?.sku || '').trim(),
      hsnSac: (raw.hsnSac || prod?.hsnSacCode || prod?.hsnSac || '').trim(),
      quantity,
      unit: (raw.unit || prod?.unit || 'pcs').trim(),
      rate,
      discountPct,
      discountAmount,
      taxableAmount,
      gstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalTax: lineTax,
      total,
    };
  });

  const exactTotal = round2(subtotal + totalTax);
  const grandTotal = Math.round(exactTotal);
  const roundOff = round2(grandTotal - exactTotal);

  return {
    items: computedItems,
    subtotal,
    totalDiscount,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTax,
    roundOff,
    grandTotal,
  };
};

/**
 * Resolve & validate customer details from Masters.
 */
const resolveCustomerSnapshot = async (customerId) => {
  const customer = await Customer.findById(customerId).lean();
  if (!customer) {
    const err = new Error('Selected customer was not found in Masters.');
    err.statusCode = 404;
    throw err;
  }
  return {
    customer: customer._id,
    customerName: customer.name,
    customerPhone: customer.phone || '',
    customerEmail: customer.email || '',
    customerGstin: customer.gstin || '',
    billingAddress: customer.billingAddress || {},
    paymentTerms: customer.paymentTermsDays ? `Net ${customer.paymentTermsDays} Days` : 'Net 30 Days',
  };
};

/**
 * Generate sequential unique document numbers, e.g. INV-2627-001.
 */
const generateNextDocNumber = async (Model, field, prefix, extraFilter = {}) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await Model.find({ ...extraFilter, [field]: regex })
    .select(field)
    .lean();

  let maxNum = 0;
  for (const d of docs) {
    const val = String(d[field] || '');
    const m = val.match(regex);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = String(maxNum + 1).padStart(3, '0');
  return `${prefix}${next}`;
};

/**
 * Adjust physical inventory stock for goods items (+1 to restore, -1 to issue/deduct).
 */
const adjustProductStock = async (items = [], multiplier = -1) => {
  for (const item of items) {
    if (!item.product) continue;
    const prod = await Product.findById(item.product).select('itemType type currentStock').lean();
    if (!prod) continue;
    const isService = prod.itemType === 'service' || prod.type === 'service';
    if (isService) continue;

    const qty = Number(item.quantity || 0);
    const nextStock = Math.max(0, round2(Number(prod.currentStock || 0) + multiplier * qty));
    await Product.findByIdAndUpdate(prod._id, { currentStock: nextStock });
  }
};

/**
 * Adjust Bank/Cash Master account balance (+amount on customer receipt, -amount on cash refund).
 */
const adjustBankBalance = async (bankAccountId, delta) => {
  if (!bankAccountId || !delta) return null;
  const updated = await BankMaster.findByIdAndUpdate(
    bankAccountId,
    { $inc: { currentBalance: round2(delta) } },
    { new: true }
  ).select('accountName currentBalance');
  return updated;
};

module.exports = {
  round2,
  computeLineItemsAndTotals,
  resolveCustomerSnapshot,
  generateNextDocNumber,
  adjustProductStock,
  adjustBankBalance,
};
