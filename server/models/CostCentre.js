const mongoose = require('mongoose');

const costCentreSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Cost Centre code is required'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [24, 'Cost Centre code cannot exceed 24 characters'],
    },
    name: {
      type: String,
      required: [true, 'Cost Centre name is required'],
      trim: true,
      maxlength: [120, 'Cost Centre name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    department: { type: String, trim: true, maxlength: 120, default: '' },
    branch: { type: String, trim: true, maxlength: 120, default: '' },
    businessUnit: { type: String, trim: true, maxlength: 120, default: '' },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    managerName: { type: String, trim: true, maxlength: 140, default: '' },
    parentCostCentre: { type: mongoose.Schema.Types.ObjectId, ref: 'CostCentre', default: null },
    parentCostCentreName: { type: String, trim: true, default: '' },
    mappedAccounts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ChartAccount' }],
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

costCentreSchema.index({ name: 1, isActive: 1 });
costCentreSchema.index({ parentCostCentre: 1 });
costCentreSchema.index({ department: 1, branch: 1 });

module.exports = mongoose.model('CostCentre', costCentreSchema, 'costcentres');
