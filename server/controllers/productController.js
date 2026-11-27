const Product = require('../models/Product');

/**
 * Seed initial sample products and services if catalog is empty
 */
const seedInitialProducts = async (userId) => {
  const count = await Product.countDocuments();
  if (count > 0) return;

  const samples = [
    {
      name: 'Cotton Fabric Roll Grade-A (100m)',
      type: 'product',
      sku: 'FAB-CTN-101',
      barcode: '8901234567890',
      category: 'Raw Materials',
      unit: 'rolls',
      hsnSac: '5208',
      sellingPrice: 4500,
      buyingPrice: 3200,
      gstRate: 5,
      trackStock: true,
      openingStock: 25,
      currentStock: 4,
      reorderLevel: 15,
      description: '100% pure combed cotton textile fabric roll for garment manufacturing.',
      createdBy: userId,
    },
    {
      name: 'Corrugated Packaging Boxes (12x12x12)',
      type: 'product',
      sku: 'PKG-BOX-402',
      barcode: '8909876543211',
      category: 'Packaging',
      unit: 'pcs',
      hsnSac: '4819',
      sellingPrice: 45,
      buyingPrice: 28,
      gstRate: 12,
      trackStock: true,
      openingStock: 100,
      currentStock: 18,
      reorderLevel: 50,
      description: '3-ply heavy duty cardboard packaging boxes with moisture resistance.',
      createdBy: userId,
    },
    {
      name: 'Thermal Transfer Barcode Ribbon (Wax)',
      type: 'product',
      sku: 'LBL-RIB-009',
      barcode: '8904561237894',
      category: 'Consumables',
      unit: 'rolls',
      hsnSac: '8443',
      sellingPrice: 350,
      buyingPrice: 210,
      gstRate: 18,
      trackStock: true,
      openingStock: 15,
      currentStock: 3,
      reorderLevel: 10,
      description: '110mm x 300m premium wax barcode printer ribbons.',
      createdBy: userId,
    },
    {
      name: 'Industrial Metal Zippers 24-inch Brass',
      type: 'product',
      sku: 'ZIP-MET-240',
      barcode: '8907894561230',
      category: 'Raw Materials',
      unit: 'pcs',
      hsnSac: '9607',
      sellingPrice: 65,
      buyingPrice: 38,
      gstRate: 12,
      trackStock: true,
      openingStock: 200,
      currentStock: 45,
      reorderLevel: 80,
      description: 'High tensile strength antique brass open-end zippers.',
      createdBy: userId,
    },
    {
      name: 'Polyester Sewing Thread Spools (5000m)',
      type: 'product',
      sku: 'THD-PLY-500',
      barcode: '8906549873215',
      category: 'Raw Materials',
      unit: 'set',
      hsnSac: '5401',
      sellingPrice: 180,
      buyingPrice: 110,
      gstRate: 12,
      trackStock: true,
      openingStock: 80,
      currentStock: 22,
      reorderLevel: 30,
      description: 'Heavy duty spun polyester thread for stitching machines.',
      createdBy: userId,
    },
    {
      name: 'Accounting & GST Filing Consultancy',
      type: 'service',
      sku: 'SRV-ACC-001',
      barcode: '',
      category: 'Professional Services',
      unit: 'hrs',
      hsnSac: '9982',
      sellingPrice: 2500,
      buyingPrice: 0,
      gstRate: 18,
      trackStock: false,
      currentStock: 0,
      reorderLevel: 0,
      description: 'Monthly bookkeeping, reconciliation, and GSTR-1/3B filing service.',
      createdBy: userId,
    },
    {
      name: 'Annual Software Maintenance Contract',
      type: 'service',
      sku: 'SRV-AMC-002',
      barcode: '',
      category: 'IT Support',
      unit: 'set',
      hsnSac: '9987',
      sellingPrice: 15000,
      buyingPrice: 0,
      gstRate: 18,
      trackStock: false,
      currentStock: 0,
      reorderLevel: 0,
      description: 'Comprehensive software maintenance, database backups, and tech support.',
      createdBy: userId,
    },
  ];

  await Product.insertMany(samples);
};

/**
 * GET /api/products
 * Fetch products and services with search, filtering, and stats
 */
const getProducts = async (req, res, next) => {
  try {
    const { search, category, type, stockStatus, sort = '-createdAt' } = req.query;

    // Seed if empty on first load
    await seedInitialProducts(req.user._id);

    const filter = { isActive: true };

    if (type && type !== 'all') {
      filter.type = type;
    }

    if (category && category !== 'all') {
      filter.category = category;
    }

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { barcode: { $regex: search, $options: 'i' } },
        { hsnSac: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }

    if (stockStatus) {
      if (stockStatus === 'low') {
        filter.trackStock = true;
        filter.$expr = { $lte: ['$currentStock', '$reorderLevel'] };
      } else if (stockStatus === 'out') {
        filter.trackStock = true;
        filter.currentStock = { $lte: 0 };
      } else if (stockStatus === 'in') {
        filter.trackStock = true;
        filter.$expr = { $gt: ['$currentStock', '$reorderLevel'] };
      }
    }

    const products = await Product.find(filter).sort(sort);

    // Calculate live inventory statistics
    const allItems = await Product.find({ isActive: true });
    const totalItems = allItems.length;
    const totalProducts = allItems.filter((p) => p.type === 'product').length;
    const totalServices = allItems.filter((p) => p.type === 'service').length;
    const lowStockCount = allItems.filter(
      (p) => p.trackStock && p.currentStock <= p.reorderLevel
    ).length;
    const totalInventoryValue = allItems.reduce(
      (acc, p) => (p.trackStock ? acc + (p.currentStock || 0) * (p.buyingPrice || p.sellingPrice || 0) : acc),
      0
    );

    const categories = [...new Set(allItems.map((p) => p.category).filter(Boolean))];

    return res.status(200).json({
      success: true,
      count: products.length,
      data: products,
      stats: {
        totalItems,
        totalProducts,
        totalServices,
        lowStockCount,
        totalInventoryValue,
        categories,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/:id
 */
const getProductById = async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, isActive: true });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }
    return res.status(200).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products
 */
const createProduct = async (req, res, next) => {
  try {
    const payload = {
      ...req.body,
      createdBy: req.user._id,
    };

    // If opening stock provided and current stock not specified, set currentStock = openingStock
    if (payload.openingStock && payload.currentStock === undefined) {
      payload.currentStock = payload.openingStock;
    }

    // Auto-generate SKU if left blank
    if (!payload.sku) {
      const prefix = payload.type === 'service' ? 'SRV' : 'PRD';
      const rand = Math.floor(1000 + Math.random() * 9000);
      payload.sku = `${prefix}-${rand}`;
    }

    const product = await Product.create(payload);

    return res.status(201).json({
      success: true,
      message: `${product.type === 'service' ? 'Service' : 'Product'} created successfully.`,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/products/:id
 */
const updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, isActive: true },
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'Item updated successfully.',
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/products/:id
 */
const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, isActive: true },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'Item deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  seedInitialProducts,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
