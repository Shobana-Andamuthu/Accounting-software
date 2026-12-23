const mongoose = require('mongoose');

const assetCategorySchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Category code is required'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [24, 'Category code cannot exceed 24 characters'],
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
      maxlength: [80, 'Category name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters'],
      default: '',
    },
    isDepreciable: {
      type: Boolean,
      default: true,
    },
    defaultDepreciationMethod: {
      type: String,
      enum: ['SLM', 'WDV', 'None'],
      default: 'SLM',
    },
    defaultUsefulLifeYears: {
      type: Number,
      default: 5,
      min: [0, 'Useful life cannot be negative'],
      max: [100, 'Useful life cannot exceed 100 years'],
    },
    defaultDepreciationRatePct: {
      type: Number,
      default: 15,
      min: [0, 'Depreciation rate cannot be negative'],
      max: [100, 'Depreciation rate cannot exceed 100%'],
    },
    defaultResidualPct: {
      type: Number,
      default: 5,
      min: [0, 'Residual percentage cannot be negative'],
      max: [100, 'Residual percentage cannot exceed 100%'],
    },
    assetAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    accumulatedDepAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    depExpenseAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    disposalGainLossAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

assetCategorySchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model('AssetCategory', assetCategorySchema, 'assetcategories');
