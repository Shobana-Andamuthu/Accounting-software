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
 * When meta.voucherNumber is passed on live DB, also syncs default WarehouseStock & logs StockMovement.
 */
const adjustProductStock = async (items = [], multiplier = -1, meta = null) => {
  for (const item of items) {
    if (!item.product) continue;
    const prod = await Product.findById(item.product)
      .select('name sku unit itemType type currentStock purchasePrice sellingPrice')
      .lean();
    if (!prod) continue;
    const isService = prod.itemType === 'service' || prod.type === 'service';
    if (isService) continue;

    const qty = Number(item.quantity || 0);
    const nextStock = Math.max(0, round2(Number(prod.currentStock || 0) + multiplier * qty));
    await Product.findByIdAndUpdate(prod._id, { currentStock: nextStock });

    if (process.env.NODE_ENV !== 'test' && meta?.voucherNumber && qty > 0) {
      try {
        const { resolveWarehouse } = require('./inventoryService');
        const WarehouseStock = require('../models/WarehouseStock');
        const StockMovement = require('../models/StockMovement');
        const wh = await resolveWarehouse({ locationName: meta.location || 'Main Warehouse', userId: meta.userId });
        if (wh) {
          await WarehouseStock.findOneAndUpdate(
            { warehouse: wh._id, product: prod._id },
            {
              $inc: { availableQty: round2(multiplier * qty) },
              $set: { lastMovementAt: new Date() },
            },
            { upsert: true, setDefaultsOnInsert: true }
          );
          const vType = meta.voucherType || (multiplier < 0 ? 'sales_invoice' : 'sales_return');
          const dup = meta.voucherId
            ? await StockMovement.findOne({ voucherType: vType, voucherId: meta.voucherId, product: prod._id }).lean()
            : null;
          if (!dup) {
            const unitRate = Number(item.rate ?? prod.purchasePrice ?? prod.sellingPrice ?? 0);
            await StockMovement.create({
              product: prod._id,
              productName: prod.name || item.name || 'Item',
              sku: prod.sku || item.sku || '',
              movementType: multiplier >= 0 ? 'inward' : 'outward',
              voucherType: vType,
              voucherId: meta.voucherId || null,
              voucherNumber: meta.voucherNumber,
              date: new Date(),
              quantity: qty,
              unit: prod.unit || item.unit || 'pcs',
              rate: unitRate,
              totalValue: round2(qty * unitRate),
              balanceAfter: nextStock,
              warehouse: wh._id,
              location: wh.name,
              reason: meta.reason || '',
              notes: meta.notes || `${vType} (${meta.voucherNumber})`,
              createdBy: meta.userId || null,
            });
          }
        }
      } catch (whErr) {
        console.error('[SalesWarehouseSync]', whErr.message);
      }
    }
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
