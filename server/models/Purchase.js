const mongoose = require('mongoose');

const purchaseItemSchema = new mongoose.Schema({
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

const purchaseSchema = new mongoose.Schema(
  {
    purchaseType: {
      type: String,
      enum: ['bill', 'debit_note'],
      default: 'bill',
      required: true,
      index: true,
    },
    billNumber: {
      type: String,
      required: [true, 'Bill / Voucher number is required'],
      trim: true,
      uppercase: true,
      index: true,
    },
    vendorInvoiceNo: {
      type: String,
      trim: true,
      default: '',
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Supplier reference is required'],
      index: true,
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
    },
    supplierGstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    supplierState: {
      type: String,
      trim: true,
      default: 'Tamil Nadu',
    },
    billDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    dueDate: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
    paymentTerms: {
      type: String,
      default: 'Net 30 Days',
    },
    items: [purchaseItemSchema],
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
    status: {
      type: String,
      enum: ['draft', 'received', 'returned', 'cancelled'],
      default: 'received',
      index: true,
    },
    isInterstate: {
      type: Boolean,
      default: false,
    },
    // For Debit Notes / Purchase Returns
    originalPurchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      default: null,
    },
    originalBillNumber: {
      type: String,
      trim: true,
      default: '',
    },
    returnReason: {
      type: String,
      enum: [
        'Defective Material',
        'Damaged in Transit',
        'Rate Difference',
        'Quality Rejected',
        'Excess Quantity',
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
      default: 'Subject to mutual audit reconciliation. Goods received in inspected condition.',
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

purchaseSchema.index({ billNumber: 1, purchaseType: 1 });
purchaseSchema.index({ supplier: 1, billDate: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
