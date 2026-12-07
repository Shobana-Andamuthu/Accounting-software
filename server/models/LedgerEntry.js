const mongoose = require('mongoose');

const ledgerEntrySchema = new mongoose.Schema(
  {
    journalEntry: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      required: true,
    },
    lineIndex: { type: Number, required: true, min: 0 },
    entryNumber: { type: String, required: true, trim: true, uppercase: true },
    voucherType: {
      type: String,
      enum: ['journal', 'payment', 'receipt', 'contra', 'reversal'],
      required: true,
    },
    entryDate: { type: Date, required: true, default: Date.now },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      required: true,
    },
    accountCode: { type: String, trim: true, default: '' },
    accountName: { type: String, trim: true, default: '' },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankMaster',
      default: null,
    },
    partyType: { type: String, trim: true, default: 'none' },
    partyId: { type: mongoose.Schema.Types.ObjectId, default: null },
    partyName: { type: String, trim: true, default: '' },
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    reference: { type: String, trim: true, default: '' },
    narration: { type: String, trim: true, default: '' },
    isReversal: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

ledgerEntrySchema.index({ journalEntry: 1, lineIndex: 1 }, { unique: true });
ledgerEntrySchema.index({ account: 1, entryDate: 1, createdAt: 1 });
ledgerEntrySchema.index({ bankAccount: 1, entryDate: 1 });

module.exports = mongoose.model('LedgerEntry', ledgerEntrySchema, 'ledgerentries');
