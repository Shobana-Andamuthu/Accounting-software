const mongoose = require('mongoose');

const expenseLineSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    category: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 400, default: '' },
    expenseDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: [0.01, 'Item amount must be greater than 0'] },
  },
  { _id: true }
);

const attachmentSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true, trim: true },
    storedName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: true }
);

const expensePaymentSchema = new mongoose.Schema(
  {
    paymentNumber: { type: String, required: true, trim: true, uppercase: true },
    paymentDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: 0.01 },
    paymentMode: { type: String, trim: true, default: 'Bank Transfer (NEFT/RTGS)' },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    bankAccountName: { type: String, trim: true, default: 'Cash in Hand' },
    reference: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    bankingTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankingTransaction', default: null },
    isReversed: { type: Boolean, default: false },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: true }
);

const expenseSchema = new mongoose.Schema(
  {
    recordType: {
      type: String,
      enum: ['expense', 'reimbursement'],
      required: true,
      default: 'expense',
    },
    expenseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    title: { type: String, required: [true, 'Expense title is required'], trim: true, maxlength: 160 },
    category: { type: String, required: [true, 'Expense category is required'], trim: true, maxlength: 100 },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExpenseCategory', default: null },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    expenseDate: { type: Date, required: true, default: Date.now },
    taxPeriod: { type: String, trim: true, default: '' },
    financialYear: { type: String, trim: true, default: '' },

    items: { type: [expenseLineSchema], default: [] },
    amount: { type: Number, required: true, min: [0.01, 'Amount must be greater than 0'] },
    paidAmount: { type: Number, default: 0, min: 0 },
    balanceAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partially_paid', 'paid'],
      default: 'unpaid',
    },

    expenseAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    expenseAccountName: { type: String, trim: true, default: '' },

    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employeeName: { type: String, required: true, trim: true },
    employeeEmail: { type: String, trim: true, default: '' },

    preferredPaymentMode: {
      type: String,
      enum: ['Cash', 'Bank Transfer (NEFT/RTGS)', 'UPI', 'Cheque', 'Corporate Card', 'Other'],
      default: 'Bank Transfer (NEFT/RTGS)',
    },
    preferredBankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },

    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Paid', 'Cancelled'],
      default: 'Draft',
    },
    approvalLevel: { type: Number, default: 1, min: 1 },
    assignedApproverRoles: { type: [String], default: ['super_admin', 'admin', 'accountant'] },

    submittedAt: { type: Date, default: null },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedByName: { type: String, trim: true, default: '' },
    approvedAt: { type: Date, default: null },
    approvalNotes: { type: String, trim: true, maxlength: 400, default: '' },

    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedByName: { type: String, trim: true, default: '' },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 400, default: '' },

    employeeNotified: { type: Boolean, default: false },
    lastNotificationMessage: { type: String, trim: true, maxlength: 300, default: '' },

    accrualJournalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    payments: { type: [expensePaymentSchema], default: [] },
    attachments: { type: [attachmentSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

expenseSchema.index({ recordType: 1, expenseDate: -1 });
expenseSchema.index({ status: 1, recordType: 1 });
expenseSchema.index({ employee: 1, expenseDate: -1 });
expenseSchema.index({ category: 1, expenseDate: -1 });

module.exports = mongoose.model('Expense', expenseSchema, 'expenses');
