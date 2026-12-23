const AuditLog = require('../models/AuditLog');
const { successResponse } = require('../utils/response');
const {
  MODULE_CATALOG,
  PERMISSION_ACTIONS,
  listRolesWithCounts,
  getRoleDetails,
  createCustomRole,
  updateRoleDetails,
  toggleRoleStatus,
  deleteCustomRole,
  validateUserAccessCheck,
} = require('../services/userRoleService');

const getCatalog = async (req, res, next) => {
  try {
    return successResponse(res, 200, 'Permission catalog retrieved.', {
      modules: MODULE_CATALOG,
      actions: PERMISSION_ACTIONS,
    });
  } catch (error) {
    next(error);
  }
};

const getEffectivePermissions = async (req, res, next) => {
  try {
    return successResponse(res, 200, 'Effective permissions retrieved.', {
      role: req.user.role,
      roleName: req.user.roleName || req.user.role,
      baseTier: req.user.baseTier || 'staff',
      effectivePermissions: req.user.effectivePermissions || [],
    });
  } catch (error) {
    next(error);
  }
};

const validateAccess = async (req, res, next) => {
  try {
    const { module, submodule, action = 'view' } = req.body || {};
    const granted = validateUserAccessCheck(req.user, { module, submodule, action });
    const checkedPermission = submodule ? `${module}.${submodule}:${action}` : `${module}:${action}`;
    return successResponse(res, 200, granted ? 'Access granted.' : 'Access restricted.', {
      granted,
      allowed: granted,
      checkedPermission,
      module,
      submodule,
      action,
      role: req.user.role,
    });
  } catch (error) {
    next(error);
  }
};

const getRoles = async (req, res, next) => {
  try {
    const roles = await listRolesWithCounts(req.query, req.user._id);
    return successResponse(res, 200, 'Roles retrieved successfully.', { roles });
  } catch (error) {
    next(error);
  }
};

const getRoleById = async (req, res, next) => {
  try {
    const data = await getRoleDetails(req.params.id, req.user._id);
    return successResponse(res, 200, 'Role details retrieved.', data);
  } catch (error) {
    next(error);
  }
};

const postRole = async (req, res, next) => {
  try {
    const role = await createCustomRole(req.body, req.user);
    return successResponse(res, 201, `Role "${role.name}" created successfully.`, { role });
  } catch (error) {
    next(error);
  }
};

const putRole = async (req, res, next) => {
  try {
    const role = await updateRoleDetails(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Role "${role.name}" updated successfully.`, { role });
  } catch (error) {
    next(error);
  }
};

const putRolePermissions = async (req, res, next) => {
  try {
    const role = await updateRoleDetails(req.params.id, { permissionKeys: req.body.permissionKeys }, req.user);
    return successResponse(res, 200, `Permissions updated for "${role.name}".`, { role });
  } catch (error) {
    next(error);
  }
};

const patchRoleStatus = async (req, res, next) => {
  try {
    const role = await toggleRoleStatus(req.params.id, req.body?.isActive, req.user);
    return successResponse(res, 200, `Role "${role.name}" ${role.isActive ? 'activated' : 'deactivated'}.`, { role });
  } catch (error) {
    next(error);
  }
};

const removeRole = async (req, res, next) => {
  try {
    const reassignToRoleId = req.body?.reassignToRoleId || req.query.reassignToRoleId;
    const result = await deleteCustomRole(req.params.id, { reassignToRoleId }, req.user);
    return successResponse(res, 200, `Custom role "${result.deletedRole.name}" deleted cleanly.`, result);
  } catch (error) {
    next(error);
  }
};

const getRbacAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;
    const filter = { module: 'rbac' };
    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('performedBy', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);
    return successResponse(res, 200, 'Security & RBAC audit logs retrieved.', {
      logs,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCatalog,
  getEffectivePermissions,
  validateAccess,
  getRoles,
  getRoleById,
  postRole,
  putRole,
  putRolePermissions,
  patchRoleStatus,
  removeRole,
  getRbacAuditLogs,
};
