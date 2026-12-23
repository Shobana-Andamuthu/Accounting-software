const mongoose = require('mongoose');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockTransfer = require('../models/StockTransfer');
const StockAdjustment = require('../models/StockAdjustment');
const AuditLog = require('../models/AuditLog');
const { round2 } = require('./salesCalculator');
const { withSession, runInTransaction } = require('./accountingService');

/**
 * Generate sequential document numbers for Inventory (TRF-2627-NNN, ADJ-2627-NNN, STK-2627-NNN).
 */
const generateInventoryNumber = async (Model, field, prefix, session = null) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  const docs = await withSession(
    Model.find({ [field]: regex }).select(field).lean(),
    session
  );
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d[field] || '').match(regex);
    if (m?.[1]) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

/**
 * Ensure default "Main Warehouse" (WH-MAIN) exists and reconcile any unallocated Products from Masters.
 */
const ensureDefaultWarehouseAndStock = async (userId = null, session = null) => {
  let defaultWh = await withSession(
    Warehouse.findOne({ $or: [{ isDefault: true }, { code: 'WH-MAIN' }] }).lean(),
    session
  );

  if (!defaultWh) {
    const anyWh = await withSession(Warehouse.findOne({}).sort({ createdAt: 1 }).lean(), session);
    if (anyWh) {
      defaultWh = anyWh;
    } else if (userId) {
      const [created] = await Warehouse.create(
        [
          {
            code: 'WH-MAIN',
            name: 'Main Warehouse',
            type: 'main',
            isDefault: true,
            isActive: true,
            notes: 'Primary default fulfillment & receiving warehouse',
            createdBy: userId,
          },
        ],
        session ? { session } : undefined
      );
      defaultWh = created.toObject ? created.toObject() : created;
    }
  }

  if (!defaultWh) return null;

  // Bootstrap WarehouseStock for any existing Masters goods product that has no warehouse allocation yet
  const [goodsProducts, existingAlloc] = await Promise.all([
    withSession(
      Product.find({ itemType: { $ne: 'service' } })
        .select('name sku unit openingStock currentStock reorderLevel purchasePrice sellingPrice')
        .lean(),
      session
    ),
    withSession(WarehouseStock.find({}).select('product').lean(), session),
  ]);

  const allocatedProdIds = new Set(existingAlloc.map((w) => String(w.product)));
  const missingDocs = [];
  for (const p of goodsProducts) {
    if (!allocatedProdIds.has(String(p._id))) {
      missingDocs.push({
        warehouse: defaultWh._id,
        product: p._id,
        openingQty: round2(p.openingStock || 0),
        availableQty: round2(p.currentStock || 0),
        reservedQty: 0,
        damagedQty: 0,
        minStockLevel: round2(p.reorderLevel ?? 10),
        maxStockLevel: Math.max(500, round2((p.reorderLevel ?? 10) * 10)),
      });
    }
  }

  if (missingDocs.length > 0) {
    try {
      await WarehouseStock.insertMany(missingDocs, { ordered: false, ...(session ? { session } : {}) });
    } catch {
      // Ignore concurrent unique index collisions during parallel initialization
    }
  }

  return defaultWh;
};

/**
 * Resolve a Warehouse either by ObjectId or by location name (falling back to default Main Warehouse).
 */
const resolveWarehouse = async ({ warehouseId = null, locationName = '', userId = null, session = null }) => {
  if (warehouseId) {
    const wh = await withSession(Warehouse.findById(warehouseId).lean(), session);
    if (!wh) {
      const err = new Error('Selected warehouse was not found.');
      err.statusCode = 404;
      throw err;
    }
    return wh;
  }

  if (locationName && String(locationName).trim()) {
    const escaped = String(locationName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const byName = await withSession(
      Warehouse.findOne({ name: new RegExp(`^${escaped}$`, 'i') }).lean(),
      session
    );
    if (byName) return byName;
  }

  return ensureDefaultWarehouseAndStock(userId, session);
};

/**
 * Recalculate authoritative Product.currentStock = sum(WarehouseStock.availableQty).
 */
const syncProductTotalStock = async (productId, session = null) => {
  const rows = await withSession(
    WarehouseStock.find({ product: productId }).select('availableQty').lean(),
    session
  );
  const sum = round2(rows.reduce((acc, r) => acc + Number(r.availableQty || 0), 0));
  const finalQty = Math.max(0, sum);
  await Product.findByIdAndUpdate(
    productId,
    { currentStock: finalQty },
    session ? { session } : undefined
  );
  return finalQty;
};

/**
 * Atomically update a WarehouseStock row, sync Product.currentStock, and record duplicate-guarded StockMovement.
 */
const applyWarehouseStockChange = async ({
  warehouseId,
  productId,
  deltaAvailable = 0,
  deltaReserved = 0,
  deltaDamaged = 0,
  allowNegative = false,
  voucherType,
  voucherId = null,
  voucherNumber = '',
  fromLocation = '',
  toLocation = '',
  rate,
  reason = '',
  notes = '',
  userId = null,
  skipMovement = false,
  session = null,
}) => {
  const prod = await withSession(
    Product.findById(productId)
      .select('name sku unit itemType type purchasePrice reorderLevel openingStock currentStock')
      .lean(),
    session
  );
  if (!prod) {
    const err = new Error('Selected product does not exist in Masters.');
    err.statusCode = 404;
    throw err;
  }
  if (prod.itemType === 'service' || prod.type === 'service') {
    const err = new Error(`Service item "${prod.name}" does not support inventory stock tracking.`);
    err.statusCode = 400;
    throw err;
  }

  const wh = await withSession(Warehouse.findById(warehouseId).lean(), session);
  if (!wh) {
    const err = new Error('Selected warehouse was not found.');
    err.statusCode = 404;
    throw err;
  }

  // Duplicate movement guard when posting voucher-backed operations
  if (!skipMovement && voucherId && voucherType && Number(deltaAvailable) !== 0) {
    const existingMov = await withSession(
      StockMovement.findOne({
        voucherType,
        voucherId,
        product: prod._id,
        warehouse: wh._id,
      }).lean(),
      session
    );
    if (existingMov) {
      const err = new Error(
        `Duplicate stock movement prevented for ${voucherNumber || voucherType} (${prod.name}).`
      );
      err.statusCode = 409;
      throw err;
    }
  }

  let ws = await withSession(
    WarehouseStock.findOne({ warehouse: wh._id, product: prod._id }),
    session
  );
  if (!ws) {
    const [created] = await WarehouseStock.create(
      [
        {
          warehouse: wh._id,
          product: prod._id,
          openingQty: 0,
          availableQty: 0,
          reservedQty: 0,
          damagedQty: 0,
          minStockLevel: round2(prod.reorderLevel ?? 10),
          maxStockLevel: Math.max(500, round2((prod.reorderLevel ?? 10) * 10)),
        },
      ],
      session ? { session } : undefined
    );
    ws = created;
  }

  const curAvail = Number(ws.availableQty || 0);
  const nextAvail = round2(curAvail + Number(deltaAvailable || 0));
  const nextReserved = Math.max(0, round2(Number(ws.reservedQty || 0) + Number(deltaReserved || 0)));
  const nextDamaged = Math.max(0, round2(Number(ws.damagedQty || 0) + Number(deltaDamaged || 0)));

  if (!allowNegative && nextAvail < -0.0001) {
    const err = new Error(
      `Insufficient stock for "${prod.name}" in ${wh.name} (Available: ${curAvail}, Requested deduction: ${Math.abs(
        round2(deltaAvailable)
      )}).`
    );
    err.statusCode = 400;
    throw err;
  }

  ws.availableQty = allowNegative ? nextAvail : Math.max(0, nextAvail);
  ws.reservedQty = nextReserved;
  ws.damagedQty = nextDamaged;
  if (deltaAvailable !== 0 || deltaDamaged !== 0) {
    ws.lastMovementAt = new Date();
  }
  await ws.save(session ? { session } : undefined);

  const productBalanceAfter = await syncProductTotalStock(prod._id, session);

  if (!skipMovement && Number(deltaAvailable) !== 0) {
    const qtyAbs = round2(Math.abs(Number(deltaAvailable)));
    const unitRate = round2(rate !== undefined ? Number(rate) : Number(prod.purchasePrice || 0));
    await StockMovement.create(
      [
        {
          product: prod._id,
          productName: prod.name,
          sku: prod.sku || '',
          movementType: Number(deltaAvailable) >= 0 ? 'inward' : 'outward',
          voucherType: voucherType || 'adjustment',
          voucherId,
          voucherNumber,
          date: new Date(),
          quantity: qtyAbs,
          unit: prod.unit || 'pcs',
          rate: unitRate,
          totalValue: round2(qtyAbs * unitRate),
          balanceAfter: ws.availableQty,
          warehouse: wh._id,
          location: wh.name,
          fromLocation,
          toLocation,
          reason,
          notes,
          createdBy: userId,
        },
      ],
      session ? { session } : undefined
    );
  }

  return { warehouseStock: ws, productBalanceAfter, product: prod, warehouse: wh };
};

/**
 * Sync WarehouseStock when Purchase GRN / Purchase Return or Sales Invoice / Sales Return runs on live DB.
 */
const syncWarehouseMovementSafe = async ({
  items = [],
  multiplier = 1,
  voucherType,
  voucherId = null,
  voucherNumber = '',
  location = 'Main Warehouse',
  reason = '',
  notes = '',
  userId = null,
  allowNegative = true,
}) => {
  if (process.env.NODE_ENV === 'test' || mongoose.connection?.readyState !== 1) {
    return;
  }
  try {
    const wh = await resolveWarehouse({ locationName: location, userId });
    if (!wh) return;

    for (const item of items) {
      if (!item.product) continue;
      const qty = round2(Number(item.quantity || 0));
      if (qty <= 0) continue;

      const prod = await Product.findById(item.product).select('itemType type purchasePrice').lean();
      if (!prod || prod.itemType === 'service' || prod.type === 'service') continue;

      // Skip if StockMovement was already written by caller (e.g., purchaseCalculator) unless WarehouseStock needs updating
      const existingMov = voucherId
        ? await StockMovement.findOne({ voucherType, voucherId, product: item.product }).lean()
        : null;

      await applyWarehouseStockChange({
        warehouseId: wh._id,
        productId: item.product,
        deltaAvailable: round2(multiplier * qty),
        allowNegative,
        voucherType,
        voucherId,
        voucherNumber,
        rate: item.rate !== undefined ? item.rate : prod.purchasePrice,
        reason,
        notes,
        userId,
        skipMovement: Boolean(existingMov),
      });
    }
  } catch (err) {
    console.error('[InventorySyncHook]', err.message);
  }
};

/**
 * Write an AuditLog entry for Inventory operations.
 */
const logInventoryAudit = async ({ action, voucherType, voucherId, voucherNumber, details = '', amount = 0, userId, session = null }) => {
  await AuditLog.create(
    [
      {
        module: 'inventory',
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

module.exports = {
  round2,
  runInTransaction,
  withSession,
  generateInventoryNumber,
  ensureDefaultWarehouseAndStock,
  resolveWarehouse,
  syncProductTotalStock,
  applyWarehouseStockChange,
  syncWarehouseMovementSafe,
  logInventoryAudit,
};

