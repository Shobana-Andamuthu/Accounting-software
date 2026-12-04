const mongoose = require('mongoose');

const poItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: [0.01, 'Quantity must be greater than 0'] },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    unit: { type: String, trim: true, default: 'pcs' },
    rate: { type: Number, required: true, min: 0 },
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

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: [true, 'Supplier is required'] },
    supplierName: { type: String, required: true, trim: true },
    supplierPhone: { type: String, trim: true, default: '' },
    supplierEmail: { type: String, trim: true, default: '' },
    supplierGstin: { type: String, trim: true, default: '' },
    supplierState: { type: String, trim: true, default: '' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    poDate: { type: Date, default: Date.now },
    expectedDeliveryDate: { type: Date, default: null },
    paymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Sent', 'Partially Received', 'Completed', 'Cancelled'],
      default: 'Draft',
    },
    isInterstate: { type: Boolean, default: false },
    items: {
      type: [poItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    linkedPrId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseRequisition', default: null },
    linkedPrNumber: { type: String, trim: true, default: '' },
    linkedRfqId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseRfq', default: null },
    linkedRfqNumber: { type: String, trim: true, default: '' },
    grnNumbers: { type: [String], default: [] },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    termsConditions: { type: String, trim: true, maxlength: 1000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseOrderSchema.index({ supplier: 1, poDate: -1 });
purchaseOrderSchema.index({ status: 1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
