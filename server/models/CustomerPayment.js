const mongoose = require('mongoose');

const allocatedInvoiceSchema = new mongoose.Schema(
  {
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
    invoiceNumber: { type: String, required: true, trim: true },
    amountAllocated: { type: Number, required: true, min: 0.01 },
  },
  { _id: true }
);

const customerPaymentSchema = new mongoose.Schema(
  {
    receiptNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true, trim: true },
    paymentDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: [0.01, 'Payment amount must be greater than 0'] },
    paymentMode: {
      type: String,
      trim: true,
      default: 'Bank Transfer (NEFT/RTGS)',
    },
    reference: { type: String, trim: true, default: '' },
    bankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    depositAccount: { type: String, trim: true, default: 'Cash / Bank' },
    allocatedInvoices: { type: [allocatedInvoiceSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

customerPaymentSchema.index({ customer: 1, paymentDate: -1 });

module.exports = mongoose.model('CustomerPayment', customerPaymentSchema, 'customerpayments');
