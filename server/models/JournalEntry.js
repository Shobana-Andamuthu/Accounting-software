const mongoose = require('mongoose');

const journalLineSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      required: [true, 'Ledger account is required on each journal line'],
    },
    accountCode: { type: String, trim: true, default: '' },
    accountName: { type: String, trim: true, default: '' },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BankMaster',
      default: null,
    },
    partyType: {
      type: String,
      enum: ['none', 'customer', 'supplier', 'other'],
      default: 'none',
    },
    partyId: { type: mongoose.Schema.Types.ObjectId, default: null },
    partyName: { type: String, trim: true, default: '' },
    debit: { type: Number, default: 0, min: [0, 'Debit amount cannot be negative'] },
    credit: { type: Number, default: 0, min: [0, 'Credit amount cannot be negative'] },
    lineNarration: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: true }
);

const invoiceAllocationSchema = new mongoose.Schema(
  {
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
    invoiceNumber: { type: String, trim: true, default: '' },
    amountAllocated: { type: Number, required: true, min: 0.01 },
  },
  { _id: true }
);

const billAllocationSchema = new mongoose.Schema(
  {
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', required: true },
    billNumber: { type: String, trim: true, default: '' },
    amountAllocated: { type: Number, required: true, min: 0.01 },
  },
  { _id: true }
);

const journalEntrySchema = new mongoose.Schema(
  {
    entryNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    voucherType: {
      type: String,
      enum: ['journal', 'payment', 'receipt', 'contra', 'reversal'],
      required: true,
      default: 'journal',
    },
    entryDate: { type: Date, default: Date.now },
    reference: { type: String, trim: true, maxlength: 120, default: '' },
    narration: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['Draft', 'Posted', 'Cancelled', 'Reversed'],
      default: 'Posted',
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    lines: {
      type: [journalLineSchema],
      default: [],
    },
    totalDebit: { type: Number, default: 0, min: 0 },
    totalCredit: { type: Number, default: 0, min: 0 },
    amount: { type: Number, default: 0, min: 0 },

    // Payment / Receipt / Contra operational metadata
    partyType: {
      type: String,
      enum: ['none', 'customer', 'supplier', 'other', 'internal'],
      default: 'none',
    },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    partyName: { type: String, trim: true, default: '' },
    paymentMode: { type: String, trim: true, default: '' },
    contraType: {
      type: String,
      enum: ['', 'cash_to_bank', 'bank_to_cash', 'bank_to_bank'],
      default: '',
    },
    bankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    bankAccountName: { type: String, trim: true, default: '' },
    toBankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    toBankAccountName: { type: String, trim: true, default: '' },
    counterAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },

    allocatedInvoices: { type: [invoiceAllocationSchema], default: [] },
    allocatedBills: { type: [billAllocationSchema], default: [] },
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

    // Reversal linkage (posted entries are reversed, never deleted)
    reversedEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
    reversedEntryNumber: { type: String, trim: true, default: '' },
    reversedByEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
    reversedByEntryNumber: { type: String, trim: true, default: '' },
    reversalReason: { type: String, trim: true, maxlength: 400, default: '' },
    postedAt: { type: Date, default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

journalEntrySchema.index({ voucherType: 1, entryDate: -1 });
journalEntrySchema.index({ status: 1, entryDate: -1 });
journalEntrySchema.index({ customer: 1 });
journalEntrySchema.index({ supplier: 1 });

module.exports = mongoose.model('JournalEntry', journalEntrySchema, 'journalentries');
