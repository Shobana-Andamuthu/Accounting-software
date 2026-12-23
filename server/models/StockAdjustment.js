const mongoose = require('mongoose');

const adjustmentItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: 'pcs' },
    currentQtyAtEntry: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 0.01 },
    unitCost: { type: Number, default: 0, min: 0 },
    totalValue: { type: Number, default: 0, min: 0 },
    markDamaged: { type: Boolean, default: false },
    lineNotes: { type: String, trim: true, maxlength: 250, default: '' },
  },
  { _id: true }
);

const stockAdjustmentSchema = new mongoose.Schema(
  {
    adjustmentNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    adjustmentDate: { type: Date, default: Date.now },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    warehouseName: { type: String, required: true, trim: true },
    adjustmentType: {
      type: String,
      enum: ['increase', 'decrease', 'damage_writeoff', 'opening_entry'],
      required: true,
      default: 'increase',
    },
    reason: {
      type: String,
      enum: [
        'Damaged',
        'Lost / Theft',
        'Expired',
        'Stock Correction',
        'Opening Stock',
        'Found / Surplus',
        'Quality Rejection',
        'Other',
      ],
      required: true,
      default: 'Stock Correction',
    },
    allowNegative: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Posted', 'Rejected'],
      default: 'Pending Approval',
    },
    items: { type: [adjustmentItemSchema], default: [] },
    totalQuantity: { type: Number, default: 0, min: 0 },
    totalValue: { type: Number, default: 0, min: 0 },
    stockPosted: { type: Boolean, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    postedAt: { type: Date, default: null },
    rejectedReason: { type: String, trim: true, maxlength: 300, default: '' },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

stockAdjustmentSchema.index({ warehouse: 1, adjustmentDate: -1 });
stockAdjustmentSchema.index({ status: 1, adjustmentDate: -1 });

module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema, 'stockadjustments');

