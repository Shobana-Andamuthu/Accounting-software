const mongoose = require('mongoose');

const chartAccountSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Account code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Account code must be at least 2 characters'],
      maxlength: [20, 'Account code must be at most 20 characters'],
    },
    name: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      minlength: [2, 'Account name must be at least 2 characters'],
      maxlength: [120, 'Account name must be at most 120 characters'],
    },
    accountType: {
      type: String,
      enum: {
        values: ['Asset', 'Liability', 'Equity', 'Income', 'Revenue', 'Expense'],
        message: 'Account type must be Asset, Liability, Equity, Income, Revenue, or Expense',
      },
      default: 'Asset',
    },
    type: {
      type: String,
      trim: true,
    },
    subType: {
      type: String,
      trim: true,
      default: 'General',
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    parentAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    openingBalance: {
      type: Number,
      default: 0,
      min: [0, 'Opening balance cannot be negative'],
    },
    balanceType: {
      type: String,
      enum: {
        values: ['debit', 'credit'],
        message: 'Balance type must be debit or credit',
      },
      default: 'debit',
    },
    isSystem: {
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
      maxlength: [400, 'Description must be at most 400 characters'],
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

chartAccountSchema.index({ code: 1 }, { unique: true });
chartAccountSchema.index({ code: 'text', name: 'text', subType: 'text' });

module.exports = mongoose.model('ChartAccount', chartAccountSchema, 'accounts');
