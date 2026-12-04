const mongoose = require('mongoose');

const lineItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    name: { type: String, required: true, trim: true },
    sku: { type: String, trim: true, default: '' },
    hsnSac: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: [0.01, 'Quantity must be greater than 0'] },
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

const salesOrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: [true, 'Customer is required'] },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, trim: true, default: '' },
    customerEmail: { type: String, trim: true, default: '' },
    customerGstin: { type: String, trim: true, default: '' },
    billingAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    orderDate: { type: Date, default: Date.now },
    expectedDeliveryDate: { type: Date, default: null },
    paymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
    status: {
      type: String,
      enum: ['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Invoiced', 'Cancelled'],
      default: 'Confirmed',
    },
    isInterstate: { type: Boolean, default: false },
    items: { type: [lineItemSchema], validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'] },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    linkedEnquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesEnquiry', default: null },
    linkedEnquiryNumber: { type: String, trim: true, default: '' },
    linkedQuotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    linkedQuotationNumber: { type: String, trim: true, default: '' },
    convertedInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    convertedInvoiceNumber: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    termsConditions: { type: String, trim: true, maxlength: 1000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

salesOrderSchema.index({ customer: 1, orderDate: -1 });
salesOrderSchema.index({ status: 1 });

module.exports = mongoose.model('SalesOrder', salesOrderSchema);
