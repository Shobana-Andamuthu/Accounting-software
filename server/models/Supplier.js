const mongoose = require('mongoose');

const gstinRegex = /^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const panRegex = /^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const supplierSchema = new mongoose.Schema(
  {
    supplierCode: {
      type: String,
      required: [true, 'Supplier code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Supplier code must be at least 2 characters'],
      maxlength: [20, 'Supplier code must be at most 20 characters'],
    },
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      minlength: [2, 'Supplier name must be at least 2 characters'],
      maxlength: [150, 'Supplier name must be at most 150 characters'],
    },
    contactPerson: {
      type: String,
      trim: true,
      maxlength: [100, 'Contact person must be at most 100 characters'],
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^\+?[\d\s\-().]{7,20}$/, 'Please provide a valid phone number'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^$|^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Please provide a valid email address'],
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [gstinRegex, 'Please provide a valid 15-character GSTIN'],
    },
    pan: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [panRegex, 'Please provide a valid 10-character PAN'],
    },
    billingAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    paymentTermsDays: {
      type: Number,
      default: 30,
      min: [0, 'Payment terms cannot be negative'],
    },
    creditLimit: {
      type: Number,
      default: 0,
      min: [0, 'Credit limit cannot be negative'],
    },
    openingBalance: {
      type: Number,
      default: 0,
      min: [0, 'Opening balance cannot be negative'],
    },
    outstandingBalance: {
      type: Number,
      default: 0,
    },
    balanceType: {
      type: String,
      enum: {
        values: ['payable', 'receivable'],
        message: 'Balance type must be payable or receivable',
      },
      default: 'payable',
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
    defaultTax: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TaxMaster',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes must be at most 500 characters'],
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

supplierSchema.index(
  { supplierCode: 1 },
  { unique: true, partialFilterExpression: { supplierCode: { $type: 'string', $gt: '' } } }
);
supplierSchema.index(
  { gstin: 1 },
  { unique: true, partialFilterExpression: { gstin: { $type: 'string', $gt: '' } } }
);
supplierSchema.index({ name: 'text', supplierCode: 'text', phone: 'text', gstin: 'text', email: 'text' });

module.exports = mongoose.model('Supplier', supplierSchema);
