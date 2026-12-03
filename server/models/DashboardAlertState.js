const mongoose = require('mongoose');

const dashboardAlertStateSchema = new mongoose.Schema(
  {
    alertKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['active', 'acknowledged'],
      default: 'active',
    },
    severity: {
      type: String,
      enum: ['critical', 'warning', 'info'],
      default: 'info',
    },
    category: {
      type: String,
      trim: true,
      default: 'general',
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DashboardAlertState', dashboardAlertStateSchema);
