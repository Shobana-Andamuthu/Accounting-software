const mongoose = require('mongoose');

const stockAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    adjustmentDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    reason: {
      type: String,
      enum: [
        'physical_count_discrepancy',
        'damaged_goods',
        'expired_goods',
        'theft_or_shrinkage',
        'quality_rejection',
        'sample_distribution',
        'internal_consumption',
        'opening_correction',
        'other',
      ],
      default: 'physical_count_discrepancy',
      required: true,
    },
    location: {
      type: String,
      default: 'Main Warehouse',
      trim: true,
    },
    items: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Product',
          required: true,
        },
        productName: {
          type: String,
          required: true,
        },
        sku: {
          type: String,
          default: '',
        },
        unit: {
          type: String,
          default: 'pcs',
        },
        bookStock: {
          type: Number,
          required: true,
        },
        adjustedQuantity: {
          type: Number,
          required: true,
        },
        finalStock: {
          type: Number,
          required: true,
        },
        rate: {
          type: Number,
          default: 0,
        },
        totalValue: {
          type: Number,
          default: 0,
        },
      },
    ],
    totalItems: {
      type: Number,
      default: 0,
    },
    netQuantityAdjusted: {
      type: Number,
      default: 0,
    },
    netValueAdjusted: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['applied', 'cancelled'],
      default: 'applied',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema);
