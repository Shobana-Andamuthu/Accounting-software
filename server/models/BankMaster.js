const mongoose = require('mongoose');

const ifscRegex = /^$|^[A-Z]{4}0[A-Z0-9]{6}$/;

const bankMasterSchema = new mongoose.Schema(
  {
    accountName: {
      type: String,
      required: [true, 'Account name is required'],
      trim: true,
      minlength: [2, 'Account name must be at least 2 characters'],
      maxlength: [120, 'Account name must be at most 120 characters'],
    },
    accountHolderName: {
      type: String,
      trim: true,
      maxlength: [120, 'Account holder name must be at most 120 characters'],
      default: '',
    },
    accountKind: {
      type: String,
      enum: {
        values: ['bank', 'cash', 'overdraft'],
        message: 'Account kind must be bank, cash, or overdraft',
      },
      default: 'bank',
    },
    accountType: {
      type: String,
      trim: true,
    },
    bankName: {
      type: String,
      trim: true,
      maxlength: [120, 'Bank name must be at most 120 characters'],
      default: '',
    },
    accountNumber: {
      type: String,
      trim: true,
      maxlength: [34, 'Account number must be at most 34 characters'],
      default: '',
    },
    ifscCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [ifscRegex, 'Please provide a valid 11-character IFSC code (e.g. HDFC0001234)'],
    },
    branchName: {
      type: String,
      trim: true,
      maxlength: [120, 'Branch name must be at most 120 characters'],
      default: '',
    },
    upiId: {
      type: String,
      trim: true,
      maxlength: [100, 'UPI ID must be at most 100 characters'],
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
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    ledgerAccount: {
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
    notes: {
      type: String,
      trim: true,
      maxlength: [400, 'Notes must be at most 400 characters'],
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

bankMasterSchema.index(
  { accountNumber: 1 },
  { unique: true, partialFilterExpression: { accountNumber: { $type: 'string', $gt: '' } } }
);
bankMasterSchema.index({ accountName: 1, company: 1 }, { unique: true });
bankMasterSchema.index({ accountName: 'text', bankName: 'text', accountNumber: 'text', branchName: 'text' });

module.exports = mongoose.model('BankMaster', bankMasterSchema, 'bankaccounts');
