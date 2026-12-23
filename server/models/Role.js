const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Role code is required'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: [50, 'Role code cannot exceed 50 characters'],
    },
    name: {
      type: String,
      required: [true, 'Role name is required'],
      unique: true,
      trim: true,
      maxlength: [80, 'Role name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [400, 'Description cannot exceed 400 characters'],
      default: '',
    },
    baseTier: {
      type: String,
      enum: ['super_admin', 'admin', 'accountant', 'staff'],
      required: true,
      default: 'staff',
    },
    permissionKeys: {
      type: [String],
      default: [],
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

roleSchema.index({ isActive: 1, isSystem: -1, name: 1 });

module.exports = mongoose.model('Role', roleSchema, 'roles');
