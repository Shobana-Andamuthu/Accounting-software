const mongoose = require('mongoose');

const tdsTcsTransactionSchema = new mongoose.Schema(
  {
    taxCategory: {
      type: String,
      enum: ['TDS', 'TCS'],
      required: true,
    },
    transactionNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    ruleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TaxConfigRule',
      required: true,
    },
    sectionCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    rate: { type: Number, required: true, min: 0, max: 100 },
    noPanApplied: { type: Boolean, default: false },
    partyType: {
      type: String,
      enum: ['supplier', 'customer'],
      required: true,
    },
    partyId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    partyName: { type: String, required: true, trim: true },
    partyPan: { type: String, trim: true, uppercase: true, default: '' },
    partyGstin: { type: String, trim: true, uppercase: true, default: '' },
    sourceModel: {
      type: String,
      enum: ['Purchase', 'SupplierPayment', 'Sale', 'CustomerPayment', 'Manual'],
      default: 'Manual',
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    sourceNumber: { type: String, trim: true, default: '' },
    transactionDate: { type: Date, required: true, default: Date.now },
    financialYear: { type: String, required: true, trim: true },
    quarter: { type: String, enum: ['Q1', 'Q2', 'Q3', 'Q4'], required: true },
    taxableAmount: { type: Number, required: true, min: 0.01 },
    taxAmount: { type: Number, required: true, min: 0 },
    netAmount: { type: Number, default: 0 },
    paymentReference: { type: String, trim: true, default: '' },
    challanNumber: { type: String, trim: true, default: '' },
    challanDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['Deducted', 'Collected', 'Deposited', 'Reversed', 'Cancelled'],
      default: 'Deducted',
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

tdsTcsTransactionSchema.index(
  { taxCategory: 1, sourceModel: 1, sourceId: 1, ruleId: 1 },
  { unique: true, partialFilterExpression: { sourceId: { $type: 'objectId' }, status: { $ne: 'Reversed' } } }
);
tdsTcsTransactionSchema.index({ taxCategory: 1, financialYear: 1, quarter: 1 });
tdsTcsTransactionSchema.index({ partyId: 1, transactionDate: -1 });

module.exports = mongoose.model('TdsTcsTransaction', tdsTcsTransactionSchema, 'tdstcstransactions');
