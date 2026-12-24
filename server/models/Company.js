const mongoose = require('mongoose');

const gstinRegex = /^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const panRegex = /^$|^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const tanRegex = /^$|^[A-Z]{4}[0-9]{5}[A-Z]{1}$/;

const addressBlockSchema = {
  street: { type: String, trim: true, default: '' },
  city: { type: String, trim: true, default: '' },
  state: { type: String, trim: true, default: '' },
  pincode: { type: String, trim: true, default: '' },
  country: { type: String, trim: true, default: 'India' },
};

const companySchema = new mongoose.Schema(
  {
    companyCode: {
      type: String,
      required: [true, 'Company code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Company code must be at least 2 characters'],
      maxlength: [20, 'Company code must be at most 20 characters'],
    },
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [150, 'Company name must be at most 150 characters'],
    },
    legalName: {
      type: String,
      trim: true,
      maxlength: [150, 'Legal name must be at most 150 characters'],
      default: '',
    },
    registrationNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: [60, 'Registration number must be at most 60 characters'],
      default: '',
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
      match: [panRegex, 'Please provide a valid 10-character PAN (e.g. ABCDE1234F)'],
    },
    tan: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      match: [tanRegex, 'Please provide a valid 10-character TAN (e.g. CHEA12345B)'],
    },
    businessType: {
      type: String,
      trim: true,
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      maxlength: [100, 'Industry must be at most 100 characters'],
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^$|^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Please provide a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      match: [/^\+?[\d\s\-().]{7,20}$/, 'Please provide a valid phone number'],
    },
    website: {
      type: String,
      trim: true,
      maxlength: [200, 'Website URL must be at most 200 characters'],
      default: '',
    },
    address: addressBlockSchema,
    billingAddress: addressBlockSchema,
    shippingAddress: addressBlockSchema,
    logo: {
      fileName: { type: String, trim: true, default: '' },
      mimeType: { type: String, trim: true, default: '' },
      fileSize: { type: Number, default: 0 },
      dataUrl: { type: String, default: '' },
      updatedAt: { type: Date, default: null },
    },
    taxConfig: {
      defaultGstType: { type: String, enum: ['CGST_SGST', 'IGST'], default: 'CGST_SGST' },
      gstRegistrationType: { type: String, enum: ['Regular', 'Composition', 'Unregistered'], default: 'Regular' },
      reverseChargeApplicable: { type: Boolean, default: false },
      defaultTdsEnabled: { type: Boolean, default: false },
      defaultTcsEnabled: { type: Boolean, default: false },
    },
    numberFormat: {
      dateFormat: { type: String, default: 'DD-MM-YYYY' },
      numberSystem: { type: String, enum: ['indian', 'international'], default: 'indian' },
      decimalPlaces: { type: Number, min: 0, max: 4, default: 2 },
      currencySymbol: { type: String, trim: true, default: '₹' },
    },
    financialYearStart: {
      type: String,
      trim: true,
      default: 'April',
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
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

companySchema.index(
  { companyCode: 1 },
  { unique: true, partialFilterExpression: { companyCode: { $type: 'string', $gt: '' } } }
);
companySchema.index(
  { gstin: 1 },
  { unique: true, partialFilterExpression: { gstin: { $type: 'string', $gt: '' } } }
);
companySchema.index({ name: 'text', businessName: 'text', companyCode: 'text', gstin: 'text', email: 'text' });

module.exports = mongoose.model('Company', companySchema);
