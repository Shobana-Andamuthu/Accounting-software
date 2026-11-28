const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    dataUrl: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      default: 0,
    },
    fileType: {
      type: String,
      default: 'application/pdf',
    },
    uploadDate: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const expenseSchema = new mongoose.Schema(
  {
    expenseNumber: {
      type: String,
      required: [true, 'Expense voucher number is required'],
      unique: true,
      trim: true,
    },
    expenseDate: {
      type: Date,
      required: [true, 'Expense date is required'],
      default: Date.now,
    },
    payee: {
      type: String,
      required: [true, 'Payee or vendor name is required'],
      trim: true,
      maxlength: [150, 'Payee name cannot exceed 150 characters'],
    },
    category: {
      type: String,
      required: [true, 'Expense category is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    billNumber: {
      type: String,
      trim: true,
      default: '',
    },
    // Payment Method Details
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Credit Card'],
      default: 'Bank Transfer',
    },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Pending', 'Partially Paid'],
      default: 'Paid',
    },
    paymentAccount: {
      type: String,
      trim: true,
      default: 'Primary Bank Account',
    },
    transactionReference: {
      type: String,
      trim: true,
      default: '',
    },
    // Tax Treatment & GST Details
    taxTreatment: {
      type: String,
      enum: ['taxable', 'exempt', 'non_gst', 'reverse_charge'],
      default: 'taxable',
    },
    gstRate: {
      type: Number,
      default: 18,
      enum: [0, 5, 12, 18, 28],
    },
    isItcEligible: {
      type: Boolean,
      default: true,
    },
    isInterstate: {
      type: Boolean,
      default: false,
    },
    taxableAmount: {
      type: Number,
      required: [true, 'Taxable amount is required'],
      min: [0, 'Taxable amount cannot be negative'],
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
    totalAmount: {
      type: Number,
      required: [true, 'Total expense amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    // Attachments (Bills, receipts, invoices)
    attachments: [attachmentSchema],
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

expenseSchema.index({ expenseNumber: 1 });
expenseSchema.index({ expenseDate: -1 });
expenseSchema.index({ category: 1 });
expenseSchema.index({ paymentStatus: 1 });
expenseSchema.index({ isItcEligible: 1 });

module.exports = mongoose.model('Expense', expenseSchema);
