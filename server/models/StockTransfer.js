const mongoose = require('mongoose');

const transferItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: 'pcs' },
    quantity: { type: Number, required: true, min: 0.01 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, default: 0, min: 0 },
    totalValue: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 250, default: '' },
  },
  { _id: true }
);

const stockTransferSchema = new mongoose.Schema(
  {
    transferNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    transferDate: { type: Date, default: Date.now },
    fromWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    fromWarehouseName: { type: String, required: true, trim: true },
    toWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    toWarehouseName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received', 'Received', 'Cancelled'],
      default: 'Draft',
    },
    items: { type: [transferItemSchema], default: [] },
    totalQuantity: { type: Number, default: 0, min: 0 },
    totalValue: { type: Number, default: 0, min: 0 },
    stockDispatched: { type: Boolean, default: false },
    stockCompleted: { type: Boolean, default: false },
    reference: { type: String, trim: true, maxlength: 100, default: '' },
    vehicleNumber: { type: String, trim: true, maxlength: 40, default: '' },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    receivedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

stockTransferSchema.index({ status: 1, transferDate: -1 });
stockTransferSchema.index({ fromWarehouse: 1, toWarehouse: 1 });

module.exports = mongoose.model('StockTransfer', stockTransferSchema, 'stocktransfers');

