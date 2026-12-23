const mongoose = require('mongoose');

const ewbExtensionSchema = new mongoose.Schema(
  {
    extendedAt: { type: Date, default: Date.now },
    remainingDistanceKm: { type: Number, default: 0 },
    reason: { type: String, trim: true, default: '' },
    newValidUntil: { type: Date, default: null },
    vehicleNumber: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const ewayBillRecordSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ['sale', 'purchase', 'delivery', 'manual'],
      required: true,
      default: 'sale',
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    documentNumber: { type: String, required: true, trim: true, uppercase: true },
    documentDate: { type: Date, required: true, default: Date.now },
    supplyDirection: {
      type: String,
      enum: ['Outward', 'Inward'],
      default: 'Outward',
    },
    subSupplyType: { type: String, trim: true, default: 'Supply' },
    consignor: {
      name: { type: String, trim: true, default: '' },
      gstin: { type: String, trim: true, uppercase: true, default: '' },
      address: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    consignee: {
      name: { type: String, trim: true, default: '' },
      gstin: { type: String, trim: true, uppercase: true, default: '' },
      address: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    transporterId: { type: String, trim: true, uppercase: true, default: '' },
    transporterName: { type: String, trim: true, default: '' },
    transportMode: {
      type: String,
      enum: ['Road', 'Rail', 'Air', 'Ship'],
      default: 'Road',
    },
    vehicleNumber: { type: String, trim: true, uppercase: true, default: '' },
    vehicleType: { type: String, enum: ['Regular', 'ODC'], default: 'Regular' },
    transportDocNo: { type: String, trim: true, default: '' },
    approxDistanceKm: { type: Number, default: 100, min: 1 },
    itemList: { type: Array, default: [] },
    totalTaxableValue: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalValue: { type: Number, default: 0 },
    ewbPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    validationErrors: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['Draft', 'Ready', 'Pending Portal Integration', 'Generated', 'Extended', 'Cancelled', 'Failed'],
      default: 'Draft',
    },
    ewayBillNumber: { type: String, trim: true, default: '' },
    ewayBillDate: { type: Date, default: null },
    validUntil: { type: Date, default: null },
    extensionHistory: { type: [ewbExtensionSchema], default: [] },
    cancelReason: { type: String, trim: true, default: '' },
    cancelledAt: { type: Date, default: null },
    retryCount: { type: Number, default: 0 },
    lastAttemptAt: { type: Date, default: null },
    lastError: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

ewayBillRecordSchema.index(
  { sourceType: 1, sourceId: 1 },
  { unique: true, partialFilterExpression: { sourceId: { $type: 'objectId' } } }
);
ewayBillRecordSchema.index(
  { ewayBillNumber: 1 },
  { unique: true, partialFilterExpression: { ewayBillNumber: { $type: 'string', $gt: '' } } }
);
ewayBillRecordSchema.index({ status: 1, documentDate: -1 });

module.exports = mongoose.model('EwayBillRecord', ewayBillRecordSchema, 'ewaybillrecords');
