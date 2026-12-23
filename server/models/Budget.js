const mongoose = require('mongoose');

const budgetLineSchema = new mongoose.Schema(
  {
    lineType: {
      type: String,
      enum: ['expense', 'income'],
      required: true,
      default: 'expense',
    },
    costCentre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CostCentre',
      required: [true, 'Cost Centre is required on each budget line'],
    },
    costCentreCode: { type: String, trim: true, default: '' },
    costCentreName: { type: String, trim: true, default: '' },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ChartAccount',
      required: [true, 'Account is required on each budget line'],
    },
    accountCode: { type: String, trim: true, default: '' },
    accountName: { type: String, trim: true, default: '' },
    plannedAmount: {
      type: Number,
      required: [true, 'Planned amount is required'],
      min: [0.01, 'Planned amount must be greater than 0'],
    },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: true }
);

const budgetRevisionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true, min: 1 },
    editedAt: { type: Date, default: Date.now },
    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    editedByName: { type: String, trim: true, default: '' },
    previousTotal: { type: Number, default: 0 },
    newTotal: { type: Number, default: 0 },
    summary: { type: String, trim: true, maxlength: 400, default: '' },
  },
  { _id: true }
);

const budgetSchema = new mongoose.Schema(
  {
    budgetCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Budget name is required'],
      trim: true,
      maxlength: [160, 'Budget name cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters'],
      default: '',
    },
    financialYear: {
      type: String,
      required: [true, 'Financial year is required'],
      trim: true,
    },
    periodType: {
      type: String,
      enum: ['monthly', 'quarterly', 'yearly'],
      required: true,
      default: 'yearly',
    },
    periodKey: {
      type: String,
      required: true,
      trim: true,
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },

    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    companyName: { type: String, trim: true, default: '' },
    costCentre: { type: mongoose.Schema.Types.ObjectId, ref: 'CostCentre', default: null },
    costCentreName: { type: String, trim: true, default: '' },
    department: { type: String, trim: true, maxlength: 120, default: '' },

    lines: {
      type: [budgetLineSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one budget line item is required'],
    },
    totalPlannedExpense: { type: Number, default: 0, min: 0 },
    totalPlannedIncome: { type: Number, default: 0, min: 0 },
    totalAllocatedBudget: { type: Number, required: true, min: 0.01 },

    version: { type: Number, default: 1, min: 1 },
    allowMultipleVersions: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Active', 'Closed'],
      default: 'Draft',
    },

    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, trim: true, default: '' },
    approvedAt: { type: Date, default: null },
    approvalNotes: { type: String, trim: true, maxlength: 400, default: '' },

    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedByName: { type: String, trim: true, default: '' },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 400, default: '' },

    activatedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    revisions: { type: [budgetRevisionSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

budgetSchema.index({ financialYear: 1, periodKey: 1, status: 1 });
budgetSchema.index({ costCentre: 1, status: 1 });

module.exports = mongoose.model('Budget', budgetSchema, 'budgets');
