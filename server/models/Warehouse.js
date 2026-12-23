const mongoose = require('mongoose');

const warehouseSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Warehouse code is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Warehouse code must be at least 2 characters'],
      maxlength: [20, 'Warehouse code must be at most 20 characters'],
    },
    name: {
      type: String,
      required: [true, 'Warehouse name is required'],
      trim: true,
      minlength: [2, 'Warehouse name must be at least 2 characters'],
      maxlength: [120, 'Warehouse name must be at most 120 characters'],
    },
    type: {
      type: String,
      enum: ['main', 'branch', 'transit', 'cold_storage', 'bonded'],
      default: 'branch',
    },
    contactPerson: { type: String, trim: true, maxlength: 100, default: '' },
    phone: { type: String, trim: true, maxlength: 25, default: '' },
    email: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
    address: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    notes: { type: String, trim: true, maxlength: 400, default: '' },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

warehouseSchema.index({ code: 1 }, { unique: true });
warehouseSchema.index({ name: 1 }, { unique: true });
warehouseSchema.index({ name: 'text', code: 'text', 'address.city': 'text' });

module.exports = mongoose.model('Warehouse', warehouseSchema, 'warehouses');

