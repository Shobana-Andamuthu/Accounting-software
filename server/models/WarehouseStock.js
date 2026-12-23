const mongoose = require('mongoose');

const warehouseStockSchema = new mongoose.Schema(
  {
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    openingQty: { type: Number, default: 0, min: 0 },
    availableQty: { type: Number, default: 0 },
    reservedQty: { type: Number, default: 0, min: 0 },
    damagedQty: { type: Number, default: 0, min: 0 },
    minStockLevel: { type: Number, default: 10, min: 0 },
    maxStockLevel: { type: Number, default: 500, min: 0 },
    binLocation: { type: String, trim: true, maxlength: 60, default: '' },
    lastMovementAt: { type: Date, default: null },
  },
  { timestamps: true }
);

warehouseStockSchema.index({ warehouse: 1, product: 1 }, { unique: true });
warehouseStockSchema.index({ product: 1 });

module.exports = mongoose.model('WarehouseStock', warehouseStockSchema, 'warehousestocks');

