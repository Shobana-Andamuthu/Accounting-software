const mongoose = require('mongoose');

const bankingTransactionSchema = new mongoose.Schema(
  {
    transactionNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    transactionDate: { type: Date, default: Date.now },
    type: {
      type: String,
      enum: ['deposit', 'withdrawal', 'transfer', 'receipt', 'payment', 'expense', 'bank_charge', 'interest'],
      required: true,
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankMaster',
      required: true,
    },
    accountName: { type: String, trim: true, default: '' },
    toAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankMaster',
      default: null,
    },
    toAccountName: { type: String, trim: true, default: '' },
    amount: {
      type: Number,
      required: true,
      min: [0.01, 'Transaction amount must be greater than 0'],
    },
    partyType: {
      type: String,
      enum: ['none', 'customer', 'supplier', 'other', 'internal'],
      default: 'none',
    },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    partyName: { type: String, trim: true, default: '' },
    counterAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    paymentMode: { type: String, trim: true, default: 'Bank Transfer (NEFT/RTGS)' },
    referenceNumber: { type: String, trim: true, maxlength: 100, default: '' },
    category: { type: String, trim: true, maxlength: 100, default: '' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['Draft', 'Posted', 'Reversed'],
      default: 'Posted',
    },
    reconciliationStatus: {
      type: String,
      enum: ['unreconciled', 'matched', 'partially_matched', 'reconciled'],
      default: 'unreconciled',
    },
    clearedDate: { type: Date, default: null },
    statementReference: { type: String, trim: true, default: '' },
    reconciliationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankReconciliation',
      default: null,
    },
    linkedJournalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
    linkedJournalEntryNumber: { type: String, trim: true, default: '' },
    linkedCustomerPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerPayment',
      default: null,
    },
    linkedSupplierPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupplierPayment',
      default: null,
    },
    linkedExpenseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Expense',
      default: null,
    },
    linkedFixedAssetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FixedAsset',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

bankingTransactionSchema.index({ account: 1, transactionDate: -1 });
bankingTransactionSchema.index({ reconciliationStatus: 1, account: 1 });
bankingTransactionSchema.index({ linkedJournalEntryId: 1 });
bankingTransactionSchema.index({ linkedCustomerPaymentId: 1 });
bankingTransactionSchema.index({ linkedSupplierPaymentId: 1 });

module.exports = mongoose.model('BankingTransaction', bankingTransactionSchema, 'bankingtransactions');

