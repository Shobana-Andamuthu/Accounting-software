const mongoose = require('mongoose');

const docSeqSchema = {
  prefix: { type: String, trim: true, uppercase: true, required: true },
  nextNumber: { type: Number, min: 1, default: 1 },
  padding: { type: Number, min: 2, max: 6, default: 3 },
  effectiveFrom: { type: Date, default: Date.now },
};

const erpSettingSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    general: {
      language: { type: String, enum: ['en-IN', 'en-US', 'ta-IN', 'hi-IN'], default: 'en-IN' },
      defaultLandingPage: { type: String, trim: true, default: '/dashboard' },
      dateFormat: { type: String, enum: ['DD-MM-YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'], default: 'DD-MM-YYYY' },
      timeZone: { type: String, trim: true, default: 'Asia/Kolkata' },
      numberFormat: { type: String, enum: ['indian', 'international'], default: 'indian' },
      decimalPlaces: { type: Number, min: 0, max: 4, default: 2 },
      currencyDisplay: { type: String, enum: ['symbol', 'code'], default: 'symbol' },
    },
    financial: {
      defaultCurrency: { type: String, trim: true, uppercase: true, default: 'INR' },
      currencySymbol: { type: String, trim: true, default: '₹' },
      decimalPlaces: { type: Number, min: 0, max: 4, default: 2 },
      defaultFinancialYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'FinancialYear', default: null },
      accountingBasis: { type: String, enum: ['accrual', 'cash'], default: 'accrual' },
      defaultPaymentTerms: { type: String, trim: true, default: 'Net 30 Days' },
      taxDisplay: { type: String, enum: ['exclusive', 'inclusive'], default: 'exclusive' },
      gstDefaultScope: { type: String, enum: ['intra', 'inter'], default: 'intra' },
    },
    notifications: {
      emailEnabled: { type: Boolean, default: false },
      inAppEnabled: { type: Boolean, default: true },
      paymentReminders: { type: Boolean, default: true },
      invoiceReminders: { type: Boolean, default: true },
      approvalNotifications: { type: Boolean, default: true },
      dueDateNotifications: { type: Boolean, default: true },
      reminderDaysBeforeDue: { type: Number, min: 0, max: 90, default: 3 },
    },
    display: {
      theme: { type: String, enum: ['light', 'compact'], default: 'light' },
      tablePageSize: { type: Number, min: 5, max: 100, default: 15 },
      defaultSortOrder: { type: String, enum: ['desc', 'asc'], default: 'desc' },
      sidebarCollapsedDefault: { type: Boolean, default: false },
      showDashboardKpis: { type: Boolean, default: true },
      showDashboardAlerts: { type: Boolean, default: true },
    },
    documents: {
      defaultInvoiceTemplate: { type: String, enum: ['classic', 'modern', 'compact'], default: 'modern' },
      showCompanyLogoOnDocs: { type: Boolean, default: true },
      showGstinOnDocs: { type: Boolean, default: true },
      defaultTermsAndConditions: {
        type: String,
        trim: true,
        maxlength: [1000, 'Terms cannot exceed 1000 characters'],
        default: 'Goods once sold will not be taken back. Subject to local jurisdiction.',
      },
      defaultFooterNote: {
        type: String,
        trim: true,
        maxlength: [300, 'Footer note cannot exceed 300 characters'],
        default: 'This is a computer-generated document.',
      },
      sequences: {
        salesInvoice: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'INV-2627-' } },
        purchaseBill: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'BILL-2627-' } },
        quotation: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'QTN-2627-' } },
        salesOrder: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'SO-2627-' } },
        purchaseOrder: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'PO-2627-' } },
        receiptVoucher: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'RCPT-2627-' } },
        paymentVoucher: { ...docSeqSchema, prefix: { type: String, trim: true, uppercase: true, default: 'PMT-2627-' } },
      },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

erpSettingSchema.index({ company: 1 }, { unique: true });

module.exports = mongoose.model('ErpSetting', erpSettingSchema);
