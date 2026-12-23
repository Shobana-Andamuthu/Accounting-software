const mongoose = require('mongoose');

const taxConfigRuleSchema = new mongoose.Schema(
  {
    ruleType: {
      type: String,
      enum: ['TDS', 'TCS'],
      required: [true, 'Rule type (TDS or TCS) is required'],
    },
    sectionCode: {
      type: String,
      required: [true, 'Section code is required'],
      trim: true,
      uppercase: true,
      maxlength: 30,
    },
    name: {
      type: String,
      required: [true, 'Rule name / nature of payment or goods is required'],
      trim: true,
      maxlength: 160,
    },
    rate: {
      type: Number,
      required: [true, 'Standard tax rate (%) is required'],
      min: [0, 'Rate cannot be negative'],
      max: [100, 'Rate cannot exceed 100%'],
    },
    noPanRate: {
      type: Number,
      default: 0,
      min: [0, 'No-PAN rate cannot be negative'],
      max: [100, 'No-PAN rate cannot exceed 100%'],
    },
    singleThreshold: {
      type: Number,
      default: 0,
      min: [0, 'Threshold cannot be negative'],
    },
    annualThreshold: {
      type: Number,
      default: 0,
      min: [0, 'Annual threshold cannot be negative'],
    },
    effectiveFrom: {
      type: Date,
      required: [true, 'Effective from date is required'],
      default: () => new Date('2026-04-01T00:00:00.000Z'),
    },
    effectiveTo: {
      type: Date,
      default: null,
    },
    exemptionsAllowed: {
      type: Boolean,
      default: true,
    },
    applicabilityNotes: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    ledgerAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

taxConfigRuleSchema.index({ ruleType: 1, sectionCode: 1, effectiveFrom: 1 }, { unique: true });

module.exports = mongoose.model('TaxConfigRule', taxConfigRuleSchema, 'taxconfigrules');
