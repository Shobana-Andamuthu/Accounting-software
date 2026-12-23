const mongoose = require('mongoose');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const { generateSecureToken, hashToken } = require('../utils/crypto');
const { successResponse, errorResponse } = require('../utils/response');
const { setAuthCookies, clearAuthCookies } = require('../services/tokenService');
const { sendPasswordResetEmail } = require('../utils/email');

/**
 * POST /api/auth/register
 * Public. Always assigns 'staff' role regardless of request body.
 */
const register = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body;

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return errorResponse(res, 409, 'An account with this email already exists.');
    }

    const user = await User.create({
      name,
      email,
      phone,
      password,
      role: 'staff', // always staff on public registration
    });

    const payload = { userId: user._id.toString(), role: user.role, tv: user.tokenVersion || 0 };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken({ userId: user._id.toString() });

    user.refreshTokenHash = hashToken(refreshToken);
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });

    if (mongoose.connection?.readyState === 1) {
      AuditLog.create({
        module: 'rbac',
        action: 'login',
        voucherType: 'auth_session',
        voucherId: user._id,
        voucherNumber: user.email,
        details: `User logged in (${user.role})`,
        performedBy: user._id,
      }).catch(() => {});
    }

    setAuthCookies(res, accessToken, refreshToken);

    return successResponse(res, 201, 'Account created successfully.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      '+password +refreshTokenHash'
    );

    if (!user) {
      return errorResponse(res, 401, 'Invalid credentials.');
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return errorResponse(res, 401, 'Invalid credentials.');
    }

    if (!user.isActive) {
      return errorResponse(res, 403, 'Your account has been deactivated. Contact an administrator.');
    }

    const payload = { userId: user._id.toString(), role: user.role, tv: user.tokenVersion || 0 };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken({ userId: user._id.toString() });

    user.refreshTokenHash = hashToken(refreshToken);
    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });

    if (mongoose.connection?.readyState === 1) {
      AuditLog.create({
        module: 'rbac',
        action: 'login',
        voucherType: 'auth_session',
        voucherId: user._id,
        voucherNumber: user.email,
        details: `User logged in (${user.role})`,
        performedBy: user._id,
      }).catch(() => {});
    }

    setAuthCookies(res, accessToken, refreshToken);

    return successResponse(res, 200, 'Login successful.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Requires authenticate middleware.
 */
const logout = async (req, res, next) => {
  try {
    clearAuthCookies(res);

    if (req.user && req.user._id) {
      try {
        const user = await User.findById(req.user._id).select('+refreshTokenHash');
        if (user) {
          user.refreshTokenHash = null;
          await user.save({ validateBeforeSave: false });
        }
        if (mongoose.connection?.readyState === 1) {
          AuditLog.create({
            module: 'rbac',
            action: 'logout',
            voucherType: 'auth_session',
            voucherId: req.user._id,
            voucherNumber: req.user.email || 'USER',
            details: 'User logged out cleanly',
            performedBy: req.user._id,
          }).catch(() => {});
        }
      } catch (dbError) {
        // Log but do not rethrow — cookies are already cleared
        console.error('[logout] Failed to clear refreshTokenHash:', dbError.message);
      }
    }

    return successResponse(res, 200, 'Logged out successfully.');
  } catch (error) {
    // Always clear cookies even on unexpected errors
    clearAuthCookies(res);
    next(error);
  }
};

/**
 * POST /api/auth/refresh
 * Reads refresh token from cookie directly. Implements token rotation.
 */
const refresh = async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies.refreshToken;

    if (!token) {
      return errorResponse(res, 401, 'Refresh token is required. Please log in.');
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch (err) {
      clearAuthCookies(res);
      return errorResponse(res, 401, 'Invalid or expired refresh token. Please log in again.');
    }

    const user = await User.findById(decoded.userId).select('+refreshTokenHash');
    if (!user) {
      clearAuthCookies(res);
      return errorResponse(res, 401, 'User not found. Please log in again.');
    }

    if (!user.isActive) {
      clearAuthCookies(res);
      return errorResponse(res, 401, 'Your account has been deactivated.');
    }

    if (!user.refreshTokenHash) {
      clearAuthCookies(res);
      return errorResponse(res, 401, 'Session expired. Please log in again.');
    }

    const tokenHash = hashToken(token);
    if (tokenHash !== user.refreshTokenHash) {
      // Possible token reuse attack — invalidate session
      user.refreshTokenHash = null;
      await user.save({ validateBeforeSave: false });
      clearAuthCookies(res);
      return errorResponse(res, 401, 'Token reuse detected. Please log in again.');
    }

    // Issue new tokens (rotation)
    const payload = { userId: user._id.toString(), role: user.role, tv: user.tokenVersion || 0 };
    const newAccessToken = generateAccessToken(payload);
    const newRefreshToken = generateRefreshToken({ userId: user._id.toString() });

    user.refreshTokenHash = hashToken(newRefreshToken);
    await user.save({ validateBeforeSave: false });

    setAuthCookies(res, newAccessToken, newRefreshToken);

    return successResponse(res, 200, 'Token refreshed successfully.', {
      accessToken: newAccessToken,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me
 * Requires authenticate middleware. Returns current user.
 */
const me = async (req, res, next) => {
  try {
    return successResponse(res, 200, 'User profile retrieved successfully.', {
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/forgot-password
 * Always returns 200 regardless of whether email exists (security: no user enumeration).
 */
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const genericMessage = 'If that email is registered, a reset link has been sent.';

    const user = await User.findOne({ email: email.toLowerCase() });

    if (user) {
      const rawToken = generateSecureToken();
      const tokenHash = hashToken(rawToken);

      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await user.save({ validateBeforeSave: false });

      const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/reset-password?token=${rawToken}`;

      try {
        await sendPasswordResetEmail(user.email, resetUrl, user.name);
      } catch (emailError) {
        // If email fails, roll back the token to avoid phantom reset links
        user.passwordResetTokenHash = null;
        user.passwordResetExpires = null;
        await user.save({ validateBeforeSave: false });
        console.error('[forgotPassword] Email send failed:', emailError.message);
        return errorResponse(res, 500, 'Failed to send reset email. Please try again later.');
      }
    }

    return successResponse(res, 200, genericMessage);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/reset-password
 */
const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;

    const tokenHash = hashToken(token);

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordResetTokenHash +passwordResetExpires +refreshTokenHash');

    if (!user) {
      return errorResponse(res, 400, 'Invalid or expired reset token. Please request a new one.');
    }

    user.password = newPassword;
    user.passwordResetTokenHash = null;
    user.passwordResetExpires = null;
    user.refreshTokenHash = null; // invalidate all sessions

    await user.save();

    clearAuthCookies(res);

    return successResponse(res, 200, 'Password reset successfully. Please log in with your new password.');
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/auth/update-profile
 * Requires authenticate middleware.
 */
const updateProfile = async (req, res, next) => {
  try {
    const { name, phone } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) {
      return errorResponse(res, 404, 'User not found.');
    }

    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;

    await user.save();

    return successResponse(res, 200, 'Profile updated successfully.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/auth/change-password
 * Requires authenticate middleware.
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user._id).select('+password +refreshTokenHash');
    if (!user) {
      return errorResponse(res, 404, 'User not found.');
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return errorResponse(res, 401, 'Current password is incorrect.');
    }

    user.password = newPassword;
    user.refreshTokenHash = null; // invalidate all other sessions
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    return successResponse(res, 200, 'Password changed successfully. Please log in again on other devices.');
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/invite/:token
 * Verify an invitation token without consuming it.
 */
const verifyInvitationToken = async (req, res, next) => {
  try {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken) return errorResponse(res, 400, 'Invitation token is required.');

    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      inviteTokenHash: tokenHash,
      inviteExpires: { $gt: new Date() },
      status: 'Invited',
    }).select('name email role employeeId department');

    if (!user) {
      return errorResponse(res, 400, 'Invitation link is invalid, expired, or has already been used.');
    }

    return successResponse(res, 200, 'Invitation is valid.', {
      invitation: {
        name: user.name,
        email: user.email,
        role: user.role,
        employeeId: user.employeeId,
        department: user.department,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/accept-invite
 * Single-use employee invitation acceptance: sets strong password, activates user, clears token.
 */
const acceptInvitation = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const pw = String(password || '');
    const strongPwRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d]).+$/;
    if (!token || pw.length < 8 || !strongPwRegex.test(pw)) {
      return errorResponse(
        res,
        400,
        'Valid invitation token and strong password (min 8 chars with upper, lower, number, and symbol) are required.'
      );
    }

    const tokenHash = hashToken(String(token).trim());
    const user = await User.findOne({
      inviteTokenHash: tokenHash,
      inviteExpires: { $gt: new Date() },
      status: 'Invited',
    }).select('+inviteTokenHash +inviteExpires +password +refreshTokenHash');

    if (!user) {
      return errorResponse(res, 400, 'Invalid, expired, or already-used invitation token.');
    }

    user.password = password;
    user.status = 'Active';
    user.isActive = true;
    user.emailVerified = true;
    user.inviteTokenHash = null;
    user.inviteExpires = null;
    user.inviteAcceptedAt = new Date();
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    if (mongoose.connection?.readyState === 1) {
      await AuditLog.create({
        module: 'rbac',
        action: 'invite_accept',
        voucherType: 'user_invitation',
        voucherId: user._id,
        voucherNumber: user.email,
        details: `Employee ${user.name} accepted invitation and activated account`,
        performedBy: user._id,
      });
    }

    return successResponse(res, 200, 'Account activated successfully. You can now log in.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  refresh,
  me,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
  verifyInvitationToken,
  acceptInvitation,
};
