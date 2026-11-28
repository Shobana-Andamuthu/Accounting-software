const mongoose = require('mongoose');

const bankingTransactionSchema = new mongoose.Schema(
  {
    transactionNumber: {
      type: String,
      required: [true, 'Transaction number is required'],
      unique: true,
      trim: true,
    },
    transactionDate: {
      type: Date,
      required: [true, 'Transaction date is required'],
      default: Date.now,
    },
    type: {
      type: String,
      enum: ['receipt', 'payment', 'transfer'],
      required: [true, 'Transaction type is required'],
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankAccount',
      required: [true, 'Primary account is required'],
    },
    // For transfer (contra) transactions:
    toAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankAccount',
      default: null,
    },
    amount: {
      type: Number,
      required: [true, 'Transaction amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    partyName: {
      type: String,
      trim: true,
      default: '',
    },
    partyType: {
      type: String,
      enum: ['customer', 'supplier', 'employee', 'internal', 'other'],
      default: 'other',
    },
    paymentMode: {
      type: String,
      enum: ['NEFT/RTGS', 'UPI', 'Cheque', 'Cash', 'Card', 'Net Banking', 'IMPS'],
      default: 'NEFT/RTGS',
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    // Bank Reconciliation Fields
    reconciliationStatus: {
      type: String,
      enum: ['cleared', 'uncleared', 'reconciled'],
      default: 'cleared',
    },
    clearedDate: {
      type: Date,
      default: null,
    },
    statementReference: {
      type: String,
      trim: true,
      default: '',
    },
    attachments: [
      {
        name: String,
        dataUrl: String,
        size: Number,
        fileType: String,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

bankingTransactionSchema.index({ transactionDate: -1 });
bankingTransactionSchema.index({ account: 1 });
bankingTransactionSchema.index({ type: 1 });
bankingTransactionSchema.index({ reconciliationStatus: 1 });

module.exports = mongoose.model('BankingTransaction', bankingTransactionSchema);
