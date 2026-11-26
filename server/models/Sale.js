const mongoose = require('mongoose');

const saleItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    default: null,
  },
  name: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true,
  },
  sku: {
    type: String,
    trim: true,
    default: '',
  },
  hsnSac: {
    type: String,
    trim: true,
    default: '',
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [0.01, 'Quantity must be greater than zero'],
    default: 1,
  },
  unit: {
    type: String,
    trim: true,
    default: 'pcs',
  },
  rate: {
    type: Number,
    required: [true, 'Rate is required'],
    min: [0, 'Rate cannot be negative'],
    default: 0,
  },
  discountPct: {
    type: Number,
    min: [0, 'Discount % cannot be negative'],
    max: [100, 'Discount % cannot exceed 100%'],
    default: 0,
  },
  discountAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  taxableAmount: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
  gstRate: {
    type: Number,
    enum: [0, 5, 12, 18, 28],
    default: 18,
  },
  cgstAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  sgstAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  igstAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  totalTax: {
    type: Number,
    default: 0,
    min: 0,
  },
  total: {
    type: Number,
    required: true,
    min: 0,
    default: 0,
  },
});

const saleSchema = new mongoose.Schema(
  {
    saleType: {
      type: String,
      enum: ['invoice', 'quotation', 'credit_note'],
      default: 'invoice',
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice / Voucher number is required'],
      trim: true,
      uppercase: true,
      index: true,
    },
    saleMode: {
      type: String,
      enum: ['credit', 'cash'],
      default: 'credit',
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer reference is required'],
      index: true,
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
    },
    customerPhone: {
      type: String,
      trim: true,
      default: '',
    },
    customerEmail: {
      type: String,
      trim: true,
      default: '',
    },
    customerGstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    billingAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: 'Tamil Nadu' },
      pincode: { type: String, trim: true, default: '' },
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    dueDate: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    validUntil: {
      type: Date,
      default: () => new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
    },
    paymentTerms: {
      type: String,
      default: 'Net 30 Days',
    },
    items: [saleItemSchema],
    subtotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    totalDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTax: {
      type: Number,
      default: 0,
      min: 0,
    },
    cgstTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    sgstTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    igstTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    roundOff: {
      type: Number,
      default: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    balanceAmount: {
      type: Number,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partially_paid', 'paid', 'credited'],
      default: 'unpaid',
      index: true,
    },
    quotationStatus: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'rejected', 'converted'],
      default: 'sent',
    },
    status: {
      type: String,
      enum: ['draft', 'issued', 'returned', 'cancelled'],
      default: 'issued',
      index: true,
    },
    isInterstate: {
      type: Boolean,
      default: false,
    },
    // For Quotation converted to Invoice
    convertedInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      default: null,
    },
    // For Sales Return / Credit Note
    originalInvoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      default: null,
    },
    originalInvoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    returnReason: {
      type: String,
      enum: [
        'Defective Item',
        'Wrong Product Shipped',
        'Order Cancelled',
        'Price Discount / Rebate',
        'Customer Dissatisfied',
        'Other',
        '',
      ],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    termsConditions: {
      type: String,
      trim: true,
      default: 'Goods once sold will only be accepted for return within 7 days if accompanied with original tax invoice.',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

saleSchema.index({ invoiceNumber: 1, saleType: 1 });
saleSchema.index({ customer: 1, invoiceDate: -1 });

module.exports = mongoose.model('Sale', saleSchema);
