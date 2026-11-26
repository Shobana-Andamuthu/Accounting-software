const { PERMISSIONS } = require('../config/constants');
const { errorResponse } = require('../utils/response');

/**
 * Role-based authorization middleware.
 * Checks whether the authenticated user's role is in the allowed roles list.
 * @param {...string} roles - Allowed roles
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 401, 'You must be logged in to access this resource.');
    }
    if (!roles.includes(req.user.role)) {
      return errorResponse(
        res,
        403,
        `Access denied. Required role: ${roles.join(' or ')}. Your role: ${req.user.role}`
      );
    }
    next();
  };
};

/**
 * Permission-based authorization middleware.
 * Checks whether the authenticated user's role has the specified permission.
 * @param {string} permission - Required permission string
 */
const authorizePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return errorResponse(res, 401, 'You must be logged in to access this resource.');
    }
    const userPermissions = PERMISSIONS[req.user.role] || [];
    if (!userPermissions.includes(permission)) {
      return errorResponse(
        res,
        403,
        `Access denied. You do not have the required permission: ${permission}`
      );
    }
    next();
  };
};

module.exports = {
  authorize,
  authorizePermission,
};
