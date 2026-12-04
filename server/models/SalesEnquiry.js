const mongoose = require('mongoose');

const enquiryItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: [0.01, 'Quantity must be greater than 0'] },
    unit: { type: String, trim: true, default: 'pcs' },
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

const salesEnquirySchema = new mongoose.Schema(
  {
    enquiryNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: [true, 'Customer is required'] },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, trim: true, default: '' },
    customerEmail: { type: String, trim: true, default: '' },
    customerGstin: { type: String, trim: true, default: '' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    enquiryDate: { type: Date, default: Date.now },
    expectedCloseDate: { type: Date, default: null },
    source: {
      type: String,
      enum: ['Phone', 'Email', 'Website', 'Walk-in', 'Referral', 'Other'],
      default: 'Phone',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['New', 'In Progress', 'Quoted', 'Won', 'Lost'],
      default: 'New',
    },
    isInterstate: { type: Boolean, default: false },
    requirementsSummary: { type: String, trim: true, maxlength: 1000, default: '' },
    items: { type: [enquiryItemSchema], default: [] },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    convertedQuotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    convertedQuotationNumber: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

salesEnquirySchema.index({ customer: 1, enquiryDate: -1 });
salesEnquirySchema.index({ status: 1 });

module.exports = mongoose.model('SalesEnquiry', salesEnquirySchema);
