const { verifyAccessToken, verifyRefreshToken } = require('../utils/jwt');
const { hashToken } = require('../utils/crypto');
const { errorResponse } = require('../utils/response');
const User = require('../models/User');

/**
 * Authenticate middleware — validates the access token from cookie or Authorization header.
 * Attaches req.user = user.toSafeObject() on success.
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

    if (!user.isActive) {
      return errorResponse(res, 401, 'Your account has been deactivated. Contact an administrator.');
    }

    req.user = user.toSafeObject();
    next();
  } catch (error) {
    return errorResponse(res, 401, 'Invalid or expired access token. Please log in again.');
  }
};

/**
 * Authenticate refresh token middleware.
 * Reads refresh token from cookie, verifies it, and checks the hash against DB.
 * Attaches req.user and req.refreshTokenRaw on success.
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

    if (!user.isActive) {
      return errorResponse(res, 401, 'Your account has been deactivated. Contact an administrator.');
    }

    if (!user.refreshTokenHash) {
      return errorResponse(res, 401, 'Session expired. Please log in again.');
    }

    const tokenHash = hashToken(token);
    if (tokenHash !== user.refreshTokenHash) {
      // Possible token reuse — clear the stored hash (security measure)
      user.refreshTokenHash = null;
      await user.save({ validateBeforeSave: false });
      return errorResponse(res, 401, 'Invalid refresh token. Please log in again.');
    }

    req.user = user.toSafeObject();
    req.refreshTokenRaw = token;
    req.userDoc = user; // expose the full doc for controllers that need it
    next();
  } catch (error) {
    return errorResponse(res, 401, 'Invalid or expired refresh token. Please log in again.');
  }
};

module.exports = {
  authenticate,
  authenticateRefreshToken,
};
