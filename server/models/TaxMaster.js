const mongoose = require('mongoose');

const taxMasterSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Tax code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Tax code must be at least 2 characters'],
      maxlength: [20, 'Tax code must be at most 20 characters'],
    },
    name: {
      type: String,
      required: [true, 'Tax name is required'],
      trim: true,
      minlength: [2, 'Tax name must be at least 2 characters'],
      maxlength: [100, 'Tax name must be at most 100 characters'],
    },
    taxType: {
      type: String,
      required: [true, 'Tax type is required'],
      enum: {
        values: ['GST', 'IGST', 'CESS', 'TDS', 'EXEMPT'],
        message: 'Tax type must be GST, IGST, CESS, TDS, or EXEMPT',
      },
      default: 'GST',
    },
    rate: {
      type: Number,
      required: [true, 'Tax rate is required'],
      min: [0, 'Tax rate cannot be negative'],
      max: [100, 'Tax rate cannot exceed 100%'],
      default: 0,
    },
    cgstRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    sgstRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    igstRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    scope: {
      type: String,
      enum: ['both', 'sales', 'purchase'],
      default: 'both',
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    outputAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    inputAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [300, 'Description must be at most 300 characters'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

taxMasterSchema.index({ code: 1 }, { unique: true });
taxMasterSchema.index({ code: 'text', name: 'text', taxType: 'text' });

module.exports = mongoose.model('TaxMaster', taxMasterSchema);
