const User = require('../models/User');
const { ROLES } = require('../config/constants');
const { successResponse, errorResponse } = require('../utils/response');

/**
 * GET /api/users
 * Returns all users paginated, sorted by createdAt desc.
 * Requires: super_admin or admin role.
 */
const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(),
    ]);

    const safeUsers = users.map((u) => u.toSafeObject());

    return successResponse(res, 200, 'Users retrieved successfully.', {
      users: safeUsers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/users/:id
 * Returns a single user by ID.
 * Requires: super_admin or admin role.
 */
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return errorResponse(res, 404, 'User not found.');
    }

    return successResponse(res, 200, 'User retrieved successfully.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/users/:id/role
 * Update a user's role.
 * - super_admin can assign any role
 * - admin can only assign accountant or staff
 * - Neither can change their own role
 */
const updateUserRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    const targetUserId = req.params.id;
    const requestingUser = req.user;

    // Cannot change own role
    if (requestingUser._id.toString() === targetUserId) {
      return errorResponse(res, 403, 'You cannot change your own role.');
    }

    // Validate provided role
    const validRoles = Object.values(ROLES);
    if (!role || !validRoles.includes(role)) {
      return errorResponse(
        res,
        400,
        `Invalid role. Must be one of: ${validRoles.join(', ')}`
      );
    }

    // Admin can only assign accountant or staff
    if (requestingUser.role === ROLES.ADMIN) {
      const allowedByAdmin = [ROLES.ACCOUNTANT, ROLES.STAFF];
      if (!allowedByAdmin.includes(role)) {
        return errorResponse(
          res,
          403,
          'As an admin, you can only assign the accountant or staff role.'
        );
      }
    }

    const user = await User.findById(targetUserId);
    if (!user) {
      return errorResponse(res, 404, 'User not found.');
    }

    user.role = role;
    await user.save({ validateBeforeSave: false });

    return successResponse(res, 200, 'User role updated successfully.', {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/users/:id/status
 * Toggle a user's isActive status.
 * - Cannot deactivate own account
 * - If deactivating, also clears refreshTokenHash to force logout
 */
const updateUserStatus = async (req, res, next) => {
  try {
    const targetUserId = req.params.id;
    const requestingUser = req.user;

    if (requestingUser._id.toString() === targetUserId) {
      return errorResponse(res, 403, 'You cannot deactivate your own account.');
    }

    const user = await User.findById(targetUserId).select('+refreshTokenHash');
    if (!user) {
      return errorResponse(res, 404, 'User not found.');
    }

    const wasActive = user.isActive;
    user.isActive = !wasActive;

    // If deactivating, clear refresh token to force logout
    if (wasActive && !user.isActive) {
      user.refreshTokenHash = null;
    }

    await user.save({ validateBeforeSave: false });

    const statusLabel = user.isActive ? 'activated' : 'deactivated';

    return successResponse(res, 200, `User ${statusLabel} successfully.`, {
      user: user.toSafeObject(),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
};
