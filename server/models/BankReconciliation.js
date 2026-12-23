const mongoose = require('mongoose');

const statementLineSchema = new mongoose.Schema(
  {
    lineNumber: { type: Number, required: true },
    txnDate: { type: Date, required: true },
    description: { type: String, trim: true, default: '' },
    reference: { type: String, trim: true, default: '' },
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    amount: { type: Number, default: 0, min: 0 },
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    balance: { type: Number, default: null },
    fingerprint: { type: String, trim: true, default: '' },
    matchStatus: {
      type: String,
      enum: ['unmatched', 'matched', 'partially_matched', 'duplicate'],
      default: 'unmatched',
    },
    matchScore: { type: Number, default: 0, min: 0, max: 100 },
    matchedTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankingTransaction',
      default: null,
    },
    matchedTransactionIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'BankingTransaction' }],
      default: [],
    },
    matchedTransactionNumber: { type: String, trim: true, default: '' },
    matchedAmount: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: true }
);

const bankReconciliationSchema = new mongoose.Schema(
  {
    reconciliationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankMaster',
      required: true,
    },
    bankAccountName: { type: String, trim: true, default: '' },
    fromDate: { type: Date, default: null },
    toDate: { type: Date, default: null },
    fileName: { type: String, trim: true, default: 'statement.csv' },
    fileHash: { type: String, trim: true, default: '' },
    statementOpeningBalance: { type: Number, default: 0 },
    statementClosingBalance: { type: Number, default: 0 },
    bookClosingBalance: { type: Number, default: 0 },
    difference: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['In Progress', 'Completed'],
      default: 'In Progress',
    },
    lines: { type: [statementLineSchema], default: [] },
    summary: {
      totalLines: { type: Number, default: 0 },
      matchedCount: { type: Number, default: 0 },
      partialCount: { type: Number, default: 0 },
      unmatchedCount: { type: Number, default: 0 },
      duplicateCount: { type: Number, default: 0 },
      matchedCredits: { type: Number, default: 0 },
      matchedDebits: { type: Number, default: 0 },
    },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

bankReconciliationSchema.index({ bankAccount: 1, createdAt: -1 });
bankReconciliationSchema.index({ bankAccount: 1, fileHash: 1 });

module.exports = mongoose.model('BankReconciliation', bankReconciliationSchema, 'bankreconciliations');

