const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: [true, 'Business / Company Name is required'],
      trim: true,
      maxlength: [150, 'Business name cannot exceed 150 characters'],
      default: 'AccuBooks Enterprises',
    },
    tradeName: {
      type: String,
      trim: true,
      maxlength: [150, 'Trade name cannot exceed 150 characters'],
      default: 'AccuBooks',
    },
    businessType: {
      type: String,
      enum: [
        'Proprietorship',
        'Partnership',
        'LLP',
        'Private Limited',
        'Public Limited',
        'Trust/Society',
        'Individual',
      ],
      default: 'Private Limited',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'billing@accubooks.com',
    },
    phone: {
      type: String,
      trim: true,
      default: '+91 98765 43210',
    },
    website: {
      type: String,
      trim: true,
      default: 'https://accubooks.com',
    },
    pan: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'AAACA1234F',
    },
    cin: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'U72900TN2026PTC123456',
    },
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      default: '33AAACA1234F1Z5',
    },
    state: {
      type: String,
      trim: true,
      default: 'Tamil Nadu',
    },
    stateCode: {
      type: String,
      trim: true,
      default: '33',
    },
    address: {
      street: { type: String, trim: true, default: '123 Anna Salai, Mount Road' },
      city: { type: String, trim: true, default: 'Chennai' },
      state: { type: String, trim: true, default: 'Tamil Nadu' },
      pincode: { type: String, trim: true, default: '600002' },
      country: { type: String, trim: true, default: 'India' },
    },
    financialYear: {
      currentFY: { type: String, default: '2026-2027' },
      startDate: { type: String, default: '2026-04-01' },
      endDate: { type: String, default: '2027-03-31' },
      booksBeginningDate: { type: String, default: '2026-04-01' },
    },
    logo: {
      type: String,
      default: '', // Data URI (Base64) or Image URL
    },
    invoiceConfig: {
      prefix: { type: String, trim: true, default: 'INV/26-27/' },
      startingNumber: { type: Number, default: 1 },
      suffix: { type: String, trim: true, default: '' },
      templateStyle: {
        type: String,
        enum: ['modern', 'classic', 'minimal', 'tax_invoice'],
        default: 'modern',
      },
      termsAndConditions: {
        type: String,
        default:
          '1. Goods once sold will not be accepted back or exchanged.\n2. Payment is due within 15 days of invoice date.\n3. Delayed payments are subject to 18% p.a. interest.\n4. Disputes subject to local jurisdiction only.',
      },
      notes: {
        type: String,
        default: 'Thank you for your business!',
      },
      bankDetails: {
        bankName: { type: String, default: 'HDFC Bank' },
        accountName: { type: String, default: 'AccuBooks Enterprises' },
        accountNumber: { type: String, default: '50200012345678' },
        ifscCode: { type: String, default: 'HDFC0001234' },
        branch: { type: String, default: 'Mount Road, Chennai' },
        upiId: { type: String, default: 'accubooks@hdfcbank' },
      },
      signatory: {
        name: { type: String, default: 'Authorized Signatory' },
        designation: { type: String, default: 'Finance Director' },
        signatureImage: { type: String, default: '' },
      },
    },
    taxDefaults: {
      defaultGstRate: { type: Number, default: 18 },
      isComposition: { type: Boolean, default: false },
      reverseChargeDefault: { type: Boolean, default: false },
      pricesIncludeTax: { type: Boolean, default: false },
      hsnMandatory: { type: Boolean, default: true },
      compositionRate: { type: Number, default: 1 },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

const Company = mongoose.model('Company', companySchema);

module.exports = Company;
