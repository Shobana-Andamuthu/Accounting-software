const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      trim: true,
      default: '',
    },
    movementType: {
      type: String,
      enum: ['inward', 'outward', 'transfer', 'adjustment'],
      required: true,
      index: true,
    },
    voucherType: {
      type: String,
      enum: [
        'opening_stock',
        'purchase_bill',
        'sales_invoice',
        'sales_return',
        'purchase_return',
        'stock_adjustment',
        'stock_transfer',
      ],
      required: true,
      index: true,
    },
    voucherId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    voucherNumber: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
    },
    unit: {
      type: String,
      default: 'pcs',
    },
    rate: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalValue: {
      type: Number,
      default: 0,
    },
    balanceAfter: {
      type: Number,
      default: 0,
    },
    location: {
      type: String,
      default: 'Main Warehouse',
      trim: true,
    },
    fromLocation: {
      type: String,
      default: '',
      trim: true,
    },
    toLocation: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StockMovement', stockMovementSchema);
