const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const BankMaster = require('../models/BankMaster');
const { round2, computeGstBreakdown } = require('./taxEngineService');

/**
 * Compute authoritative financial totals on the backend from line items + Masters Product metadata.
 */
const computeLineItemsAndTotals = async (
  rawItems = [],
  isInterstate = false,
  requireItems = true,
  options = {}
) => {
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

  return computeGstBreakdown({
    rawItems,
    isInterstate,
    isReverseCharge: Boolean(options.isReverseCharge),
    isExempt: Boolean(options.isExempt),
    productMap,
    priceField: 'sellingPrice',
    includePurchaseFields: false,
  });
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

const PREFIX_TO_SEQ_KEY = {
  'INV-2627-': 'salesInvoice',
  'BILL-2627-': 'purchaseBill',
  'QTN-2627-': 'quotation',
  'SO-2627-': 'salesOrder',
  'PO-2627-': 'purchaseOrder',
  'RCPT-2627-': 'receiptVoucher',
  'PMT-2627-': 'paymentVoucher',
};

/**
 * Generate sequential unique document numbers, honoring configured Settings numbering sequences on live DB.
 */
const generateNextDocNumber = async (Model, field, prefix, extraFilter = {}, companyId = null) => {
  let effectivePrefix = prefix;
  let minNextNum = 1;
  let padWidth = 3;

  const seqKey = PREFIX_TO_SEQ_KEY[prefix];
  if (seqKey && mongoose.connection?.readyState === 1) {
    try {
      const ErpSetting = mongoose.models.ErpSetting;
      const Company = mongoose.models.Company;
      if (ErpSetting) {
        let targetCid = companyId || extraFilter?.company || null;
        if (!targetCid && Company) {
          const defComp = await Company.findOne({ isActive: { $ne: false } }).sort({ isDefault: -1, createdAt: 1 }).select('_id').lean();
          targetCid = defComp?._id || null;
        }
        const cfg = await ErpSetting.findOne({ company: targetCid }).select('documents.sequences').lean();
        const seq = cfg?.documents?.sequences?.[seqKey];
        if (seq?.prefix) effectivePrefix = String(seq.prefix).trim().toUpperCase();
        if (seq?.nextNumber) minNextNum = Math.max(1, Number(seq.nextNumber) || 1);
        if (seq?.padding) padWidth = Math.min(6, Math.max(2, Number(seq.padding) || 3));
      }
    } catch {
      // Fallback to caller defaults
    }
  }

  const escaped = String(effectivePrefix).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped}(\\d+)$`, 'i');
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
  const nextVal = Math.max(maxNum + 1, minNextNum);
  const next = String(nextVal).padStart(padWidth, '0');
  return `${effectivePrefix}${next}`;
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
