const mongoose = require('mongoose');

const assetDepreciationSchema = new mongoose.Schema(
  {
    depreciationNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    asset: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FixedAsset',
      required: true,
    },
    assetCode: { type: String, trim: true, default: '' },
    assetName: { type: String, trim: true, default: '' },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'AssetCategory', default: null },
    categoryName: { type: String, trim: true, default: '' },

    periodType: {
      type: String,
      enum: ['monthly', 'yearly'],
      required: true,
      default: 'monthly',
    },
    periodKey: {
      type: String,
      required: true,
      trim: true,
    },
    financialYear: {
      type: String,
      required: true,
      trim: true,
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },

    method: {
      type: String,
      enum: ['SLM', 'WDV'],
      required: true,
    },
    ratePct: { type: Number, default: 0, min: 0 },
    usefulLifeYears: { type: Number, default: 0, min: 0 },
    residualValue: { type: Number, default: 0, min: 0 },

    openingBookValue: { type: Number, required: true, min: 0 },
    depreciationAmount: { type: Number, required: true, min: 0 },
    openingAccumulatedDep: { type: Number, required: true, min: 0 },
    closingAccumulatedDep: { type: Number, required: true, min: 0 },
    closingBookValue: { type: Number, required: true, min: 0 },
    policyNote: { type: String, trim: true, maxlength: 300, default: '' },

    status: {
      type: String,
      enum: ['Calculated', 'Posted', 'Reversed'],
      default: 'Calculated',
    },

    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    postedByName: { type: String, trim: true, default: '' },
    postedAt: { type: Date, default: null },

    reversalJournalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reversedAt: { type: Date, default: null },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

// Prevent duplicate non-reversed depreciation entries for the same asset and period
assetDepreciationSchema.index(
  { asset: 1, periodKey: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['Calculated', 'Posted'] } } }
);
assetDepreciationSchema.index({ financialYear: 1, status: 1, periodEnd: -1 });

module.exports = mongoose.model('AssetDepreciation', assetDepreciationSchema, 'assetdepreciations');
