const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Supplier/Vendor name is required'],
      trim: true,
      minlength: [2, 'Supplier name must be at least 2 characters'],
      maxlength: [150, 'Supplier name must be at most 150 characters'],
    },
    contactPerson: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Contact person name must be at most 100 characters'],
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
    pan: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [
        /^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
        'Please provide a valid 10-character PAN number',
      ],
    },
    address: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    bankDetails: {
      bankName: { type: String, trim: true, default: '' },
      accountNumber: { type: String, trim: true, default: '' },
      ifscCode: { type: String, trim: true, uppercase: true, default: '' },
      branch: { type: String, trim: true, default: '' },
      upiId: { type: String, trim: true, default: '' },
    },
    paymentTerms: {
      type: String,
      enum: {
        values: [
          'Net 15 Days',
          'Net 30 Days',
          'Net 45 Days',
          'Net 60 Days',
          'Immediate / COD',
          'Advance 100%',
        ],
        message: 'Invalid payment terms selected',
      },
      default: 'Net 30 Days',
    },
    openingBalance: {
      type: Number,
      default: 0,
      min: [0, 'Opening balance cannot be negative'],
    },
    balanceType: {
      type: String,
      enum: {
        values: ['payable', 'advance'],
        message: 'Balance type must be payable (Cr) or advance (Dr)',
      },
      default: 'payable',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Notes cannot exceed 500 characters'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

supplierSchema.index({ name: 'text', phone: 'text', email: 'text', gstin: 'text' });
supplierSchema.index({ isActive: 1 });
supplierSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Supplier', supplierSchema);
