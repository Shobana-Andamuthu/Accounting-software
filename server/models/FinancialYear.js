const mongoose = require('mongoose');

const historyEventSchema = new mongoose.Schema(
  {
    action: { type: String, trim: true, required: true },
    details: { type: String, trim: true, default: '' },
    reason: { type: String, trim: true, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    performedByName: { type: String, trim: true, default: '' },
    performedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const financialYearSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Financial year name is required'],
      trim: true,
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    code: {
      type: String,
      required: [true, 'Financial year code is required'],
      trim: true,
      uppercase: true,
      maxlength: [30, 'Code cannot exceed 30 characters'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
    },
    status: {
      type: String,
      enum: ['Upcoming', 'Active', 'Closed', 'Reopened'],
      default: 'Upcoming',
    },
    isCurrent: {
      type: Boolean,
      default: false,
    },
    carryForwardCompleted: {
      type: Boolean,
      default: false,
    },
    closingJournalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
    closingJournalNumber: {
      type: String,
      trim: true,
      default: '',
    },
    closingSummary: {
      totalDebit: { type: Number, default: 0 },
      totalCredit: { type: Number, default: 0 },
      isBalanced: { type: Boolean, default: true },
      netProfitLoss: { type: Number, default: 0 },
      totalAssets: { type: Number, default: 0 },
      totalLiabilitiesAndEquity: { type: Number, default: 0 },
      carriedForwardAccountsCount: { type: Number, default: 0 },
      targetNextFinancialYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'FinancialYear', default: null },
      notes: { type: String, trim: true, default: '' },
    },
    closedAt: { type: Date, default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reopenCount: { type: Number, default: 0 },
    history: { type: [historyEventSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

financialYearSchema.index({ company: 1, code: 1 }, { unique: true });
financialYearSchema.index({ company: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('FinancialYear', financialYearSchema);
