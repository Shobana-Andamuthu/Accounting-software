const mongoose = require('mongoose');

const collectionFollowUpSchema = new mongoose.Schema(
  {
    followUpNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer is required'],
    },
    customerName: { type: String, required: true, trim: true },
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
    invoiceNumber: { type: String, trim: true, default: '' },
    followUpDate: { type: Date, default: Date.now },
    nextReminderDate: { type: Date, default: null },
    channel: {
      type: String,
      enum: ['Phone Call', 'Email', 'WhatsApp', 'SMS', 'In-Person', 'Notice'],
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
    promisedAmount: { type: Number, default: 0, min: [0, 'Promised amount cannot be negative'] },
    promisedDate: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    reminderSent: { type: Boolean, default: false },
    reminderSentAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

collectionFollowUpSchema.index({ customer: 1, followUpDate: -1 });
collectionFollowUpSchema.index({ status: 1, nextReminderDate: 1 });

module.exports = mongoose.model('CollectionFollowUp', collectionFollowUpSchema, 'collectionfollowups');
