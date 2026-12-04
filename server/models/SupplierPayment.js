const mongoose = require('mongoose');

const allocatedBillSchema = new mongoose.Schema(
  {
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', required: true },
    billNumber: { type: String, required: true, trim: true },
    amountAllocated: { type: Number, required: true, min: 0.01 },
  },
  { _id: true }
);

const supplierPaymentSchema = new mongoose.Schema(
  {
    paymentNumber: { type: String, required: true, unique: true, trim: true, uppercase: true },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
    supplierName: { type: String, required: true, trim: true },
    paymentDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: [0.01, 'Payment amount must be greater than 0'] },
    paymentMode: { type: String, trim: true, default: 'Bank Transfer (NEFT/RTGS)' },
    reference: { type: String, trim: true, default: '' },
    bankAccount: { type: String, trim: true, default: 'Bank / Cash' },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    allocatedInvoices: { type: [allocatedBillSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

supplierPaymentSchema.index({ supplier: 1, paymentDate: -1 });

module.exports = mongoose.model('SupplierPayment', supplierPaymentSchema, 'supplierpayments');
