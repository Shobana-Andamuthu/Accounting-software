const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Customer name must be at least 2 characters'],
      maxlength: [150, 'Customer name must be at most 150 characters'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [
        /^$|^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email address',
      ],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [
        /^\+?[\d\s\-().]{7,20}$/,
        'Please provide a valid phone number',
      ],
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [
        /^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Please provide a valid 15-character GSTIN',
      ],
    },
    billingAddress: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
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
    balanceType: {
      type: String,
      enum: {
        values: ['receivable', 'payable'],
        message: 'Balance type must be receivable or payable',
      },
      default: 'receivable',
    },
    paymentTermsDays: {
      type: Number,
      default: 30,
      min: [0, 'Payment terms cannot be negative'],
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
  {
    timestamps: true,
  }
);

customerSchema.index({ name: 'text', phone: 'text', gstin: 'text', email: 'text' });
customerSchema.index(
  { gstin: 1 },
  { unique: true, partialFilterExpression: { gstin: { $type: 'string', $gt: '' } } }
);

const Customer = mongoose.model('Customer', customerSchema);

module.exports = Customer;

