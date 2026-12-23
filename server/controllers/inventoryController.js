const Product = require('../models/Product');
const Company = require('../models/Company');
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockTransfer = require('../models/StockTransfer');
const StockAdjustment = require('../models/StockAdjustment');
const PurchaseGrn = require('../models/PurchaseGrn');
const Sale = require('../models/Sale');
const AuditLog = require('../models/AuditLog');
const { successResponse, errorResponse } = require('../utils/response');
const {
  round2,
  runInTransaction,
  withSession,
  generateInventoryNumber,
  ensureDefaultWarehouseAndStock,
  applyWarehouseStockChange,
  logInventoryAudit,
} = require('../services/inventoryService');

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (q) => {
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(q.limit, 10) || 15));
  return { page, limit, skip: (page - 1) * limit };
};

const computeAlertStatus = (available, minLevel, maxLevel) => {
  if (Number(available) <= 0) return 'out_of_stock';
  if (Number(minLevel) > 0 && Number(available) <= Number(minLevel)) return 'low_stock';
  if (Number(maxLevel) > 0 && Number(available) > Number(maxLevel)) return 'overstock';
  return 'healthy';
};

// ── Shared Lookups ────────────────────────────────────────────────────────────

const getInventoryLookups = async (req, res, next) => {
  try {
    await ensureDefaultWarehouseAndStock(req.user?._id);

    const [warehouses, products, companies, warehouseStocks] = await Promise.all([
      Warehouse.find({ isActive: { $ne: false } })
        .select('code name type address contactPerson phone isDefault isActive')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      Product.find({ itemType: { $ne: 'service' }, isActive: { $ne: false } })
        .select('sku name category unit purchasePrice sellingPrice mrp openingStock currentStock reorderLevel hsnSacCode')
        .sort({ name: 1 })
        .lean(),
      Company.find({ isActive: { $ne: false } })
        .select('companyCode name businessName isDefault')
        .sort({ isDefault: -1, name: 1 })
        .lean(),
      WarehouseStock.find({})
        .populate('warehouse', 'code name isDefault')
        .populate('product', 'sku name unit purchasePrice sellingPrice reorderLevel')
        .lean(),
    ]);

    return successResponse(res, 200, 'Inventory lookups retrieved successfully.', {
      warehouses,
      products,
      companies: companies.map((c) => ({ ...c, name: c.name || c.businessName || 'Company' })),
      warehouseStocks,
    });
  } catch (error) {
    next(error);
  }
};

// ── 1. Stock Management, Valuation & Movements ────────────────────────────────

const getStockOverview = async (req, res, next) => {
  try {
    await ensureDefaultWarehouseAndStock(req.user?._id);

    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim().toLowerCase();
    const warehouseId = req.query.warehouseId && req.query.warehouseId !== 'all' ? req.query.warehouseId : null;
    const alertStatus = req.query.alertStatus && req.query.alertStatus !== 'all' ? req.query.alertStatus : null;
    const category = req.query.category && req.query.category !== 'all' ? req.query.category : null;

    const prodFilter = { itemType: { $ne: 'service' } };
    if (category) prodFilter.category = category;

    const [products, wsRows, movements] = await Promise.all([
      Product.find(prodFilter)
        .select('sku name category unit purchasePrice sellingPrice mrp openingStock currentStock reorderLevel hsnSacCode isActive')
        .sort({ name: 1 })
        .lean(),
      WarehouseStock.find(warehouseId ? { warehouse: warehouseId } : {})
        .populate('warehouse', 'code name isDefault')
        .lean(),
      StockMovement.find(warehouseId ? { warehouse: warehouseId } : {})
        .select('product movementType quantity')
        .lean(),
    ]);

    const wsByProduct = new Map();
    for (const w of wsRows) {
      const k = String(w.product);
      if (!wsByProduct.has(k)) wsByProduct.set(k, []);
      wsByProduct.get(k).push(w);
    }

    const movByProduct = new Map();
    for (const m of movements) {
      const k = String(m.product);
      const cur = movByProduct.get(k) || { incoming: 0, outgoing: 0 };
      if (m.movementType === 'inward') cur.incoming = round2(cur.incoming + Number(m.quantity || 0));
      else cur.outgoing = round2(cur.outgoing + Number(m.quantity || 0));
      movByProduct.set(k, cur);
    }

    let totalUnits = 0;
    let reservedUnits = 0;
    let damagedUnits = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let totalValuationCost = 0;
    let totalValuationRetail = 0;
    const lowStockAlerts = [];

    let enriched = products.map((p) => {
      const pid = String(p._id);
      const rows = wsByProduct.get(pid) || [];
      const mov = movByProduct.get(pid) || { incoming: 0, outgoing: 0 };

      const availableQty = warehouseId
        ? round2(rows.reduce((s, r) => s + Number(r.availableQty || 0), 0))
        : rows.length > 0
        ? round2(rows.reduce((s, r) => s + Number(r.availableQty || 0), 0))
        : round2(p.currentStock || 0);
      const reservedQty = round2(rows.reduce((s, r) => s + Number(r.reservedQty || 0), 0));
      const damagedQty = round2(rows.reduce((s, r) => s + Number(r.damagedQty || 0), 0));
      const openingQty = warehouseId
        ? round2(rows.reduce((s, r) => s + Number(r.openingQty || 0), 0))
        : round2(p.openingStock || 0);
      const minStockLevel =
        rows.length > 0
          ? round2(rows.reduce((s, r) => s + Number(r.minStockLevel ?? p.reorderLevel ?? 10), 0) / rows.length)
          : round2(p.reorderLevel ?? 10);
      const maxStockLevel =
        rows.length > 0
          ? round2(rows.reduce((s, r) => s + Number(r.maxStockLevel ?? 500), 0))
          : 500;

      const valuationCost = round2(availableQty * Number(p.purchasePrice || 0));
      const valuationRetail = round2(availableQty * Number(p.sellingPrice || 0));
      const status = computeAlertStatus(availableQty, minStockLevel, maxStockLevel);

      totalUnits = round2(totalUnits + availableQty);
      reservedUnits = round2(reservedUnits + reservedQty);
      damagedUnits = round2(damagedUnits + damagedQty);
      totalValuationCost = round2(totalValuationCost + valuationCost);
      totalValuationRetail = round2(totalValuationRetail + valuationRetail);

      if (status === 'out_of_stock') {
        outOfStockCount += 1;
        lowStockAlerts.push({ productId: pid, sku: p.sku, name: p.name, availableQty, minStockLevel, status });
      } else if (status === 'low_stock') {
        lowStockCount += 1;
        lowStockAlerts.push({ productId: pid, sku: p.sku, name: p.name, availableQty, minStockLevel, status });
      }

      return {
        ...p,
        openingQty,
        incomingQty: mov.incoming,
        outgoingQty: mov.outgoing,
        availableQty,
        reservedQty,
        damagedQty,
        closingQty: availableQty,
        minStockLevel,
        maxStockLevel,
        valuationCost,
        valuationRetail,
        alertStatus: status,
        warehouseBreakdown: rows.map((r) => ({
          warehouseId: r.warehouse?._id || r.warehouse,
          warehouseName: r.warehouse?.name || 'Warehouse',
          warehouseCode: r.warehouse?.code || '',
          availableQty: round2(r.availableQty || 0),
          reservedQty: round2(r.reservedQty || 0),
          damagedQty: round2(r.damagedQty || 0),
          binLocation: r.binLocation || '',
        })),
      };
    });

    if (search) {
      enriched = enriched.filter(
        (r) =>
          String(r.name || '').toLowerCase().includes(search) ||
          String(r.sku || '').toLowerCase().includes(search) ||
          String(r.category || '').toLowerCase().includes(search)
      );
    }
    if (alertStatus) {
      enriched = enriched.filter((r) => r.alertStatus === alertStatus);
    }

    const dir = req.query.sortOrder === 'asc' ? 1 : -1;
    switch (req.query.sortBy) {
      case 'stock':
        enriched.sort((a, b) => (a.availableQty - b.availableQty) * dir);
        break;
      case 'valuation':
        enriched.sort((a, b) => (a.valuationCost - b.valuationCost) * dir);
        break;
      default:
        enriched.sort((a, b) => a.name.localeCompare(b.name) * (req.query.sortOrder === 'desc' ? -1 : 1));
    }

    const total = enriched.length;
    const paginated = enriched.slice(skip, skip + limit);

    return successResponse(res, 200, 'Inventory stock overview retrieved.', {
      records: paginated,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: {
        totalSkus: products.length,
        totalUnits,
        reservedUnits,
        damagedUnits,
        lowStockCount,
        outOfStockCount,
        totalValuationCost,
        totalValuationRetail,
      },
      lowStockAlerts,
    });
  } catch (error) {
    next(error);
  }
};

const getStockMovements = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.productId && req.query.productId !== 'all') filter.product = req.query.productId;
    if (req.query.warehouseId && req.query.warehouseId !== 'all') filter.warehouse = req.query.warehouseId;
    if (req.query.movementType && req.query.movementType !== 'all') filter.movementType = req.query.movementType;
    if (req.query.voucherType && req.query.voucherType !== 'all') filter.voucherType = req.query.voucherType;
    if (req.query.fromDate || req.query.toDate) {
      filter.date = {};
      if (req.query.fromDate) filter.date.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) {
        const end = new Date(req.query.toDate);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ productName: rx }, { sku: rx }, { voucherNumber: rx }, { location: rx }, { notes: rx }];
    }

    const [records, total] = await Promise.all([
      StockMovement.find(filter)
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('warehouse', 'code name')
        .lean(),
      StockMovement.countDocuments(filter),
    ]);

    return successResponse(res, 200, 'Stock movements retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const createStockEntry = async (req, res, next) => {
  try {
    const qty = round2(req.body.quantity);
    const isOpening = req.body.movementType === 'opening_stock';

    const result = await runInTransaction(async (session) => {
      const entryNum = await generateInventoryNumber(StockMovement, 'voucherNumber', 'STK-2627-', session);
      const resStock = await applyWarehouseStockChange({
        warehouseId: req.body.warehouse,
        productId: req.body.product,
        deltaAvailable: qty,
        allowNegative: false,
        voucherType: isOpening ? 'opening_stock' : 'stock_entry',
        voucherNumber: entryNum,
        rate: req.body.unitCost,
        reason: isOpening ? 'Opening Stock Entry' : 'Direct Stock Inward',
        notes: req.body.notes || (isOpening ? 'Opening warehouse stock allocation' : 'Manual inward stock entry'),
        userId: req.user._id,
        session,
      });

      const wsUpdates = {};
      if (isOpening) wsUpdates.openingQty = round2(Number(resStock.warehouseStock.openingQty || 0) + qty);
      if (req.body.minStockLevel !== undefined && req.body.minStockLevel !== '') {
        wsUpdates.minStockLevel = round2(req.body.minStockLevel);
      }
      if (req.body.maxStockLevel !== undefined && req.body.maxStockLevel !== '') {
        wsUpdates.maxStockLevel = round2(req.body.maxStockLevel);
      }
      if (req.body.binLocation !== undefined) {
        wsUpdates.binLocation = String(req.body.binLocation || '').trim();
      }

      if (Object.keys(wsUpdates).length > 0) {
        await WarehouseStock.findByIdAndUpdate(
          resStock.warehouseStock._id,
          { $set: wsUpdates },
          session ? { session } : undefined
        );
      }

      await logInventoryAudit({
        action: 'post',
        voucherType: isOpening ? 'opening_stock' : 'stock_entry',
        voucherId: resStock.warehouseStock._id,
        voucherNumber: entryNum,
        details: `${resStock.product.name} (+${qty}) in ${resStock.warehouse.name}`,
        amount: round2(qty * Number(req.body.unitCost ?? resStock.product.purchasePrice ?? 0)),
        userId: req.user._id,
        session,
      });

      return { entryNumber: entryNum, stock: resStock.warehouseStock, totalStock: resStock.productBalanceAfter };
    });

    return successResponse(res, 201, `Stock entry ${result.entryNumber} recorded.`, result);
  } catch (error) {
    next(error);
  }
};

const updateStockThresholds = async (req, res, next) => {
  try {
    const { product, warehouse, minStockLevel, maxStockLevel, binLocation } = req.body;
    if (!product || !warehouse) {
      return errorResponse(res, 400, 'Product and Warehouse are required.');
    }

    const wh = await Warehouse.findById(warehouse).lean();
    if (!wh) return errorResponse(res, 404, 'Warehouse not found.');

    const updates = {};
    if (minStockLevel !== undefined) updates.minStockLevel = Math.max(0, round2(minStockLevel));
    if (maxStockLevel !== undefined) updates.maxStockLevel = Math.max(0, round2(maxStockLevel));
    if (binLocation !== undefined) updates.binLocation = String(binLocation || '').trim();

    const ws = await WarehouseStock.findOneAndUpdate(
      { warehouse, product },
      { $set: updates },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    if (wh.isDefault && minStockLevel !== undefined) {
      await Product.findByIdAndUpdate(product, { reorderLevel: Math.max(0, round2(minStockLevel)) });
    }

    return successResponse(res, 200, 'Stock threshold limits updated.', { record: ws });
  } catch (error) {
    next(error);
  }
};

// ── 2. Warehouse Management CRUD & Reports ────────────────────────────────────

const getWarehouses = async (req, res, next) => {
  try {
    await ensureDefaultWarehouseAndStock(req.user?._id);

    const { page, limit, skip } = parsePagination(req.query);
    const search = (req.query.search || '').trim();
    const filter = {};
    if (req.query.status === 'active') filter.isActive = true;
    if (req.query.status === 'inactive') filter.isActive = false;
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ code: rx }, { name: rx }, { contactPerson: rx }, { 'address.city': rx }];
    }

    const [warehouses, total, wsAll] = await Promise.all([
      Warehouse.find(filter)
        .sort({ isDefault: -1, name: 1 })
        .skip(skip)
        .limit(limit)
        .populate('company', 'name businessName companyCode')
        .lean(),
      Warehouse.countDocuments(filter),
      WarehouseStock.find({})
        .populate('product', 'purchasePrice sellingPrice')
        .lean(),
    ]);

    const aggByWh = new Map();
    for (const s of wsAll) {
      const wid = String(s.warehouse);
      const cur = aggByWh.get(wid) || { skuCount: 0, totalQty: 0, reservedQty: 0, damagedQty: 0, valuation: 0 };
      if (Number(s.availableQty || 0) > 0 || Number(s.reservedQty || 0) > 0) cur.skuCount += 1;
      cur.totalQty = round2(cur.totalQty + Number(s.availableQty || 0));
      cur.reservedQty = round2(cur.reservedQty + Number(s.reservedQty || 0));
      cur.damagedQty = round2(cur.damagedQty + Number(s.damagedQty || 0));
      cur.valuation = round2(cur.valuation + Number(s.availableQty || 0) * Number(s.product?.purchasePrice || 0));
      aggByWh.set(wid, cur);
    }

    const records = warehouses.map((w) => ({
      ...w,
      stockStats: aggByWh.get(String(w._id)) || { skuCount: 0, totalQty: 0, reservedQty: 0, damagedQty: 0, valuation: 0 },
    }));

    return successResponse(res, 200, 'Warehouses retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

const getWarehouseStockReport = async (req, res, next) => {
  try {
    const wh = await Warehouse.findById(req.params.id).populate('company', 'name businessName').lean();
    if (!wh) return errorResponse(res, 404, 'Warehouse not found.');

    const rows = await WarehouseStock.find({ warehouse: wh._id })
      .populate('product', 'sku name category unit purchasePrice sellingPrice reorderLevel')
      .lean();

    let totalUnits = 0;
    let totalValuation = 0;
    const items = rows
      .filter((r) => r.product)
      .map((r) => {
        const avail = round2(r.availableQty || 0);
        const val = round2(avail * Number(r.product.purchasePrice || 0));
        totalUnits = round2(totalUnits + avail);
        totalValuation = round2(totalValuation + val);
        return {
          _id: r._id,
          productId: r.product._id,
          sku: r.product.sku,
          productName: r.product.name,
          category: r.product.category,
          unit: r.product.unit,
          binLocation: r.binLocation || '',
          openingQty: round2(r.openingQty || 0),
          availableQty: avail,
          reservedQty: round2(r.reservedQty || 0),
          damagedQty: round2(r.damagedQty || 0),
          minStockLevel: round2(r.minStockLevel ?? 10),
          maxStockLevel: round2(r.maxStockLevel ?? 500),
          unitCost: Number(r.product.purchasePrice || 0),
          valuationCost: val,
          alertStatus: computeAlertStatus(avail, r.minStockLevel, r.maxStockLevel),
        };
      });

    return successResponse(res, 200, 'Warehouse stock report retrieved.', {
      warehouse: wh,
      items,
      summary: { totalSkus: items.length, totalUnits, totalValuation },
    });
  } catch (error) {
    next(error);
  }
};

const createWarehouse = async (req, res, next) => {
  try {
    const code = String(req.body.code).trim().toUpperCase();
    const name = String(req.body.name).trim();
    const dup = await Warehouse.findOne({ $or: [{ code }, { name: new RegExp(`^${escapeRegex(name)}$`, 'i') }] }).lean();
    if (dup) return errorResponse(res, 409, 'Warehouse code or name already exists.');

    if (req.body.isDefault) {
      await Warehouse.updateMany({}, { $set: { isDefault: false } });
    }

    const record = await Warehouse.create({
      code,
      name,
      type: req.body.type || 'branch',
      contactPerson: req.body.contactPerson || '',
      phone: req.body.phone || '',
      email: req.body.email || '',
      address: req.body.address || {},
      company: req.body.company || null,
      isDefault: Boolean(req.body.isDefault),
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
      notes: req.body.notes || '',
      createdBy: req.user._id,
    });

    return successResponse(res, 201, `Warehouse ${record.name} created.`, { record });
  } catch (error) {
    next(error);
  }
};

const updateWarehouse = async (req, res, next) => {
  try {
    const existing = await Warehouse.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Warehouse not found.');

    if (req.body.isDefault) {
      await Warehouse.updateMany({ _id: { $ne: existing._id } }, { $set: { isDefault: false } });
    }

    for (const f of ['code', 'name', 'type', 'contactPerson', 'phone', 'email', 'address', 'company', 'isDefault', 'isActive', 'notes']) {
      if (req.body[f] !== undefined) {
        existing[f] = f === 'company' && req.body[f] === '' ? null : req.body[f];
      }
    }
    await existing.save();

    return successResponse(res, 200, `Warehouse ${existing.name} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteWarehouse = async (req, res, next) => {
  try {
    const existing = await Warehouse.findById(req.params.id).lean();
    if (!existing) return errorResponse(res, 404, 'Warehouse not found.');
    if (existing.isDefault) {
      return errorResponse(res, 409, 'Default primary warehouse cannot be deleted.');
    }

    const activeStock = await WarehouseStock.countDocuments({
      warehouse: existing._id,
      $or: [{ availableQty: { $gt: 0 } }, { reservedQty: { $gt: 0 } }],
    });
    if (activeStock > 0) {
      return errorResponse(res, 409, 'Cannot delete warehouse holding active or reserved stock. Transfer stock out first.');
    }

    const activeTransfers = await StockTransfer.countDocuments({
      $or: [{ fromWarehouse: existing._id }, { toWarehouse: existing._id }],
      status: { $in: ['Pending', 'Approved', 'In Transit', 'Partially Received'] },
    });
    if (activeTransfers > 0) {
      return errorResponse(res, 409, 'Cannot delete warehouse referenced by active stock transfers.');
    }

    await WarehouseStock.deleteMany({ warehouse: existing._id });
    await Warehouse.findByIdAndDelete(existing._id);
    return successResponse(res, 200, `Warehouse ${existing.name} deleted.`);
  } catch (error) {
    next(error);
  }
};

// ── 3. Stock Transfers Management ─────────────────────────────────────────────

const resolveTransferItems = async (rawItems = [], session = null) => {
  const prodIds = [...new Set(rawItems.map((i) => String(i.product || '')).filter(Boolean))];
  const prods = await withSession(
    Product.find({ _id: { $in: prodIds } }).select('name sku unit itemType type purchasePrice').lean(),
    session
  );
  const pMap = new Map(prods.map((p) => [String(p._id), p]));

  let totalQuantity = 0;
  let totalValue = 0;
  const items = rawItems.map((raw) => {
    const prod = pMap.get(String(raw.product));
    if (!prod) {
      const err = new Error('Selected product was not found in Masters.');
      err.statusCode = 404;
      throw err;
    }
    if (prod.itemType === 'service' || prod.type === 'service') {
      const err = new Error(`Service item "${prod.name}" cannot be transferred between warehouses.`);
      err.statusCode = 400;
      throw err;
    }
    const qty = round2(Number(raw.quantity || 0));
    const unitCost = round2(Number(raw.unitCost ?? prod.purchasePrice ?? 0));
    const val = round2(qty * unitCost);
    totalQuantity = round2(totalQuantity + qty);
    totalValue = round2(totalValue + val);

    return {
      product: prod._id,
      productName: prod.name,
      sku: prod.sku || '',
      unit: prod.unit || 'pcs',
      quantity: qty,
      receivedQuantity: 0,
      unitCost,
      totalValue: val,
      notes: (raw.notes || '').trim(),
    };
  });

  return { items, totalQuantity, totalValue };
};

const getTransfers = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.warehouseId && req.query.warehouseId !== 'all') {
      filter.$or = [{ fromWarehouse: req.query.warehouseId }, { toWarehouse: req.query.warehouseId }];
    }
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ transferNumber: rx }, { fromWarehouseName: rx }, { toWarehouseName: rx }, { reference: rx }];
    }

    const [records, total, allTransfers] = await Promise.all([
      StockTransfer.find(filter)
        .sort({ transferDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('fromWarehouse', 'code name')
        .populate('toWarehouse', 'code name')
        .lean(),
      StockTransfer.countDocuments(filter),
      StockTransfer.find({}).select('status totalQuantity totalValue').lean(),
    ]);

    let inTransitCount = 0;
    let totalTransferQty = 0;
    for (const t of allTransfers) {
      if (['Approved', 'In Transit', 'Partially Received'].includes(t.status)) inTransitCount += 1;
      if (t.status !== 'Cancelled') totalTransferQty = round2(totalTransferQty + Number(t.totalQuantity || 0));
    }

    return successResponse(res, 200, 'Stock transfers retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allTransfers.length, inTransitCount, totalTransferQty },
    });
  } catch (error) {
    next(error);
  }
};

const createTransfer = async (req, res, next) => {
  try {
    if (String(req.body.fromWarehouse) === String(req.body.toWarehouse)) {
      return errorResponse(res, 400, 'Source and destination warehouses must be different.');
    }

    const isApprover = ['super_admin', 'admin', 'accountant'].includes(req.user?.role);
    const requestedStatus = ['Draft', 'Pending'].includes(req.body.status)
      ? req.body.status
      : isApprover && req.body.status === 'Approved'
      ? 'Approved'
      : 'Pending';

    const record = await runInTransaction(async (session) => {
      const [srcWh, dstWh] = await Promise.all([
        withSession(Warehouse.findById(req.body.fromWarehouse).lean(), session),
        withSession(Warehouse.findById(req.body.toWarehouse).lean(), session),
      ]);
      if (!srcWh || !dstWh) {
        const err = new Error('Source or destination warehouse not found.');
        err.statusCode = 404;
        throw err;
      }

      const calc = await resolveTransferItems(req.body.items, session);
      const transferNumber = await generateInventoryNumber(StockTransfer, 'transferNumber', 'TRF-2627-', session);

      // If created directly as Approved (by approver), validate & reserve source stock
      if (requestedStatus === 'Approved') {
        for (const it of calc.items) {
          const ws = await withSession(
            WarehouseStock.findOne({ warehouse: srcWh._id, product: it.product }),
            session
          );
          const freeQty = round2(Number(ws?.availableQty || 0) - Number(ws?.reservedQty || 0));
          if (freeQty < it.quantity - 0.0001) {
            const err = new Error(
              `Insufficient free stock for "${it.productName}" in ${srcWh.name} (Free: ${freeQty}, Requested: ${it.quantity}).`
            );
            err.statusCode = 400;
            throw err;
          }
          ws.reservedQty = round2(Number(ws.reservedQty || 0) + it.quantity);
          await ws.save(session ? { session } : undefined);
        }
      }

      const [doc] = await StockTransfer.create(
        [
          {
            transferNumber,
            transferDate: req.body.transferDate || new Date(),
            fromWarehouse: srcWh._id,
            fromWarehouseName: srcWh.name,
            toWarehouse: dstWh._id,
            toWarehouseName: dstWh.name,
            status: requestedStatus,
            ...calc,
            reference: req.body.reference || '',
            vehicleNumber: req.body.vehicleNumber || '',
            notes: req.body.notes || '',
            approvedBy: requestedStatus === 'Approved' ? req.user._id : null,
            approvedAt: requestedStatus === 'Approved' ? new Date() : null,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      await logInventoryAudit({
        action: requestedStatus === 'Approved' ? 'approve' : 'create',
        voucherType: 'transfer',
        voucherId: doc._id,
        voucherNumber: doc.transferNumber,
        details: `${srcWh.name} → ${dstWh.name} (${doc.status})`,
        amount: doc.totalValue,
        userId: req.user._id,
        session,
      });

      return doc;
    });

    return successResponse(res, 201, `Stock Transfer ${record.transferNumber} created (${record.status}).`, { record });
  } catch (error) {
    next(error);
  }
};

const updateTransfer = async (req, res, next) => {
  try {
    const existing = await StockTransfer.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Stock transfer not found.');
    if (!['Draft', 'Pending'].includes(existing.status)) {
      return errorResponse(res, 409, `Cannot edit transfer in ${existing.status} stage.`);
    }

    const fromWhId = req.body.fromWarehouse || existing.fromWarehouse;
    const toWhId = req.body.toWarehouse || existing.toWarehouse;
    if (String(fromWhId) === String(toWhId)) {
      return errorResponse(res, 400, 'Source and destination warehouses must be different.');
    }

    if (req.body.fromWarehouse) {
      const w = await Warehouse.findById(req.body.fromWarehouse).lean();
      if (!w) return errorResponse(res, 404, 'Source warehouse not found.');
      existing.fromWarehouse = w._id;
      existing.fromWarehouseName = w.name;
    }
    if (req.body.toWarehouse) {
      const w = await Warehouse.findById(req.body.toWarehouse).lean();
      if (!w) return errorResponse(res, 404, 'Destination warehouse not found.');
      existing.toWarehouse = w._id;
      existing.toWarehouseName = w.name;
    }
    if (req.body.items !== undefined) {
      const calc = await resolveTransferItems(req.body.items);
      Object.assign(existing, calc);
    }
    for (const f of ['transferDate', 'reference', 'vehicleNumber', 'notes']) {
      if (req.body[f] !== undefined) existing[f] = req.body[f];
    }
    if (req.body.status && ['Draft', 'Pending'].includes(req.body.status)) {
      existing.status = req.body.status;
    }
    await existing.save();

    return successResponse(res, 200, `Stock Transfer ${existing.transferNumber} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const deleteTransfer = async (req, res, next) => {
  try {
    const existing = await StockTransfer.findById(req.params.id).lean();
    if (!existing) return errorResponse(res, 404, 'Stock transfer not found.');
    if (existing.stockDispatched || ['In Transit', 'Partially Received', 'Received'].includes(existing.status)) {
      return errorResponse(res, 409, 'Dispatched or received transfers cannot be deleted.');
    }
    if (existing.status === 'Approved') {
      return errorResponse(res, 409, 'Cancel Approved transfer before deleting so reserved stock is released.');
    }
    await StockTransfer.findByIdAndDelete(existing._id);
    return successResponse(res, 200, `Transfer ${existing.transferNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

const dispatchTransferInternal = async (transfer, userId, session = null) => {
  if (transfer.stockDispatched) {
    const err = new Error(`Transfer ${transfer.transferNumber} is already dispatched.`);
    err.statusCode = 409;
    throw err;
  }

  for (const it of transfer.items) {
    // Deduct from source warehouse & release reservation made during Approval
    const ws = await withSession(
      WarehouseStock.findOne({ warehouse: transfer.fromWarehouse, product: it.product }).lean(),
      session
    );
    const reservedRelease = Math.min(Number(ws?.reservedQty || 0), it.quantity);

    await applyWarehouseStockChange({
      warehouseId: transfer.fromWarehouse,
      productId: it.product,
      deltaAvailable: -it.quantity,
      deltaReserved: -reservedRelease,
      allowNegative: false,
      voucherType: 'transfer_out',
      voucherId: transfer._id,
      voucherNumber: transfer.transferNumber,
      fromLocation: transfer.fromWarehouseName,
      toLocation: transfer.toWarehouseName,
      rate: it.unitCost,
      reason: 'Warehouse Stock Transfer Dispatch',
      notes: `Dispatched to ${transfer.toWarehouseName}`,
      userId,
      session,
    });
  }

  transfer.stockDispatched = true;
  transfer.dispatchedAt = new Date();
  transfer.status = 'In Transit';
};

const updateTransferStatus = async (req, res, next) => {
  try {
    const targetStatus = req.body.status;
    if (!['Pending', 'Approved', 'In Transit', 'Cancelled'].includes(targetStatus)) {
      return errorResponse(res, 400, 'Allowed status transitions: Pending, Approved, In Transit, Cancelled.');
    }

    const record = await runInTransaction(async (session) => {
      const tr = await withSession(StockTransfer.findById(req.params.id), session);
      if (!tr) {
        const err = new Error('Stock transfer not found.');
        err.statusCode = 404;
        throw err;
      }
      if (['Received', 'Partially Received'].includes(tr.status)) {
        const err = new Error(`Transfer ${tr.transferNumber} already has received stock and cannot change to ${targetStatus}.`);
        err.statusCode = 409;
        throw err;
      }
      if (tr.status === 'Cancelled') {
        const err = new Error('Cancelled transfers cannot be reopened.');
        err.statusCode = 409;
        throw err;
      }

      if (targetStatus === 'Approved') {
        if (!['Draft', 'Pending'].includes(tr.status)) {
          const err = new Error(`Cannot approve transfer in ${tr.status} status.`);
          err.statusCode = 409;
          throw err;
        }
        for (const it of tr.items) {
          const ws = await withSession(
            WarehouseStock.findOne({ warehouse: tr.fromWarehouse, product: it.product }),
            session
          );
          const freeQty = round2(Number(ws?.availableQty || 0) - Number(ws?.reservedQty || 0));
          if (freeQty < it.quantity - 0.0001) {
            const err = new Error(
              `Insufficient free stock for "${it.productName}" in ${tr.fromWarehouseName} (Free: ${freeQty}, Required: ${it.quantity}).`
            );
            err.statusCode = 400;
            throw err;
          }
          ws.reservedQty = round2(Number(ws.reservedQty || 0) + it.quantity);
          await ws.save(session ? { session } : undefined);
        }
        tr.status = 'Approved';
        tr.approvedBy = req.user._id;
        tr.approvedAt = new Date();
      } else if (targetStatus === 'In Transit') {
        if (tr.status !== 'Approved') {
          const err = new Error('Transfer must be Approved before dispatching to In Transit.');
          err.statusCode = 409;
          throw err;
        }
        await dispatchTransferInternal(tr, req.user._id, session);
      } else if (targetStatus === 'Cancelled') {
        if (tr.stockDispatched) {
          // Restore source warehouse if cancelled while In Transit (before any receipt)
          for (const it of tr.items) {
            await applyWarehouseStockChange({
              warehouseId: tr.fromWarehouse,
              productId: it.product,
              deltaAvailable: it.quantity,
              voucherType: 'transfer_cancel_restore',
              voucherId: tr._id,
              voucherNumber: tr.transferNumber,
              fromLocation: tr.toWarehouseName,
              toLocation: tr.fromWarehouseName,
              rate: it.unitCost,
              reason: 'Cancelled In-Transit Transfer',
              notes: `Restored stock to ${tr.fromWarehouseName}`,
              userId: req.user._id,
              session,
            });
          }
        } else if (tr.status === 'Approved') {
          for (const it of tr.items) {
            const ws = await withSession(
              WarehouseStock.findOne({ warehouse: tr.fromWarehouse, product: it.product }),
              session
            );
            if (ws) {
              ws.reservedQty = Math.max(0, round2(Number(ws.reservedQty || 0) - it.quantity));
              await ws.save(session ? { session } : undefined);
            }
          }
        }
        tr.status = 'Cancelled';
      } else {
        tr.status = targetStatus;
      }

      await tr.save(session ? { session } : undefined);
      await logInventoryAudit({
        action: targetStatus === 'Approved' ? 'approve' : targetStatus === 'In Transit' ? 'dispatch' : 'cancel',
        voucherType: 'transfer',
        voucherId: tr._id,
        voucherNumber: tr.transferNumber,
        details: `Transfer moved to ${tr.status}`,
        amount: tr.totalValue,
        userId: req.user._id,
        session,
      });

      return tr;
    });

    return successResponse(res, 200, `Transfer ${record.transferNumber} marked ${record.status}.`, { record });
  } catch (error) {
    next(error);
  }
};

const receiveTransfer = async (req, res, next) => {
  try {
    const record = await runInTransaction(async (session) => {
      const tr = await withSession(StockTransfer.findById(req.params.id), session);
      if (!tr) {
        const err = new Error('Stock transfer not found.');
        err.statusCode = 404;
        throw err;
      }
      if (tr.status === 'Received' || tr.stockCompleted) {
        const err = new Error(`Transfer ${tr.transferNumber} is already completely received.`);
        err.statusCode = 409;
        throw err;
      }
      if (!['Approved', 'In Transit', 'Partially Received'].includes(tr.status)) {
        const err = new Error(`Transfer must be Approved or In Transit before receiving (current: ${tr.status}).`);
        err.statusCode = 409;
        throw err;
      }

      // If receiving straight from Approved, atomically dispatch source warehouse first
      if (tr.status === 'Approved' && !tr.stockDispatched) {
        await dispatchTransferInternal(tr, req.user._id, session);
      }

      let receivedAny = false;
      for (const reqItem of req.body.items || []) {
        const line =
          (reqItem.itemId && tr.items.id(reqItem.itemId)) ||
          tr.items.find((i) => String(i.product) === String(reqItem.product));
        if (!line) {
          const err = new Error('Requested item does not belong to this transfer.');
          err.statusCode = 400;
          throw err;
        }
        const qty = round2(Number(reqItem.quantity || 0));
        if (qty <= 0) continue;

        const remaining = round2(Number(line.quantity) - Number(line.receivedQuantity || 0));
        if (qty > remaining + 0.0001) {
          const err = new Error(
            `Receive quantity (${qty}) for "${line.productName}" exceeds pending quantity (${remaining}).`
          );
          err.statusCode = 400;
          throw err;
        }

        // Prevent duplicate movement check collision across multi-batch partial receives by omitting strict voucherId dup only if Partially Received,
        // while keeping voucherType='transfer_in' auditability (we track cumulative receivedQuantity strictly above!)
        await applyWarehouseStockChange({
          warehouseId: tr.toWarehouse,
          productId: line.product,
          deltaAvailable: qty,
          voucherType: 'transfer_in',
          voucherId: tr.receivedQuantity > 0 || tr.status === 'Partially Received' ? null : tr._id,
          voucherNumber: tr.transferNumber,
          fromLocation: tr.fromWarehouseName,
          toLocation: tr.toWarehouseName,
          rate: line.unitCost,
          reason: 'Warehouse Stock Transfer Receipt',
          notes: `Received from ${tr.fromWarehouseName}`,
          userId: req.user._id,
          session,
        });

        line.receivedQuantity = round2(Number(line.receivedQuantity || 0) + qty);
        receivedAny = true;
      }

      if (!receivedAny) {
        const err = new Error('Enter a positive received quantity for at least one transfer item.');
        err.statusCode = 400;
        throw err;
      }

      const allComplete = tr.items.every((i) => Number(i.receivedQuantity || 0) >= Number(i.quantity) - 0.0001);
      tr.status = allComplete ? 'Received' : 'Partially Received';
      tr.stockCompleted = allComplete;
      tr.receivedBy = req.user._id;
      tr.receivedAt = new Date();
      await tr.save(session ? { session } : undefined);

      await logInventoryAudit({
        action: 'receive',
        voucherType: 'transfer',
        voucherId: tr._id,
        voucherNumber: tr.transferNumber,
        details: `Transfer ${tr.status} at ${tr.toWarehouseName}`,
        amount: tr.totalValue,
        userId: req.user._id,
        session,
      });

      return tr;
    });

    return successResponse(res, 200, `Transfer ${record.transferNumber} marked ${record.status}.`, { record });
  } catch (error) {
    next(error);
  }
};

// ── 4. Stock Adjustments & Approval Workflow ──────────────────────────────────

const resolveAdjustmentItems = async (warehouseId, rawItems = [], session = null) => {
  const prodIds = [...new Set(rawItems.map((i) => String(i.product || '')).filter(Boolean))];
  const [prods, wsRows] = await Promise.all([
    withSession(
      Product.find({ _id: { $in: prodIds } }).select('name sku unit itemType type purchasePrice currentStock').lean(),
      session
    ),
    withSession(
      WarehouseStock.find({ warehouse: warehouseId, product: { $in: prodIds } }).lean(),
      session
    ),
  ]);

  const pMap = new Map(prods.map((p) => [String(p._id), p]));
  const wsMap = new Map(wsRows.map((w) => [String(w.product), w]));

  let totalQuantity = 0;
  let totalValue = 0;
  const items = rawItems.map((raw) => {
    const prod = pMap.get(String(raw.product));
    if (!prod) {
      const err = new Error('Selected product does not exist in Masters.');
      err.statusCode = 404;
      throw err;
    }
    if (prod.itemType === 'service' || prod.type === 'service') {
      const err = new Error(`Service item "${prod.name}" cannot be adjusted in Inventory.`);
      err.statusCode = 400;
      throw err;
    }
    const ws = wsMap.get(String(prod._id));
    const currentQty = round2(ws ? ws.availableQty : prod.currentStock || 0);
    const qty = round2(Number(raw.quantity || 0));
    const unitCost = round2(Number(raw.unitCost ?? prod.purchasePrice ?? 0));
    const val = round2(qty * unitCost);
    totalQuantity = round2(totalQuantity + qty);
    totalValue = round2(totalValue + val);

    return {
      product: prod._id,
      productName: prod.name,
      sku: prod.sku || '',
      unit: prod.unit || 'pcs',
      currentQtyAtEntry: currentQty,
      quantity: qty,
      unitCost,
      totalValue: val,
      markDamaged: Boolean(raw.markDamaged),
      lineNotes: (raw.lineNotes || '').trim(),
    };
  });

  return { items, totalQuantity, totalValue };
};

const postAdjustmentInternal = async (adj, userId, session = null) => {
  if (adj.stockPosted || adj.status === 'Posted') {
    const err = new Error(`Stock Adjustment ${adj.adjustmentNumber} is already posted.`);
    err.statusCode = 409;
    throw err;
  }

  const isIncrease = ['increase', 'opening_entry'].includes(adj.adjustmentType);
  for (const it of adj.items) {
    const delta = isIncrease ? it.quantity : -it.quantity;
    const addDamaged = !isIncrease && (it.markDamaged || adj.adjustmentType === 'damage_writeoff') ? it.quantity : 0;

    await applyWarehouseStockChange({
      warehouseId: adj.warehouse,
      productId: it.product,
      deltaAvailable: delta,
      deltaDamaged: addDamaged,
      allowNegative: Boolean(adj.allowNegative),
      voucherType: 'adjustment',
      voucherId: adj._id,
      voucherNumber: adj.adjustmentNumber,
      rate: it.unitCost,
      reason: adj.reason,
      notes: adj.notes || `${adj.adjustmentType} (${adj.reason})`,
      userId,
      session,
    });
  }

  adj.stockPosted = true;
  adj.status = 'Posted';
  adj.postedBy = userId;
  adj.postedAt = new Date();
  if (!adj.approvedBy) {
    adj.approvedBy = userId;
    adj.approvedAt = new Date();
  }
  await adj.save(session ? { session } : undefined);

  await logInventoryAudit({
    action: 'post',
    voucherType: 'adjustment',
    voucherId: adj._id,
    voucherNumber: adj.adjustmentNumber,
    details: `Posted ${adj.adjustmentType} (${adj.reason}) in ${adj.warehouseName}`,
    amount: adj.totalValue,
    userId,
    session,
  });
};

const getAdjustments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
    if (req.query.warehouseId && req.query.warehouseId !== 'all') filter.warehouse = req.query.warehouseId;
    const search = (req.query.search || '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ adjustmentNumber: rx }, { warehouseName: rx }, { reason: rx }, { notes: rx }];
    }

    const [records, total, allAdj] = await Promise.all([
      StockAdjustment.find(filter)
        .sort({ adjustmentDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('warehouse', 'code name')
        .lean(),
      StockAdjustment.countDocuments(filter),
      StockAdjustment.find({}).select('status totalQuantity totalValue').lean(),
    ]);

    let pendingCount = 0;
    let postedValue = 0;
    for (const a of allAdj) {
      if (['Draft', 'Pending Approval', 'Approved'].includes(a.status)) pendingCount += 1;
      if (a.status === 'Posted') postedValue = round2(postedValue + Number(a.totalValue || 0));
    }

    return successResponse(res, 200, 'Stock adjustments retrieved successfully.', {
      records,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
      summary: { total: allAdj.length, pendingCount, postedValue },
    });
  } catch (error) {
    next(error);
  }
};

const createAdjustment = async (req, res, next) => {
  try {
    const isApprover = ['super_admin', 'admin', 'accountant'].includes(req.user?.role);
    const wantPostNow = Boolean(req.body.postImmediately) && isApprover;
    const initialStatus =
      req.body.status === 'Draft'
        ? 'Draft'
        : isApprover && req.body.status === 'Approved'
        ? 'Approved'
        : 'Pending Approval';

    const record = await runInTransaction(async (session) => {
      const wh = await withSession(Warehouse.findById(req.body.warehouse).lean(), session);
      if (!wh) {
        const err = new Error('Selected warehouse was not found.');
        err.statusCode = 404;
        throw err;
      }

      const calc = await resolveAdjustmentItems(wh._id, req.body.items, session);
      const adjustmentNumber = await generateInventoryNumber(StockAdjustment, 'adjustmentNumber', 'ADJ-2627-', session);

      const [doc] = await StockAdjustment.create(
        [
          {
            adjustmentNumber,
            adjustmentDate: req.body.adjustmentDate || new Date(),
            warehouse: wh._id,
            warehouseName: wh.name,
            adjustmentType: req.body.adjustmentType || 'increase',
            reason: req.body.reason || 'Stock Correction',
            allowNegative: Boolean(req.body.allowNegative),
            status: initialStatus,
            ...calc,
            notes: req.body.notes || '',
            approvedBy: initialStatus === 'Approved' ? req.user._id : null,
            approvedAt: initialStatus === 'Approved' ? new Date() : null,
            createdBy: req.user._id,
          },
        ],
        session ? { session } : undefined
      );

      if (wantPostNow) {
        await postAdjustmentInternal(doc, req.user._id, session);
      } else {
        await logInventoryAudit({
          action: 'create',
          voucherType: 'adjustment',
          voucherId: doc._id,
          voucherNumber: doc.adjustmentNumber,
          details: `Created ${doc.adjustmentType} adjustment (${doc.status})`,
          amount: doc.totalValue,
          userId: req.user._id,
          session,
        });
      }

      return doc;
    });

    return successResponse(res, 201, `Stock Adjustment ${record.adjustmentNumber} (${record.status}).`, { record });
  } catch (error) {
    next(error);
  }
};

const updateAdjustment = async (req, res, next) => {
  try {
    const existing = await StockAdjustment.findById(req.params.id);
    if (!existing) return errorResponse(res, 404, 'Stock adjustment not found.');
    if (!['Draft', 'Pending Approval'].includes(existing.status)) {
      return errorResponse(res, 409, `Cannot edit stock adjustment in ${existing.status} stage.`);
    }

    if (req.body.warehouse) {
      const wh = await Warehouse.findById(req.body.warehouse).lean();
      if (!wh) return errorResponse(res, 404, 'Warehouse not found.');
      existing.warehouse = wh._id;
      existing.warehouseName = wh.name;
    }
    if (req.body.items !== undefined) {
      const calc = await resolveAdjustmentItems(existing.warehouse, req.body.items);
      Object.assign(existing, calc);
    }
    for (const f of ['adjustmentDate', 'adjustmentType', 'reason', 'allowNegative', 'notes']) {
      if (req.body[f] !== undefined) existing[f] = req.body[f];
    }
    if (req.body.status && ['Draft', 'Pending Approval'].includes(req.body.status)) {
      existing.status = req.body.status;
    }
    await existing.save();

    return successResponse(res, 200, `Stock Adjustment ${existing.adjustmentNumber} updated.`, { record: existing });
  } catch (error) {
    next(error);
  }
};

const approveAdjustment = async (req, res, next) => {
  try {
    const adj = await StockAdjustment.findById(req.params.id);
    if (!adj) return errorResponse(res, 404, 'Stock adjustment not found.');
    if (adj.stockPosted || adj.status === 'Posted') {
      return errorResponse(res, 409, `Adjustment ${adj.adjustmentNumber} is already posted.`);
    }
    if (!['Draft', 'Pending Approval'].includes(adj.status)) {
      return errorResponse(res, 409, `Cannot approve adjustment in ${adj.status} status.`);
    }

    adj.status = 'Approved';
    adj.approvedBy = req.user._id;
    adj.approvedAt = new Date();
    await adj.save();

    if (req.body?.postImmediately) {
      const posted = await runInTransaction(async (session) => {
        const fresh = await withSession(StockAdjustment.findById(adj._id), session);
        await postAdjustmentInternal(fresh, req.user._id, session);
        return fresh;
      });
      return successResponse(res, 200, `Adjustment ${posted.adjustmentNumber} approved & posted.`, { record: posted });
    }

    await logInventoryAudit({
      action: 'approve',
      voucherType: 'adjustment',
      voucherId: adj._id,
      voucherNumber: adj.adjustmentNumber,
      details: `Approved ${adj.adjustmentType} (${adj.reason})`,
      amount: adj.totalValue,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Adjustment ${adj.adjustmentNumber} approved. Ready to post.`, { record: adj });
  } catch (error) {
    next(error);
  }
};

const postAdjustment = async (req, res, next) => {
  try {
    const record = await runInTransaction(async (session) => {
      const adj = await withSession(StockAdjustment.findById(req.params.id), session);
      if (!adj) {
        const err = new Error('Stock adjustment not found.');
        err.statusCode = 404;
        throw err;
      }
      if (adj.status !== 'Approved' && !adj.stockPosted) {
        const err = new Error('Adjustment must be Approved before posting stock changes.');
        err.statusCode = 409;
        throw err;
      }
      await postAdjustmentInternal(adj, req.user._id, session);
      return adj;
    });

    return successResponse(res, 200, `Stock Adjustment ${record.adjustmentNumber} posted cleanly.`, { record });
  } catch (error) {
    next(error);
  }
};

const rejectAdjustment = async (req, res, next) => {
  try {
    const adj = await StockAdjustment.findById(req.params.id);
    if (!adj) return errorResponse(res, 404, 'Stock adjustment not found.');
    if (adj.stockPosted || adj.status === 'Posted') {
      return errorResponse(res, 409, 'Posted stock adjustments cannot be rejected.');
    }
    adj.status = 'Rejected';
    adj.rejectedReason = req.body?.reason || 'Rejected by approver';
    await adj.save();

    await logInventoryAudit({
      action: 'reject',
      voucherType: 'adjustment',
      voucherId: adj._id,
      voucherNumber: adj.adjustmentNumber,
      details: adj.rejectedReason,
      amount: adj.totalValue,
      userId: req.user._id,
    });

    return successResponse(res, 200, `Adjustment ${adj.adjustmentNumber} rejected.`, { record: adj });
  } catch (error) {
    next(error);
  }
};

const deleteAdjustment = async (req, res, next) => {
  try {
    const adj = await StockAdjustment.findById(req.params.id).lean();
    if (!adj) return errorResponse(res, 404, 'Stock adjustment not found.');
    if (adj.stockPosted || adj.status === 'Posted') {
      return errorResponse(res, 409, 'Posted stock adjustments cannot be deleted. Create an offsetting correction adjustment instead.');
    }
    await StockAdjustment.findByIdAndDelete(adj._id);
    return successResponse(res, 200, `Adjustment ${adj.adjustmentNumber} deleted.`);
  } catch (error) {
    next(error);
  }
};

// ── 5. Idempotent Sync with Purchase GRNs & Sales Invoices ───────────────────

const syncModuleInventory = async (req, res, next) => {
  try {
    const defaultWh = await ensureDefaultWarehouseAndStock(req.user._id);
    if (!defaultWh) return errorResponse(res, 400, 'Create a Warehouse first.');

    const [grns, invoices] = await Promise.all([
      PurchaseGrn.find({ status: 'Confirmed' }).lean(),
      Sale.find({ saleType: 'invoice', status: { $ne: 'draft' } }).lean(),
    ]);

    let syncedCount = 0;
    for (const g of grns) {
      for (const it of g.items || []) {
        if (!it.product) continue;
        const exists = await StockMovement.findOne({ voucherType: 'grn', voucherId: g._id, product: it.product }).lean();
        if (exists) continue;
        await applyWarehouseStockChange({
          warehouseId: defaultWh._id,
          productId: it.product,
          deltaAvailable: Number(it.quantity || 0),
          voucherType: 'grn',
          voucherId: g._id,
          voucherNumber: g.grnNumber,
          rate: it.rate,
          notes: `Synced GRN ${g.grnNumber}`,
          userId: req.user._id,
        });
        syncedCount += 1;
      }
    }

    for (const inv of invoices) {
      for (const it of inv.items || []) {
        if (!it.product) continue;
        const exists = await StockMovement.findOne({ voucherType: 'sales_invoice', voucherId: inv._id, product: it.product }).lean();
        if (exists) continue;
        const prod = await Product.findById(it.product).select('itemType type purchasePrice').lean();
        if (!prod || prod.itemType === 'service' || prod.type === 'service') continue;
        // Record audit movement row without double-deducting Product.currentStock since Sale already adjusted Product.currentStock when issued
        await StockMovement.create({
          product: it.product,
          productName: it.name || 'Item',
          sku: it.sku || '',
          movementType: 'outward',
          voucherType: 'sales_invoice',
          voucherId: inv._id,
          voucherNumber: inv.invoiceNumber,
          date: inv.invoiceDate || inv.createdAt || new Date(),
          quantity: Number(it.quantity || 0),
          unit: it.unit || 'pcs',
          rate: Number(prod.purchasePrice || it.rate || 0),
          totalValue: round2(Number(it.quantity || 0) * Number(prod.purchasePrice || it.rate || 0)),
          balanceAfter: 0,
          warehouse: defaultWh._id,
          location: defaultWh.name,
          notes: `Synced Sales Invoice ${inv.invoiceNumber}`,
          createdBy: inv.createdBy || req.user._id,
        });
        syncedCount += 1;
      }
    }

    return successResponse(
      res,
      200,
      syncedCount > 0
        ? `Synced ${syncedCount} unlogged Sales/GRN stock movement(s).`
        : 'All Sales Invoices & Purchase GRNs are already synced with Inventory.'
    );
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const logs = await AuditLog.find({ module: 'inventory' })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('performedBy', 'name email role')
      .lean();
    return successResponse(res, 200, 'Inventory audit logs retrieved.', { logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInventoryLookups,
  getStockOverview,
  getStockMovements,
  createStockEntry,
  updateStockThresholds,
  getWarehouses,
  getWarehouseStockReport,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getTransfers,
  createTransfer,
  updateTransfer,
  deleteTransfer,
  updateTransferStatus,
  receiveTransfer,
  getAdjustments,
  createAdjustment,
  updateAdjustment,
  approveAdjustment,
  postAdjustment,
  rejectAdjustment,
  deleteAdjustment,
  syncModuleInventory,
  getAuditLogs,
};

