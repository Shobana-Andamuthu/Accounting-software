const mongoose = require('mongoose');

const purchaseItemSchema = new mongoose.Schema(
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

const purchaseSchema = new mongoose.Schema(
  {
    purchaseType: {
      type: String,
      enum: ['bill', 'debit_note'],
      required: true,
    },
    billNumber: { type: String, required: true, trim: true, uppercase: true },
    vendorInvoiceNo: { type: String, trim: true, default: '' },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: [true, 'Supplier is required'] },
    supplierName: { type: String, required: true, trim: true },
    supplierGstin: { type: String, trim: true, default: '' },
    supplierState: { type: String, trim: true, default: '' },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    billDate: { type: Date, default: Date.now },
    dueDate: { type: Date, default: null },
    paymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
    items: {
      type: [purchaseItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one item is required'],
    },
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
    status: { type: String, default: 'received' },
    isInterstate: { type: Boolean, default: false },
    linkedPoId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    linkedPoNumber: { type: String, trim: true, default: '' },
    linkedGrnId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseGrn', default: null },
    linkedGrnNumber: { type: String, trim: true, default: '' },
    poVerified: { type: Boolean, default: false },
    grnVerified: { type: Boolean, default: false },
    originalPurchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
    originalBillNumber: { type: String, trim: true, default: '' },
    returnReason: { type: String, trim: true, default: '' },
    refundStatus: { type: String, enum: ['Pending', 'Credited', 'Refunded'], default: 'Credited' },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    termsConditions: { type: String, trim: true, maxlength: 1000, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

purchaseSchema.index({ purchaseType: 1, billDate: -1 });
purchaseSchema.index({ supplier: 1, billDate: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema, 'purchases');
