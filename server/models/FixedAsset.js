const mongoose = require('mongoose');

const assetAttachmentSchema = new mongoose.Schema(
  {
    fileId: { type: String, required: true, trim: true },
    docType: {
      type: String,
      enum: ['invoice', 'warranty', 'image', 'disposal', 'other'],
      default: 'other',
    },
    originalName: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 1 },
    storedPath: { type: String, required: true, trim: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const assetMovementSchema = new mongoose.Schema(
  {
    movedAt: { type: Date, default: Date.now },
    fromLocation: { type: String, trim: true, default: '' },
    toLocation: { type: String, trim: true, default: '' },
    fromDepartment: { type: String, trim: true, default: '' },
    toDepartment: { type: String, trim: true, default: '' },
    fromEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    fromEmployeeName: { type: String, trim: true, default: '' },
    toEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    toEmployeeName: { type: String, trim: true, default: '' },
    reason: { type: String, trim: true, maxlength: 300, default: '' },
    movedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    movedByName: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const assetMaintenanceSchema = new mongoose.Schema(
  {
    maintenanceDate: { type: Date, required: true, default: Date.now },
    description: { type: String, required: true, trim: true, maxlength: 400 },
    vendorName: { type: String, trim: true, maxlength: 140, default: '' },
    cost: { type: Number, default: 0, min: 0 },
    nextDueDate: { type: Date, default: null },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recordedByName: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const disposalSubSchema = new mongoose.Schema(
  {
    isDisposed: { type: Boolean, default: false },
    disposalDate: { type: Date, default: null },
    disposalReason: { type: String, trim: true, maxlength: 200, default: '' },
    disposalProceeds: { type: Number, default: 0, min: 0 },
    buyerName: { type: String, trim: true, maxlength: 140, default: '' },
    buyerContact: { type: String, trim: true, maxlength: 140, default: '' },
    disposalReference: { type: String, trim: true, maxlength: 100, default: '' },
    disposalNotes: { type: String, trim: true, maxlength: 500, default: '' },
    settlementMode: {
      type: String,
      enum: ['bank', 'cash', 'receivable', 'write_off'],
      default: 'write_off',
    },
    bankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },
    bankAccountName: { type: String, trim: true, default: '' },
    bookValueAtDisposal: { type: Number, default: 0, min: 0 },
    profitOrLoss: { type: Number, default: 0 },
    disposalType: {
      type: String,
      enum: ['', 'gain', 'loss', 'break_even'],
      default: '',
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    bankingTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'BankingTransaction', default: null },
    disposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    disposedByName: { type: String, trim: true, default: '' },
    disposedAt: { type: Date, default: null },
  },
  { _id: false }
);

const fixedAssetSchema = new mongoose.Schema(
  {
    assetCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Asset name is required'],
      trim: true,
      maxlength: [160, 'Asset name cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssetCategory',
      required: [true, 'Asset category is required'],
    },
    categoryName: { type: String, trim: true, default: '' },

    purchaseDate: { type: Date, required: [true, 'Purchase date is required'] },
    putToUseDate: { type: Date, default: null },
    purchaseCost: {
      type: Number,
      required: [true, 'Purchase cost is required'],
      min: [0.01, 'Purchase cost must be greater than 0'],
    },
    residualValue: {
      type: Number,
      default: 0,
      min: [0, 'Residual value cannot be negative'],
    },
    usefulLifeYears: {
      type: Number,
      default: 5,
      min: [0, 'Useful life cannot be negative'],
      max: [100, 'Useful life cannot exceed 100 years'],
    },
    isDepreciable: { type: Boolean, default: true },
    depreciationMethod: {
      type: String,
      enum: ['SLM', 'WDV', 'None'],
      default: 'SLM',
    },
    depreciationRatePct: {
      type: Number,
      default: 0,
      min: [0, 'Depreciation rate cannot be negative'],
      max: [100, 'Depreciation rate cannot exceed 100%'],
    },
    proratePolicy: {
      type: String,
      enum: ['actual_days', 'full_month', 'full_year'],
      default: 'actual_days',
    },

    accumulatedDepreciation: { type: Number, default: 0, min: 0 },
    currentBookValue: { type: Number, default: 0, min: 0 },
    lastDepreciatedDate: { type: Date, default: null },

    // Purchase & Supplier integration
    linkedPurchaseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
    linkedPurchaseNumber: { type: String, trim: true, default: '' },
    linkedPurchaseLineId: { type: String, trim: true, default: '' },
    vendorInvoiceNo: { type: String, trim: true, maxlength: 80, default: '' },
    purchaseReference: { type: String, trim: true, maxlength: 120, default: '' },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    supplierName: { type: String, trim: true, maxlength: 160, default: '' },

    // Physical tracking & assignment
    location: { type: String, trim: true, maxlength: 160, default: '' },
    department: { type: String, trim: true, maxlength: 120, default: '' },
    assignedEmployee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedEmployeeName: { type: String, trim: true, maxlength: 140, default: '' },
    serialNumber: { type: String, trim: true, maxlength: 120, default: '' },
    warrantyExpiry: { type: Date, default: null },
    warrantyProvider: { type: String, trim: true, maxlength: 140, default: '' },
    warrantyNotes: { type: String, trim: true, maxlength: 400, default: '' },

    // Ledger accounts & acquisition journal
    assetAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    accumulatedDepAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    depExpenseAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    disposalGainLossAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount', default: null },
    acquisitionJournalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    acquisitionPaymentMode: { type: String, enum: ['payable', 'bank', 'cash', 'none'], default: 'payable' },
    acquisitionBankAccount: { type: mongoose.Schema.Types.ObjectId, ref: 'BankMaster', default: null },

    status: {
      type: String,
      enum: ['Active', 'Under Maintenance', 'Fully Depreciated', 'Disposed', 'Inactive'],
      default: 'Active',
    },

    attachments: { type: [assetAttachmentSchema], default: [] },
    movementHistory: { type: [assetMovementSchema], default: [] },
    maintenanceHistory: { type: [assetMaintenanceSchema], default: [] },
    disposal: { type: disposalSubSchema, default: () => ({}) },

    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

fixedAssetSchema.index({ status: 1, category: 1, purchaseDate: -1 });
fixedAssetSchema.index({ department: 1, location: 1 });
fixedAssetSchema.index(
  { serialNumber: 1 },
  { unique: true, partialFilterExpression: { serialNumber: { $type: 'string', $gt: '' } } }
);
fixedAssetSchema.index(
  { linkedPurchaseId: 1, linkedPurchaseLineId: 1 },
  {
    unique: true,
    partialFilterExpression: { linkedPurchaseId: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('FixedAsset', fixedAssetSchema, 'fixedassets');
