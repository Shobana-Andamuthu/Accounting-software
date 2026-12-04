const mongoose = require('mongoose');

const grnItemSchema = new mongoose.Schema(
  {
    poItemId: { type: mongoose.Schema.Types.ObjectId, default: null },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    unit: { type: String, trim: true, default: 'pcs' },
    orderedQuantity: { type: Number, default: 0, min: 0 },
    previouslyReceivedQty: { type: Number, default: 0, min: 0 },
    quantity: { type: Number, required: true, min: [0.01, 'Received quantity must be greater than 0'] },
    rejectedQuantity: { type: Number, default: 0, min: 0 },
    rate: { type: Number, default: 0, min: 0 },
    discountPct: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxableAmount: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 0, min: 0, max: 100 },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
  },
  { _id: true }
);

const purchaseGrnSchema = new mongoose.Schema(
  {
    grnNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: [true, 'Purchase Order is required'] },
    poNumber: { type: String, required: true, trim: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierName: { type: String, required: true, trim: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    grnDate: { type: Date, default: Date.now },
    deliveryNoteNo: { type: String, trim: true, default: '' },
    vehicleNumber: { type: String, trim: true, default: '' },
    warehouseLocation: { type: String, trim: true, default: 'Main Warehouse' },
    status: {
      type: String,
      enum: ['Draft', 'Confirmed'],
      default: 'Draft',
    },
    isInterstate: { type: Boolean, default: false },
    items: {
      type: [grnItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one received item is required'],
    },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    stockUpdated: { type: Boolean, default: false },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    confirmedAt: { type: Date, default: null },
    convertedBillId: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
    convertedBillNumber: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseGrnSchema.index({ purchaseOrder: 1, grnDate: -1 });
purchaseGrnSchema.index({ status: 1 });

module.exports = mongoose.model('PurchaseGrn', purchaseGrnSchema);
