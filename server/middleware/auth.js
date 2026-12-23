const mongoose = require('mongoose');
const { verifyAccessToken, verifyRefreshToken } = require('../utils/jwt');
const { hashToken } = require('../utils/crypto');
const { errorResponse } = require('../utils/response');
const { DEFAULT_SYSTEM_ROLES } = require('../config/permissionsCatalog');
const User = require('../models/User');
const Role = require('../models/Role');

const resolveUserPermissions = async (userObj) => {
  const roleCode = String(userObj.role || 'staff').toLowerCase();
  if (mongoose.connection?.readyState === 1) {
    try {
      const roleDoc = await Role.findOne({
        $or: [
          ...(userObj.roleRef ? [{ _id: userObj.roleRef }] : []),
          { code: roleCode },
        ],
        isActive: { $ne: false },
      }).lean();
      if (roleDoc) {
        return {
          roleName: roleDoc.name,
          baseTier: roleDoc.baseTier || userObj.baseTier || 'staff',
          effectivePermissions: roleDoc.permissionKeys || [],
        };
      }
    } catch {
      // Fallback below
    }
  }
  const sysDef = DEFAULT_SYSTEM_ROLES.find((r) => r.code === roleCode);
  return {
    roleName: sysDef?.name || userObj.role,
    baseTier: sysDef?.baseTier || userObj.baseTier || 'staff',
    effectivePermissions: sysDef?.permissionKeys || [],
  };
};

/**
 * Authenticate middleware — validates the access token from cookie or Authorization header.
 * Enforces active status & tokenVersion revocation; attaches req.user & effectivePermissions.
 */
const authenticate = async (req, res, next) => {
  try {
    let token = req.cookies && req.cookies.accessToken;

    if (!token) {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.substring(7);
      }
    }

    if (!token) {
      return errorResponse(res, 401, 'Access token is required. Please log in.');
    }

    const decoded = verifyAccessToken(token);

    const user = await User.findById(decoded.userId);
    if (!user) {
      return errorResponse(res, 401, 'User not found. Please log in again.');
    }

    if (!user.isActive || (user.status && user.status !== 'Active')) {
      return errorResponse(res, 401, 'Your account has been deactivated. Contact an administrator.');
    }

    if (decoded.tv !== undefined && user.tokenVersion !== undefined && decoded.tv !== user.tokenVersion) {
      return errorResponse(res, 401, 'Session has been revoked. Please log in again.');
    }

    const safeUser = user.toSafeObject();
    const permMeta = await resolveUserPermissions(safeUser);
    req.user = {
      ...safeUser,
      roleName: permMeta.roleName,
      baseTier: permMeta.baseTier,
      effectivePermissions: permMeta.effectivePermissions,
    };
    next();
  } catch (error) {
    return errorResponse(res, 401, 'Invalid or expired access token. Please log in again.');
  }
};

/**
 * Authenticate refresh token middleware.
 */
const authenticateRefreshToken = async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies.refreshToken;

    if (!token) {
      return errorResponse(res, 401, 'Refresh token is required. Please log in.');
    }

    const decoded = verifyRefreshToken(token);

    const user = await User.findById(decoded.userId).select('+refreshTokenHash');
    if (!user) {
      return errorResponse(res, 401, 'User not found. Please log in again.');
    }

    if (!user.isActive || (user.status && user.status !== 'Active')) {
      return errorResponse(res, 401, 'Your account has been deactivated. Contact an administrator.');
    }

    if (!user.refreshTokenHash) {
      return errorResponse(res, 401, 'Session expired. Please log in again.');
    }

    const tokenHash = hashToken(token);
    if (tokenHash !== user.refreshTokenHash) {
      user.refreshTokenHash = null;
      await user.save({ validateBeforeSave: false });
      return errorResponse(res, 401, 'Invalid refresh token. Please log in again.');
    }

    req.user = user.toSafeObject();
    req.refreshTokenRaw = token;
    req.userDoc = user;
    next();
  } catch (error) {
    return errorResponse(res, 401, 'Invalid or expired refresh token. Please log in again.');
  }
};

module.exports = {
  authenticate,
  authenticateRefreshToken,
  resolveUserPermissions,
};
