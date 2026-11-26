const mongoose = require('mongoose');

const customerLedgerSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer reference is required'],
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
        'Sales Invoice',
        'Payment Received',
        'Credit Note',
        'Debit Note',
        'Journal Entry',
      ],
      default: 'Sales Invoice',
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
      enum: ['None', 'Bank Transfer (NEFT/RTGS)', 'UPI / QR', 'Cash', 'Cheque', 'Card'],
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
    },
  },
  {
    timestamps: true,
  }
);

customerLedgerSchema.index({ customer: 1, date: 1 });

const CustomerLedger = mongoose.model('CustomerLedger', customerLedgerSchema);

module.exports = CustomerLedger;
