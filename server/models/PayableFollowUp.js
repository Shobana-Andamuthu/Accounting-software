const mongoose = require('mongoose');

const payableFollowUpSchema = new mongoose.Schema(
  {
    followUpNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Supplier is required'],
    },
    supplierName: { type: String, required: true, trim: true },
    purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
    billNumber: { type: String, trim: true, default: '' },
    followUpDate: { type: Date, default: Date.now },
    nextReminderDate: { type: Date, default: null },
    channel: {
      type: String,
      enum: ['Phone Call', 'Email', 'WhatsApp', 'SMS', 'Bank Advice', 'Internal Note'],
      default: 'Phone Call',
    },
    status: {
      type: String,
      enum: ['Scheduled', 'Reminded', 'Promised', 'Completed', 'Escalated', 'Cancelled'],
      default: 'Scheduled',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
    },
    plannedAmount: { type: Number, default: 0, min: [0, 'Planned amount cannot be negative'] },
    plannedPaymentDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    reminderSent: { type: Boolean, default: false },
    reminderSentAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

payableFollowUpSchema.index({ supplier: 1, followUpDate: -1 });
payableFollowUpSchema.index({ status: 1, nextReminderDate: 1 });

module.exports = mongoose.model('PayableFollowUp', payableFollowUpSchema, 'payablefollowups');
