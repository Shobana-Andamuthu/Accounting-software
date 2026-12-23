const mongoose = require('mongoose');

const gstTransactionSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ['sale', 'credit_note', 'purchase', 'debit_note', 'manual_adjustment'],
      required: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    documentNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    documentDate: { type: Date, required: true, default: Date.now },
    taxPeriod: { type: String, required: true, trim: true }, // YYYY-MM
    financialYear: { type: String, required: true, trim: true }, // YYYY-YY
    direction: {
      type: String,
      enum: ['output', 'input'],
      required: true,
    },
    supplyCategory: {
      type: String,
      enum: ['B2B', 'B2C', 'Export', 'Exempt', 'RCM', 'Credit/Debit Note', 'Adjustment'],
      default: 'B2B',
    },
    partyType: {
      type: String,
      enum: ['customer', 'supplier', 'none'],
      default: 'none',
    },
    partyId: { type: mongoose.Schema.Types.ObjectId, default: null },
    partyName: { type: String, trim: true, default: '' },
    partyGstin: { type: String, trim: true, uppercase: true, default: '' },
    partyState: { type: String, trim: true, default: '' },
    isInterstate: { type: Boolean, default: false },
    isReverseCharge: { type: Boolean, default: false },
    isExempt: { type: Boolean, default: false },
    hsnSacSummary: { type: String, trim: true, default: '' },
    taxSlabRates: { type: [Number], default: [] },
    taxableValue: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalGst: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    itcEligibility: {
      type: String,
      enum: ['eligible', 'ineligible', 'blocked_17_5', 'not_applicable'],
      default: 'not_applicable',
    },
    itcReason: { type: String, trim: true, maxlength: 300, default: '' },
    status: {
      type: String,
      enum: ['Recorded', 'Posted', 'Cancelled'],
      default: 'Recorded',
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

gstTransactionSchema.index(
  { sourceType: 1, sourceId: 1 },
  { unique: true, partialFilterExpression: { sourceId: { $type: 'objectId' } } }
);
gstTransactionSchema.index({ taxPeriod: 1, direction: 1 });
gstTransactionSchema.index({ financialYear: 1, direction: 1 });

module.exports = mongoose.model('GstTransaction', gstTransactionSchema, 'gsttransactions');
