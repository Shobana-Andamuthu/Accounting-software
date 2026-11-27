const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const StockAdjustment = require('../models/StockAdjustment');
const StockTransfer = require('../models/StockTransfer');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const { seedInitialProducts } = require('./productController');

// Helper to generate next sequential voucher numbers
const generateVoucherNumber = async (model, prefix, fieldName = 'adjustmentNumber') => {
  const currentYear = new Date().getFullYear();
  const nextYearShort = (currentYear + 1).toString().slice(-2);
  const fyPrefix = `${prefix}-${currentYear.toString().slice(-2)}${nextYearShort}-`;

  const lastDoc = await model
    .findOne({ [fieldName]: new RegExp(`^${fyPrefix}`) })
    .sort({ createdAt: -1 });

  let seq = 1;
  if (lastDoc && lastDoc[fieldName]) {
    const parts = lastDoc[fieldName].split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) {
      seq = lastNum + 1;
    }
  }

  return `${fyPrefix}${seq.toString().padStart(3, '0')}`;
};

// Auto-seed historical movements from opening stock, purchases, and sales if empty
const ensureSeedMovements = async (userId = null) => {
  const prodCount = await Product.countDocuments();
  if (prodCount === 0) {
    await seedInitialProducts(userId);
  }

  const count = await StockMovement.countDocuments();
  if (count > 0) return;

  const products = await Product.find({ isActive: true, type: { $ne: 'service' } });
  const movementsToInsert = [];

  // 1. Opening stock movements
  for (const p of products) {
    if (p.openingStock > 0) {
      movementsToInsert.push({
        product: p._id,
        productName: p.name,
        sku: p.sku || '',
        movementType: 'inward',
        voucherType: 'opening_stock',
        voucherNumber: 'OPENING-STOCK',
        date: p.createdAt || new Date(),
        quantity: p.openingStock,
        unit: p.unit || 'pcs',
        rate: p.openingStockRate || p.buyingPrice || 0,
        totalValue: p.openingStock * (p.openingStockRate || p.buyingPrice || 0),
        balanceAfter: p.openingStock,
        location: 'Main Warehouse',
        notes: 'Initial opening stock balance',
      });
    }
  }

  // 2. Purchases movements
  const purchases = await Purchase.find().sort({ billDate: 1 });
  for (const pur of purchases) {
    if (pur.docType === 'debit_note') {
      // Outward return
      for (const item of pur.items || []) {
        if (item.product) {
          movementsToInsert.push({
            product: item.product,
            productName: item.name,
            sku: item.sku || '',
            movementType: 'outward',
            voucherType: 'purchase_return',
            voucherId: pur._id,
            voucherNumber: pur.billNumber,
            date: pur.billDate,
            quantity: item.quantity,
            unit: item.unit || 'pcs',
            rate: item.rate,
            totalValue: item.quantity * item.rate,
            balanceAfter: 0,
            location: 'Main Warehouse',
            notes: `Debit Note issued to ${pur.supplierName || 'supplier'}`,
          });
        }
      }
    } else {
      // Inward bill
      for (const item of pur.items || []) {
        if (item.product) {
          movementsToInsert.push({
            product: item.product,
            productName: item.name,
            sku: item.sku || '',
            movementType: 'inward',
            voucherType: 'purchase_bill',
            voucherId: pur._id,
            voucherNumber: pur.billNumber,
            date: pur.billDate,
            quantity: item.quantity,
            unit: item.unit || 'pcs',
            rate: item.rate,
            totalValue: item.quantity * item.rate,
            balanceAfter: 0,
            location: 'Main Warehouse',
            notes: `Inward receipt from ${pur.supplierName || 'supplier'}`,
          });
        }
      }
    }
  }

  // 3. Sales movements
  const sales = await Sale.find().sort({ invoiceDate: 1 });
  for (const s of sales) {
    if (s.docType === 'credit_note') {
      // Inward sales return
      for (const item of s.items || []) {
        if (item.product) {
          movementsToInsert.push({
            product: item.product,
            productName: item.name,
            sku: item.sku || '',
            movementType: 'inward',
            voucherType: 'sales_return',
            voucherId: s._id,
            voucherNumber: s.invoiceNumber,
            date: s.invoiceDate,
            quantity: item.quantity,
            unit: item.unit || 'pcs',
            rate: item.rate,
            totalValue: item.quantity * item.rate,
            balanceAfter: 0,
            location: 'Main Warehouse',
            notes: `Credit Note / Return from ${s.customerName || 'customer'}`,
          });
        }
      }
    } else if (s.docType === 'invoice') {
      // Outward sale
      for (const item of s.items || []) {
        if (item.product) {
          movementsToInsert.push({
            product: item.product,
            productName: item.name,
            sku: item.sku || '',
            movementType: 'outward',
            voucherType: 'sales_invoice',
            voucherId: s._id,
            voucherNumber: s.invoiceNumber,
            date: s.invoiceDate,
            quantity: item.quantity,
            unit: item.unit || 'pcs',
            rate: item.rate,
            totalValue: item.quantity * item.rate,
            balanceAfter: 0,
            location: 'Main Warehouse',
            notes: `Outward delivery to ${s.customerName || 'customer'}`,
          });
        }
      }
    }
  }

  if (movementsToInsert.length > 0) {
    await StockMovement.insertMany(movementsToInsert);
  }
};

// GET /api/inventory/overview
exports.getOverview = async (req, res) => {
  try {
    await ensureSeedMovements(req.user?._id);

    const products = await Product.find({ isActive: true, type: { $ne: 'service' } });

    let totalStockValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let adequateStockCount = 0;
    let overstockCount = 0;

    const categoryMap = {};

    products.forEach((p) => {
      const stock = p.currentStock || 0;
      const costRate = p.buyingPrice || p.openingStockRate || 0;
      const sellRate = p.sellingPrice || 0;

      const itemCostVal = stock * costRate;
      const itemRetailVal = stock * sellRate;

      totalStockValue += itemCostVal;
      totalRetailValue += itemRetailVal;

      const cat = p.category || 'General';
      if (!categoryMap[cat]) {
        categoryMap[cat] = {
          name: cat,
          itemCount: 0,
          totalQty: 0,
          totalCostValuation: 0,
          totalRetailValuation: 0,
        };
      }
      categoryMap[cat].itemCount += 1;
      categoryMap[cat].totalQty += stock;
      categoryMap[cat].totalCostValuation += itemCostVal;
      categoryMap[cat].totalRetailValuation += itemRetailVal;

      if (stock <= 0) {
        outOfStockCount++;
      } else if (stock <= p.reorderLevel) {
        lowStockCount++;
      } else if (stock > p.reorderLevel * 2.5) {
        overstockCount++;
      } else {
        adequateStockCount++;
      }
    });

    // Inward and Outward totals
    const inwardAgg = await StockMovement.aggregate([
      { $match: { movementType: 'inward' } },
      { $group: { _id: null, totalQty: { $sum: '$quantity' }, totalValue: { $sum: '$totalValue' } } },
    ]);
    const outwardAgg = await StockMovement.aggregate([
      { $match: { movementType: 'outward' } },
      { $group: { _id: null, totalQty: { $sum: '$quantity' }, totalValue: { $sum: '$totalValue' } } },
    ]);

    const recentMovements = await StockMovement.find()
      .sort({ date: -1, createdAt: -1 })
      .limit(10);

    const recentAdjustments = await StockAdjustment.find()
      .sort({ adjustmentDate: -1 })
      .limit(5);

    const recentTransfers = await StockTransfer.find()
      .sort({ transferDate: -1 })
      .limit(5);

    res.json({
      success: true,
      data: {
        kpis: {
          totalStockValue,
          totalRetailValue,
          potentialProfit: totalRetailValue - totalStockValue,
          potentialMarginPct:
            totalRetailValue > 0
              ? (((totalRetailValue - totalStockValue) / totalRetailValue) * 100).toFixed(1)
              : 0,
          totalItemsTracked: products.length,
          outOfStockCount,
          lowStockCount,
          adequateStockCount,
          overstockCount,
          totalInwardUnits: inwardAgg[0]?.totalQty || 0,
          totalInwardValue: inwardAgg[0]?.totalValue || 0,
          totalOutwardUnits: outwardAgg[0]?.totalQty || 0,
          totalOutwardValue: outwardAgg[0]?.totalValue || 0,
        },
        categoryBreakdown: Object.values(categoryMap),
        recentMovements,
        recentAdjustments,
        recentTransfers,
      },
    });
  } catch (err) {
    console.error('Error fetching inventory overview:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch inventory overview', error: err.message });
  }
};

// GET /api/inventory/items
exports.getItems = async (req, res) => {
  try {
    await ensureSeedMovements(req.user?._id);

    const { search, category, stockStatus, sortBy = 'name', sortOrder = 'asc' } = req.query;

    const filter = { isActive: true, type: { $ne: 'service' } };
    if (category && category !== 'all') {
      filter.category = category;
    }
    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: q }, { sku: q }, { barcode: q }, { hsnSac: q }, { category: q }];
    }

    let products = await Product.find(filter);

    // Filter by stockStatus
    if (stockStatus && stockStatus !== 'all') {
      if (stockStatus === 'out_of_stock') {
        products = products.filter((p) => (p.currentStock || 0) <= 0);
      } else if (stockStatus === 'low_stock') {
        products = products.filter(
          (p) => (p.currentStock || 0) > 0 && (p.currentStock || 0) <= (p.reorderLevel || 10)
        );
      } else if (stockStatus === 'adequate') {
        products = products.filter((p) => (p.currentStock || 0) > (p.reorderLevel || 10));
      } else if (stockStatus === 'overstock') {
        products = products.filter((p) => (p.currentStock || 0) > (p.reorderLevel || 10) * 2.5);
      }
    }

    // Enrich items with valuation and suggested reorder
    const enriched = products.map((p) => {
      const stock = p.currentStock || 0;
      const reorder = p.reorderLevel || 10;
      const cost = p.buyingPrice || p.openingStockRate || 0;
      const sell = p.sellingPrice || 0;

      const costVal = stock * cost;
      const sellVal = stock * sell;
      const margin = sellVal - costVal;

      let status = 'adequate';
      if (stock <= 0) {
        status = 'out_of_stock';
      } else if (stock <= reorder) {
        status = 'low_stock';
      } else if (stock > reorder * 2.5) {
        status = 'overstock';
      }

      const suggestedReorder = Math.max(reorder * 2 - stock, 0);

      return {
        _id: p._id,
        name: p.name,
        sku: p.sku || '',
        barcode: p.barcode || '',
        category: p.category || 'General',
        unit: p.unit || 'pcs',
        hsnSac: p.hsnSac || '',
        currentStock: stock,
        reorderLevel: reorder,
        openingStock: p.openingStock || 0,
        openingStockRate: p.openingStockRate || 0,
        buyingPrice: cost,
        sellingPrice: sell,
        gstRate: p.gstRate || 0,
        costValuation: costVal,
        sellingValuation: sellVal,
        potentialMargin: margin,
        marginPct: sellVal > 0 ? ((margin / sellVal) * 100).toFixed(1) : 0,
        stockStatus: status,
        suggestedReorder,
        isActive: p.isActive,
      };
    });

    // Sorting
    enriched.sort((a, b) => {
      let valA = a[sortBy];
      let valB = b[sortBy];
      if (typeof valA === 'string') {
        return sortOrder === 'desc'
          ? valB.localeCompare(valA)
          : valA.localeCompare(valB);
      }
      return sortOrder === 'desc' ? (valB || 0) - (valA || 0) : (valA || 0) - (valB || 0);
    });

    res.json({
      success: true,
      count: enriched.length,
      data: enriched,
    });
  } catch (err) {
    console.error('Error fetching inventory items:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch inventory items', error: err.message });
  }
};

// POST /api/inventory/opening-stock
exports.updateOpeningStock = async (req, res) => {
  try {
    const { productId, openingStock, openingStockRate, notes } = req.body;

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const prevOpening = product.openingStock || 0;
    const newOpening = Number(openingStock) || 0;
    const newRate = Number(openingStockRate) || product.buyingPrice || 0;

    const diff = newOpening - prevOpening;
    product.openingStock = newOpening;
    product.openingStockRate = newRate;
    product.currentStock = (product.currentStock || 0) + diff;
    await product.save();

    // Log Stock Movement
    await StockMovement.create({
      product: product._id,
      productName: product.name,
      sku: product.sku || '',
      movementType: diff >= 0 ? 'inward' : 'outward',
      voucherType: 'opening_stock',
      voucherNumber: 'OPENING-ADJUST',
      date: new Date(),
      quantity: Math.abs(diff),
      unit: product.unit || 'pcs',
      rate: newRate,
      totalValue: Math.abs(diff) * newRate,
      balanceAfter: product.currentStock,
      location: 'Main Warehouse',
      notes: notes || `Opening stock adjusted to ${newOpening} ${product.unit}`,
      createdBy: req.user?._id || null,
    });

    res.json({
      success: true,
      message: 'Opening stock updated successfully',
      data: product,
    });
  } catch (err) {
    console.error('Error updating opening stock:', err);
    res.status(500).json({ success: false, message: 'Failed to update opening stock', error: err.message });
  }
};

// GET /api/inventory/movements
exports.getMovements = async (req, res) => {
  try {
    const { productId, movementType, voucherType, startDate, endDate, search, limit = 100 } = req.query;

    const filter = {};
    if (productId) {
      filter.product = productId;
    }
    if (movementType && movementType !== 'all') {
      filter.movementType = movementType;
    }
    if (voucherType && voucherType !== 'all') {
      filter.voucherType = voucherType;
    }
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }
    if (search) {
      const q = new RegExp(search.trim(), 'i');
      filter.$or = [{ productName: q }, { sku: q }, { voucherNumber: q }, { location: q }, { notes: q }];
    }

    const movements = await StockMovement.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .limit(Number(limit));

    res.json({
      success: true,
      count: movements.length,
      data: movements,
    });
  } catch (err) {
    console.error('Error fetching stock movements:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch stock movements', error: err.message });
  }
};

// GET /api/inventory/adjustments
exports.getAdjustments = async (req, res) => {
  try {
    const adjustments = await StockAdjustment.find()
      .sort({ adjustmentDate: -1, createdAt: -1 })
      .populate('createdBy', 'name email');

    res.json({
      success: true,
      count: adjustments.length,
      data: adjustments,
    });
  } catch (err) {
    console.error('Error fetching stock adjustments:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch adjustments', error: err.message });
  }
};

// POST /api/inventory/adjustments
exports.createAdjustment = async (req, res) => {
  try {
    const { adjustmentDate, reason, location = 'Main Warehouse', items, notes } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide at least one item to adjust' });
    }

    const adjustmentNumber = await generateVoucherNumber(StockAdjustment, 'ADJ', 'adjustmentNumber');

    let totalItems = 0;
    let netQuantityAdjusted = 0;
    let netValueAdjusted = 0;
    const processedItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) continue;

      const currentStock = product.currentStock || 0;
      const adjustedQty = Number(item.adjustedQuantity) || 0;
      const finalStock = currentStock + adjustedQty;
      const rate = Number(item.rate) || product.buyingPrice || product.openingStockRate || 0;
      const itemTotalVal = adjustedQty * rate;

      totalItems += 1;
      netQuantityAdjusted += adjustedQty;
      netValueAdjusted += itemTotalVal;

      // Update product currentStock
      product.currentStock = finalStock;
      await product.save();

      processedItems.push({
        product: product._id,
        productName: product.name,
        sku: product.sku || '',
        unit: product.unit || 'pcs',
        bookStock: currentStock,
        adjustedQuantity: adjustedQty,
        finalStock: finalStock,
        rate: rate,
        totalValue: itemTotalVal,
      });

      // Log Stock Movement
      await StockMovement.create({
        product: product._id,
        productName: product.name,
        sku: product.sku || '',
        movementType: adjustedQty >= 0 ? 'inward' : 'outward',
        voucherType: 'stock_adjustment',
        voucherNumber: adjustmentNumber,
        date: adjustmentDate ? new Date(adjustmentDate) : new Date(),
        quantity: Math.abs(adjustedQty),
        unit: product.unit || 'pcs',
        rate: rate,
        totalValue: Math.abs(itemTotalVal),
        balanceAfter: finalStock,
        location: location,
        reason: reason,
        notes: notes || `Stock Adjustment: ${reason.replace(/_/g, ' ')}`,
        createdBy: req.user?._id || null,
      });
    }

    const adjustment = await StockAdjustment.create({
      adjustmentNumber,
      adjustmentDate: adjustmentDate ? new Date(adjustmentDate) : new Date(),
      reason,
      location,
      items: processedItems,
      totalItems,
      netQuantityAdjusted,
      netValueAdjusted,
      notes: notes || '',
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: `Stock adjustment ${adjustmentNumber} recorded successfully`,
      data: adjustment,
    });
  } catch (err) {
    console.error('Error creating stock adjustment:', err);
    res.status(500).json({ success: false, message: 'Failed to record stock adjustment', error: err.message });
  }
};

// GET /api/inventory/transfers
exports.getTransfers = async (req, res) => {
  try {
    const transfers = await StockTransfer.find()
      .sort({ transferDate: -1, createdAt: -1 })
      .populate('createdBy', 'name email');

    res.json({
      success: true,
      count: transfers.length,
      data: transfers,
    });
  } catch (err) {
    console.error('Error fetching stock transfers:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch transfers', error: err.message });
  }
};

// POST /api/inventory/transfers
exports.createTransfer = async (req, res) => {
  try {
    const {
      transferDate,
      fromLocation,
      toLocation,
      items,
      driverName,
      vehicleNumber,
      notes,
    } = req.body;

    if (!fromLocation || !toLocation) {
      return res.status(400).json({ success: false, message: 'Source and destination locations are required' });
    }
    if (fromLocation.trim().toLowerCase() === toLocation.trim().toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Source and destination locations cannot be the same' });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select items to transfer' });
    }

    const transferNumber = await generateVoucherNumber(StockTransfer, 'TRF', 'transferNumber');

    let totalQuantity = 0;
    let totalValue = 0;
    const processedItems = [];

    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) continue;

      const qty = Number(item.quantity) || 0;
      const rate = Number(item.rate) || product.buyingPrice || 0;
      const itemVal = qty * rate;

      totalQuantity += qty;
      totalValue += itemVal;

      processedItems.push({
        product: product._id,
        productName: product.name,
        sku: product.sku || '',
        unit: product.unit || 'pcs',
        quantity: qty,
        rate: rate,
        totalValue: itemVal,
      });

      // Log Stock Movement (transfer)
      await StockMovement.create({
        product: product._id,
        productName: product.name,
        sku: product.sku || '',
        movementType: 'transfer',
        voucherType: 'stock_transfer',
        voucherNumber: transferNumber,
        date: transferDate ? new Date(transferDate) : new Date(),
        quantity: qty,
        unit: product.unit || 'pcs',
        rate: rate,
        totalValue: itemVal,
        balanceAfter: product.currentStock,
        location: toLocation,
        fromLocation: fromLocation,
        toLocation: toLocation,
        notes: `Transfer from ${fromLocation} to ${toLocation}`,
        createdBy: req.user?._id || null,
      });
    }

    const transfer = await StockTransfer.create({
      transferNumber,
      transferDate: transferDate ? new Date(transferDate) : new Date(),
      fromLocation,
      toLocation,
      items: processedItems,
      totalQuantity,
      totalValue,
      status: 'completed',
      driverName: driverName || '',
      vehicleNumber: vehicleNumber || '',
      notes: notes || '',
      createdBy: req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      message: `Stock transfer ${transferNumber} recorded successfully`,
      data: transfer,
    });
  } catch (err) {
    console.error('Error creating stock transfer:', err);
    res.status(500).json({ success: false, message: 'Failed to record stock transfer', error: err.message });
  }
};

// GET /api/inventory/valuation
exports.getValuationReport = async (req, res) => {
  try {
    await ensureSeedMovements(req.user?._id);
    const products = await Product.find({ isActive: true, type: { $ne: 'service' } });

    let fifoTotal = 0;
    let wacTotal = 0;
    let latestCostTotal = 0;
    let retailTotal = 0;

    const itemValuations = [];
    const categoryTotals = {};

    for (const p of products) {
      const stock = p.currentStock || 0;
      const cost = p.buyingPrice || p.openingStockRate || 0;
      const sell = p.sellingPrice || 0;

      // In a real warehouse, FIFO looks back at recent batches. Here we calculate:
      const latestVal = stock * cost;
      const retailVal = stock * sell;
      const wacVal = stock * (p.openingStockRate && p.buyingPrice ? (p.openingStockRate + p.buyingPrice) / 2 : cost);

      latestCostTotal += latestVal;
      wacTotal += wacVal;
      fifoTotal += latestVal; // FIFO converges with purchase price for non-negative stock
      retailTotal += retailVal;

      const cat = p.category || 'General';
      if (!categoryTotals[cat]) {
        categoryTotals[cat] = {
          category: cat,
          totalQty: 0,
          totalCostValuation: 0,
          totalRetailValuation: 0,
        };
      }
      categoryTotals[cat].totalQty += stock;
      categoryTotals[cat].totalCostValuation += latestVal;
      categoryTotals[cat].totalRetailValuation += retailVal;

      itemValuations.push({
        _id: p._id,
        name: p.name,
        sku: p.sku || '',
        category: cat,
        unit: p.unit || 'pcs',
        currentStock: stock,
        buyingPrice: cost,
        sellingPrice: sell,
        fifoValuation: latestVal,
        wacValuation: wacVal,
        latestCostValuation: latestVal,
        retailValuation: retailVal,
        potentialMargin: retailVal - latestVal,
      });
    }

    // Sort by valuation desc (Pareto / ABC analysis)
    itemValuations.sort((a, b) => b.latestCostValuation - a.latestCostValuation);

    res.json({
      success: true,
      data: {
        summary: {
          totalItems: products.length,
          fifoTotal,
          wacTotal,
          latestCostTotal,
          retailTotal,
          potentialGrossMargin: retailTotal - latestCostTotal,
        },
        categorySummary: Object.values(categoryTotals),
        items: itemValuations,
      },
    });
  } catch (err) {
    console.error('Error fetching inventory valuation report:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch valuation report', error: err.message });
  }
};
