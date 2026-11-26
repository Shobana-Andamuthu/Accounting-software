const mongoose = require('mongoose');

const supplierLedgerSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Supplier reference is required'],
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
      required: true,
    },
    voucherType: {
      type: String,
      enum: [
        'Opening Balance',
        'Purchase Bill',
        'Payment Made',
        'Debit Note',
        'Credit Note',
        'Journal Entry',
      ],
      default: 'Purchase Bill',
      required: true,
    },
    voucherNo: {
      type: String,
      trim: true,
      default: '',
    },
    particulars: {
      type: String,
      trim: true,
      default: '',
    },
    debit: {
      type: Number,
      default: 0,
      min: [0, 'Debit amount cannot be negative'],
    },
    credit: {
      type: Number,
      default: 0,
      min: [0, 'Credit amount cannot be negative'],
    },
    paymentMode: {
      type: String,
      enum: [
        'Cash',
        'Bank Transfer (NEFT/RTGS)',
        'Cheque',
        'UPI / QR',
        'Credit / Debit Card',
        'None',
      ],
      default: 'None',
    },
    reference: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

supplierLedgerSchema.index({ supplier: 1, date: 1, createdAt: 1 });

module.exports = mongoose.model('SupplierLedger', supplierLedgerSchema);
