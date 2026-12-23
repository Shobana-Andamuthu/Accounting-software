const mongoose = require('mongoose');
const { PERMISSIONS } = require('../config/constants');
const { errorResponse } = require('../utils/response');
const AuditLog = require('../models/AuditLog');

const logAccessDenied = (req, reason) => {
  if (mongoose.connection?.readyState !== 1 || !req.user?._id) return;
  AuditLog.create({
    module: 'rbac',
    action: 'access_denied',
    voucherType: 'access_control',
    voucherId: req.user._id,
    voucherNumber: req.originalUrl?.slice(0, 60) || 'API',
    details: reason.slice(0, 480),
    performedBy: req.user._id,
  }).catch(() => {});
};

/**
 * Role-based authorization middleware.
 * Supports direct role code match AND baseTier fallback for specialized/custom roles.
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 401, 'You must be logged in to access this resource.');
    }
    const allowed = roles.includes(req.user.role) || (req.user.baseTier && roles.includes(req.user.baseTier));
    if (!allowed) {
      const msg = `Access denied. Required role: ${roles.join(' or ')}. Your role: ${req.user.role}`;
      logAccessDenied(req, msg);
      return errorResponse(res, 403, msg);
    }
    next();
  };
};

/**
 * Granular Permission-based authorization middleware.
 * Evaluates effectivePermissions (from Role model / catalog) and falls back to legacy PERMISSIONS map.
 */
const authorizePermission = (...requiredPermissions) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 401, 'You must be logged in to access this resource.');
    }
    if (req.user.role === 'super_admin') return next();

    const effective = Array.isArray(req.user.effectivePermissions) && req.user.effectivePermissions.length > 0
      ? req.user.effectivePermissions
      : PERMISSIONS[req.user.role] || [];

    const hasPerm = requiredPermissions.some((p) => effective.includes(p) || effective.includes('*'));
    if (!hasPerm) {
      const msg = `Access denied. Missing required permission: ${requiredPermissions.join(' or ')}`;
      logAccessDenied(req, msg);
      return errorResponse(res, 403, msg);
    }
    next();
  };
};

module.exports = {
  authorize,
  authorizePermission,
};
