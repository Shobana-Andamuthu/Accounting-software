const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    movementType: { type: String, enum: ['inward', 'outward'], required: true },
    voucherType: { type: String, trim: true, required: true },
    voucherId: { type: mongoose.Schema.Types.ObjectId, default: null },
    voucherNumber: { type: String, trim: true, default: '' },
    date: { type: Date, default: Date.now },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, trim: true, default: 'pcs' },
    rate: { type: Number, default: 0 },
    totalValue: { type: Number, default: 0 },
    balanceAfter: { type: Number, default: 0 },
    warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    location: { type: String, trim: true, default: 'Main Warehouse' },
    fromLocation: { type: String, trim: true, default: '' },
    toLocation: { type: String, trim: true, default: '' },
    reason: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

stockMovementSchema.index({ product: 1, date: -1 });
stockMovementSchema.index({ voucherType: 1, voucherId: 1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema, 'stockmovements');
