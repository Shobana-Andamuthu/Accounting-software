const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    module: { type: String, trim: true, required: true, default: 'accounting' },
    action: {
      type: String,
      enum: [
        'create_draft',
        'update_draft',
        'post',
        'delete_draft',
        'cancel',
        'reverse',
        'create',
        'update',
        'approve',
        'reject',
        'dispatch',
        'receive',
        'import',
        'match',
        'unmatch',
        'reconcile',
      ],
      required: true,
    },
    voucherType: { type: String, trim: true, default: 'journal' },
    voucherId: { type: mongoose.Schema.Types.ObjectId, required: true },
    voucherNumber: { type: String, trim: true, required: true },
    details: { type: String, trim: true, maxlength: 500, default: '' },
    amount: { type: Number, default: 0 },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ voucherId: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema, 'auditlogs');
