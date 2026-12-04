const mongoose = require('mongoose');

const rfqItemSchema = new mongoose.Schema(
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
  },
  { _id: true }
);

const supplierQuoteItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: 0.01 },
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

const supplierQuoteSchema = new mongoose.Schema(
  {
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierName: { type: String, required: true, trim: true },
    supplierGstin: { type: String, trim: true, default: '' },
    quoteReference: { type: String, trim: true, default: '' },
    quoteDate: { type: Date, default: Date.now },
    deliveryDays: { type: Number, default: 7, min: 0 },
    qualityRating: { type: Number, default: 4, min: 1, max: 5 },
    paymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
    isInterstate: { type: Boolean, default: false },
    items: { type: [supplierQuoteItemSchema], default: [] },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    isSelected: { type: Boolean, default: false },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const purchaseRfqSchema = new mongoose.Schema(
  {
    rfqNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    title: { type: String, trim: true, default: '' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    rfqDate: { type: Date, default: Date.now },
    dueDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Draft', 'Sent', 'Responses Received', 'Awarded', 'Closed'],
      default: 'Draft',
    },
    linkedPrId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseRequisition', default: null },
    linkedPrNumber: { type: String, trim: true, default: '' },
    invitedSuppliers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' }],
    items: {
      type: [rfqItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
    quotations: { type: [supplierQuoteSchema], default: [] },
    selectedSupplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    selectedSupplierName: { type: String, trim: true, default: '' },
    selectedQuotationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    convertedPoId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    convertedPoNumber: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseRfqSchema.index({ status: 1, rfqDate: -1 });

module.exports = mongoose.model('PurchaseRfq', purchaseRfqSchema);
