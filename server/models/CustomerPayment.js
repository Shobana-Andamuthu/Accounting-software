const mongoose = require('mongoose');

const customerPaymentSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      required: [true, 'Receipt voucher number is required'],
      trim: true,
      uppercase: true,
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
    paymentDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    amount: {
      type: Number,
      required: [true, 'Receipt amount is required'],
      min: [0.01, 'Receipt amount must be greater than zero'],
    },
    paymentMode: {
      type: String,
      enum: [
        'UPI / QR',
        'Bank Transfer (NEFT/RTGS)',
        'Cheque',
        'Cash',
        'Credit / Debit Card',
      ],
      default: 'UPI / QR',
      required: true,
    },
    reference: {
      type: String,
      trim: true,
      default: '',
    },
    depositAccount: {
      type: String,
      trim: true,
      default: 'HDFC Current Account',
    },
    allocatedInvoices: [
      {
        invoice: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Sale',
        },
        invoiceNumber: {
          type: String,
          trim: true,
        },
        amountAllocated: {
          type: Number,
          default: 0,
        },
      },
    ],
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

customerPaymentSchema.index({ customer: 1, paymentDate: -1 });

module.exports = mongoose.model('CustomerPayment', customerPaymentSchema);
