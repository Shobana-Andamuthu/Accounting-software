const mongoose = require('mongoose');

const prItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: [0.01, 'Quantity must be greater than 0'] },
    unit: { type: String, trim: true, default: 'pcs' },
    rate: { type: Number, default: 0, min: 0 },
    discountPct: { type: Number, default: 0, min: 0, max: 100 },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    total: { type: Number, default: 0, min: 0 },
    specifications: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const purchaseRequisitionSchema = new mongoose.Schema(
  {
    prNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    requestedByName: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, default: 'Operations' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    preferredSupplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    prDate: { type: Date, default: Date.now },
    requiredByDate: { type: Date, default: null },
    priority: { type: String, enum: ['Low', 'Medium', 'High', 'Urgent'], default: 'Medium' },
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Approved', 'Rejected', 'Converted'],
      default: 'Submitted',
    },
    items: {
      type: [prItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    convertedRfqId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseRfq', default: null },
    convertedRfqNumber: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseRequisitionSchema.index({ status: 1, prDate: -1 });

module.exports = mongoose.model('PurchaseRequisition', purchaseRequisitionSchema);
