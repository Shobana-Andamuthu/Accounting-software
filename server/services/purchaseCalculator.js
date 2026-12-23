const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const { round2, generateNextDocNumber, adjustBankBalance } = require('./salesCalculator');

/**
 * Compute authoritative purchase line items & totals on backend using Masters Product purchase prices.
 */
const computePurchaseItemsAndTotals = async (rawItems = [], isInterstate = false, requireItems = true) => {
  if (requireItems && (!Array.isArray(rawItems) || rawItems.length === 0)) {
    const err = new Error('At least one product line item is required.');
    err.statusCode = 400;
    throw err;
  }

  const productIds = rawItems
    .map((i) => (i.product ? String(i.product) : ''))
    .filter(Boolean);

  const productDocs =
    productIds.length > 0
      ? await Product.find({ _id: { $in: productIds } })
          .select('name sku hsnSacCode hsnSac unit purchasePrice buyingPrice gstRate itemType type')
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
    const defaultCost = Number(prod?.purchasePrice ?? prod?.buyingPrice ?? 0);
    const rate =
      raw.rate !== undefined && raw.rate !== ''
        ? Math.max(0, Number(raw.rate))
        : defaultCost;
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
      poItemId: raw.poItemId || null,
      product: prod?._id || raw.product || null,
      name: (raw.name || prod?.name || 'Line Item').trim(),
      sku: (raw.sku || prod?.sku || '').trim(),
      hsnSac: (raw.hsnSac || prod?.hsnSacCode || prod?.hsnSac || '').trim(),
      unit: (raw.unit || prod?.unit || 'pcs').trim(),
      orderedQuantity: raw.orderedQuantity !== undefined ? Number(raw.orderedQuantity) : quantity,
      previouslyReceivedQty: raw.previouslyReceivedQty !== undefined ? Number(raw.previouslyReceivedQty) : 0,
      quantity,
      rejectedQuantity: Number(raw.rejectedQuantity || 0),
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
      specifications: raw.specifications || '',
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
 * Resolve & validate supplier metadata from Masters.
 */
const resolveSupplierSnapshot = async (supplierId) => {
  const sup = await Supplier.findById(supplierId).lean();
  if (!sup) {
    const err = new Error('Selected supplier was not found in Masters.');
    err.statusCode = 404;
    throw err;
  }
  const addr = sup.billingAddress || sup.address || {};
  return {
    supplier: sup._id,
    supplierName: sup.name,
    supplierPhone: sup.phone || '',
    supplierEmail: sup.email || '',
    supplierGstin: sup.gstin || '',
    supplierState: addr.state || '',
    paymentTerms: sup.paymentTermsDays ? `Net ${sup.paymentTermsDays} Days` : (sup.paymentTerms || 'Net 30 Days'),
  };
};

/**
 * Adjust Product currentStock and create StockMovement audit records.
 * direction: +1 for GRN inward, -1 for purchase return outward.
 */
const applyPurchaseStockMovement = async ({
  items = [],
  direction = 1,
  voucherType = 'grn',
  voucherId = null,
  voucherNumber = '',
  location = 'Main Warehouse',
  notes = '',
  reason = '',
  userId = null,
}) => {
  for (const item of items) {
    if (!item.product) continue;
    const prod = await Product.findById(item.product)
      .select('name sku unit itemType type currentStock')
      .lean();
    if (!prod) continue;
    if (prod.itemType === 'service' || prod.type === 'service') continue;

    const qty = Number(item.quantity || 0);
    if (qty <= 0) continue;

    const nextBalance = Math.max(0, round2(Number(prod.currentStock || 0) + direction * qty));
    await Product.findByIdAndUpdate(prod._id, { currentStock: nextBalance });

    await StockMovement.create({
      product: prod._id,
      productName: item.name || prod.name,
      sku: item.sku || prod.sku || '',
      movementType: direction >= 0 ? 'inward' : 'outward',
      voucherType,
      voucherId,
      voucherNumber,
      date: new Date(),
      quantity: qty,
      unit: item.unit || prod.unit || 'pcs',
      rate: Number(item.rate || 0),
      totalValue: round2(qty * Number(item.rate || 0)),
      balanceAfter: nextBalance,
      location,
      reason,
      notes,
      createdBy: userId,
    });

    if (process.env.NODE_ENV !== 'test') {
      try {
        const { resolveWarehouse } = require('./inventoryService');
        const WarehouseStock = require('../models/WarehouseStock');
        const wh = await resolveWarehouse({ locationName: location, userId });
        if (wh) {
          await WarehouseStock.findOneAndUpdate(
            { warehouse: wh._id, product: prod._id },
            {
              $inc: { availableQty: round2(direction * qty) },
              $set: { lastMovementAt: new Date() },
            },
            { upsert: true, setDefaultsOnInsert: true }
          );
        }
      } catch (whErr) {
        console.error('[PurchaseWarehouseSync]', whErr.message);
      }
    }
  }
};

/**
 * Adjust Supplier outstandingBalance (+bill, -payment, -debitNote).
 */
const adjustSupplierOutstanding = async (supplierId, delta) => {
  if (!supplierId || !delta) return null;
  return Supplier.findByIdAndUpdate(
    supplierId,
    { $inc: { outstandingBalance: round2(delta) } },
    { new: true }
  ).select('name outstandingBalance');
};

module.exports = {
  round2,
  generateNextDocNumber,
  adjustBankBalance,
  computePurchaseItemsAndTotals,
  resolveSupplierSnapshot,
  applyPurchaseStockMovement,
  adjustSupplierOutstanding,
};
