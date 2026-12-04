const mongoose = require('mongoose');

const saleItemSchema = new mongoose.Schema(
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

const saleSchema = new mongoose.Schema(
  {
    saleType: {
      type: String,
      enum: ['quotation', 'invoice', 'credit_note'],
      required: true,
    },
    invoiceNumber: { type: String, required: true, trim: true, uppercase: true },
    saleMode: { type: String, enum: ['credit', 'cash'], default: 'credit' },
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
    invoiceDate: { type: Date, default: Date.now },
    dueDate: { type: Date, default: null },
    validUntil: { type: Date, default: null },
    paymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
    items: { type: [saleItemSchema], validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'] },
    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    cgstTotal: { type: Number, default: 0, min: 0 },
    sgstTotal: { type: Number, default: 0, min: 0 },
    igstTotal: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, default: 'unpaid' },
    quotationStatus: { type: String, default: 'draft' },
    status: { type: String, default: 'issued' },
    isInterstate: { type: Boolean, default: false },
    linkedEnquiryId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesEnquiry', default: null },
    linkedEnquiryNumber: { type: String, trim: true, default: '' },
    linkedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', default: null },
    linkedOrderNumber: { type: String, trim: true, default: '' },
    convertedOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', default: null },
    convertedOrderNumber: { type: String, trim: true, default: '' },
    convertedInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    originalInvoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    originalInvoiceNumber: { type: String, trim: true, default: '' },
    returnReason: { type: String, trim: true, default: '' },
    refundStatus: { type: String, enum: ['Pending', 'Credited', 'Refunded'], default: 'Credited' },
    bankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    termsConditions: { type: String, trim: true, maxlength: 1000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

saleSchema.index({ saleType: 1, invoiceDate: -1 });
saleSchema.index({ invoiceNumber: 1 });
saleSchema.index({ customer: 1, invoiceDate: -1 });

module.exports = mongoose.model('Sale', saleSchema, 'sales');
