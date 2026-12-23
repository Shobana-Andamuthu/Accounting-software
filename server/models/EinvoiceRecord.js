const mongoose = require('mongoose');

const einvoiceRecordSchema = new mongoose.Schema(
  {
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: [true, 'Sales Invoice reference is required'],
      unique: true,
    },
    invoiceNumber: { type: String, required: true, trim: true, uppercase: true },
    invoiceDate: { type: Date, required: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    sellerName: { type: String, trim: true, default: '' },
    sellerGstin: { type: String, trim: true, uppercase: true, default: '' },
    buyerName: { type: String, trim: true, default: '' },
    buyerGstin: { type: String, trim: true, uppercase: true, default: '' },
    placeOfSupply: { type: String, trim: true, default: '' },
    taxableValue: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalInvoiceValue: { type: Number, default: 0 },
    irpPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    validationErrors: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['Draft', 'Ready', 'Pending Portal Integration', 'Generated', 'Cancelled', 'Failed'],
      default: 'Draft',
    },
    irn: { type: String, trim: true, default: '' },
    ackNo: { type: String, trim: true, default: '' },
    ackDate: { type: Date, default: null },
    signedQrCode: { type: String, trim: true, default: '' },
    apiProvider: { type: String, trim: true, default: 'NIC IRP v1.1' },
    retryCount: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date, default: null },
    lastError: { type: String, trim: true, default: '' },
    cancelReason: { type: String, trim: true, default: '' },
    cancelRemarks: { type: String, trim: true, default: '' },
    cancelledAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

einvoiceRecordSchema.index(
  { irn: 1 },
  { unique: true, partialFilterExpression: { irn: { $type: 'string', $gt: '' } } }
);
einvoiceRecordSchema.index({ status: 1, invoiceDate: -1 });

module.exports = mongoose.model('EinvoiceRecord', einvoiceRecordSchema, 'einvoicerecords');
