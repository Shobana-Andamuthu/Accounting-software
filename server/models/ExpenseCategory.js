const mongoose = require('mongoose');

const expenseCategorySchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Category code is required'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: 25,
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
      maxlength: 100,
    },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    defaultLedgerAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      default: null,
    },
    requiresReceipt: { type: Boolean, default: false },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ExpenseCategory', expenseCategorySchema, 'expensecategories');
