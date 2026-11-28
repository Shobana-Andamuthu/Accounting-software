const mongoose = require('mongoose');

const bankAccountSchema = new mongoose.Schema(
  {
    accountName: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      maxlength: [100, 'Account name cannot exceed 100 characters'],
    },
    accountType: {
      type: String,
      enum: ['bank', 'cash', 'credit_card', 'overdraft'],
      default: 'bank',
    },
    bankName: {
      type: String,
      trim: true,
      default: '',
    },
    accountNumber: {
      type: String,
      trim: true,
      default: '',
    },
    ifscCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    branch: {
      type: String,
      trim: true,
      default: '',
    },
    openingBalance: {
      type: Number,
      default: 0,
    },
    currentBalance: {
      type: Number,
      default: 0,
    },
    statementBalance: {
      type: Number,
      default: 0,
    },
    lastReconciledDate: {
      type: Date,
      default: null,
    },
    currency: {
      type: String,
      default: 'INR',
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
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

bankAccountSchema.index({ accountName: 1, createdBy: 1 });
bankAccountSchema.index({ accountType: 1 });

module.exports = mongoose.model('BankAccount', bankAccountSchema);
