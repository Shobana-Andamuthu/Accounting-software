const { successResponse } = require('../utils/response');
const {
  listUsers,
  getUserDetails,
  createActiveUser,
  updateUserDetails,
  inviteEmployeeUser,
  resendEmployeeInvite,
  assignUserRole,
  changeUserStatus,
} = require('../services/userRoleService');

const getAllUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const { search, role, department, status, sortBy, sortOrder } = req.query;

    const data = await listUsers({ search, role, department, status, sortBy, sortOrder, page, limit });
    return successResponse(res, 200, 'Users retrieved successfully.', data);
  } catch (error) {
    next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const data = await getUserDetails(req.params.id);
    return successResponse(res, 200, 'User retrieved successfully.', data);
  } catch (error) {
    next(error);
  }
};

const createUser = async (req, res, next) => {
  try {
    const user = await createActiveUser(req.body, req.user);
    return successResponse(res, 201, `User "${user.name}" created successfully.`, { user });
  } catch (error) {
    next(error);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const user = await updateUserDetails(req.params.id, req.body, req.user);
    return successResponse(res, 200, `User "${user.name}" updated successfully.`, { user });
  } catch (error) {
    next(error);
  }
};

const inviteUser = async (req, res, next) => {
  try {
    const result = await inviteEmployeeUser(req.body, req.user);
    return successResponse(res, 201, result.emailDelivery?.message || 'Employee invitation generated.', result);
  } catch (error) {
    next(error);
  }
};

const resendInvite = async (req, res, next) => {
  try {
    const result = await resendEmployeeInvite(req.params.id, req.user);
    return successResponse(res, 200, result.emailDelivery?.message || 'Invitation resent cleanly.', result);
  } catch (error) {
    next(error);
  }
};

const updateUserRole = async (req, res, next) => {
  try {
    const roleInput = req.body.role || req.body.roleId;
    const user = await assignUserRole(req.params.id, roleInput, req.user);
    return successResponse(res, 200, 'User role updated successfully.', { user });
  } catch (error) {
    next(error);
  }
};

const updateUserStatus = async (req, res, next) => {
  try {
    const user = await changeUserStatus(req.params.id, req.body?.status, req.user);
    return successResponse(res, 200, `User status changed to ${user.status}.`, { user });
  } catch (error) {
    next(error);
  }
};

const getUserActivity = async (req, res, next) => {
  try {
    const data = await getUserDetails(req.params.id);
    return successResponse(res, 200, 'User activity retrieved.', { activity: data.activity });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  inviteUser,
  resendInvite,
  updateUserRole,
  updateUserStatus,
  getUserActivity,
};
