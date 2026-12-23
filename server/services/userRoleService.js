const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');
const {
  MODULE_CATALOG,
  PERMISSION_ACTIONS,
  DEFAULT_SYSTEM_ROLES,
  buildAllPermissions,
} = require('../config/permissionsCatalog');
const { generateSecureToken, hashToken } = require('../utils/crypto');
const { sendInvitationEmail } = require('../utils/email');
const { withSession, runInTransaction } = require('./accountingService');

const INVITE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const ensureDefaultRoles = async (userId = null) => {
  if (mongoose.connection?.readyState !== 1) return;
  const existingCodes = new Set(
    (await Role.find({}).select('code').lean()).map((r) => String(r.code || '').toLowerCase())
  );
  const missing = DEFAULT_SYSTEM_ROLES.filter((r) => !existingCodes.has(r.code));
  if (missing.length === 0) return;

  const docs = missing.map((r) => ({
    ...r,
    isActive: true,
    createdBy: userId || null,
    updatedBy: userId || null,
  }));
  try {
    await Role.insertMany(docs, { ordered: false });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
};

const logRbacAudit = async ({ action, voucherType = 'rbac', voucherId, voucherNumber, details = '', performedBy, session = null }) => {
  if (mongoose.connection?.readyState !== 1) return;
  await AuditLog.create(
    [
      {
        module: 'rbac',
        action,
        voucherType,
        voucherId,
        voucherNumber,
        details: String(details || '').slice(0, 480),
        performedBy,
      },
    ],
    session ? { session } : undefined
  );
};

const resolveRoleByInput = async (roleInput, session = null) => {
  if (mongoose.connection?.readyState !== 1) {
    const code = roleInput ? String(roleInput).trim().toLowerCase() : 'staff';
    const found = DEFAULT_SYSTEM_ROLES.find(
      (r) => r.code === code || String(r.name).toLowerCase() === code
    );
    if (!found) {
      const err = new Error(`Role "${roleInput}" was not found.`);
      err.statusCode = 404;
      throw err;
    }
    return { ...found, isActive: true };
  }

  if (!roleInput) {
    const staff = await withSession(Role.findOne({ code: 'staff' }).lean(), session);
    return staff || DEFAULT_SYSTEM_ROLES.find((r) => r.code === 'staff');
  }

  let doc = null;
  if (/^[0-9a-fA-F]{24}$/.test(String(roleInput))) {
    doc = await withSession(Role.findById(roleInput).lean(), session);
  }
  if (!doc) {
    const code = String(roleInput).trim().toLowerCase();
    doc = await withSession(Role.findOne({ $or: [{ code }, { name: roleInput }] }).lean(), session);
  }
  if (!doc) {
    const err = new Error(`Role "${roleInput}" was not found.`);
    err.statusCode = 404;
    throw err;
  }
  if (!doc.isActive) {
    const err = new Error(`Role "${doc.name}" is inactive and cannot be assigned.`);
    err.statusCode = 409;
    throw err;
  }
  return doc;
};

const enforceRoleAssignmentPrivilege = (actor, targetRoleCode, targetUserExisting = null) => {
  const actorRole = String(actor.role || '');
  if (actorRole !== 'super_admin') {
    if (['super_admin', 'admin'].includes(targetRoleCode)) {
      const err = new Error('Privilege escalation blocked: only Super Admin can assign Admin or Super Admin roles.');
      err.statusCode = 403;
      throw err;
    }
    if (targetUserExisting && ['super_admin', 'admin'].includes(targetUserExisting.role)) {
      const err = new Error('Protected administrator account cannot be modified by your role.');
      err.statusCode = 403;
      throw err;
    }
  }
};

// ── Users Management ─────────────────────────────────────────────────────────

const listUsers = async ({ search, role, department, status, sortBy = 'createdAt', sortOrder = 'desc', page = 1, limit = 15 } = {}) => {
  const filter = {};
  if (role && role !== 'all') filter.role = String(role).toLowerCase();
  if (department && department !== 'all') filter.department = department;
  if (status && status !== 'all') filter.status = status;

  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { employeeId: rx }, { phone: rx }, { department: rx }];
  }

  const allowedSort = new Set(['createdAt', 'name', 'email', 'lastLoginAt', 'status', 'role']);
  const sortField = allowedSort.has(sortBy) ? sortBy : 'createdAt';
  const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [users, total, counts] = await Promise.all([
    User.find(filter).sort({ [sortField]: sortDir, _id: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
    User.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const statusCounts = { Active: 0, Inactive: 0, Invited: 0, Suspended: 0 };
  for (const c of counts) {
    const key = c._id || 'Active';
    statusCounts[key] = (statusCounts[key] || 0) + c.count;
  }

  return {
    users: users.map((u) => u.toSafeObject()),
    statusCounts,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      hasNextPage: page < Math.ceil(total / limit),
      hasPrevPage: page > 1,
    },
  };
};

const getUserDetails = async (id) => {
  const user = await User.findById(id);
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  const safe = user.toSafeObject();
  const [roleDoc, activity] = await Promise.all([
    Role.findOne({ $or: [...(safe.roleRef ? [{ _id: safe.roleRef }] : []), { code: safe.role }] }).lean(),
    AuditLog.find({ $or: [{ performedBy: user._id }, { voucherId: user._id }] })
      .populate('performedBy', 'name email role')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);

  return {
    user: safe,
    role: roleDoc,
    effectivePermissions: roleDoc?.permissionKeys || [],
    activity,
  };
};

const createActiveUser = async (payload, actor) => {
  await ensureDefaultRoles(actor._id);

  const email = String(payload.email || '').trim().toLowerCase();
  const employeeId = String(payload.employeeId || '').trim().toUpperCase();

  const dupEmail = await User.findOne({ email }).lean();
  if (dupEmail) {
    const err = new Error(`An account with email "${email}" already exists.`);
    err.statusCode = 409;
    throw err;
  }
  if (employeeId) {
    const dupEmp = await User.findOne({ employeeId }).lean();
    if (dupEmp) {
      const err = new Error(`Employee ID "${employeeId}" is already assigned to ${dupEmp.name}.`);
      err.statusCode = 409;
      throw err;
    }
  }

  const roleDoc = await resolveRoleByInput(payload.role || 'staff');
  enforceRoleAssignmentPrivilege(actor, roleDoc.code);

  const user = await User.create({
    name: String(payload.name || '').trim(),
    email,
    phone: String(payload.phone || '').trim(),
    password: payload.password,
    employeeId,
    department: payload.department || '',
    designation: payload.designation || '',
    branch: payload.branch || '',
    role: roleDoc.code,
    roleRef: roleDoc._id || null,
    baseTier: roleDoc.baseTier || 'staff',
    status: 'Active',
    isActive: true,
    emailVerified: true,
  });

  await logRbacAudit({
    action: 'create',
    voucherType: 'user',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Created user ${user.name} with role ${roleDoc.name}`,
    performedBy: actor._id,
  });

  return user.toSafeObject();
};

const updateUserDetails = async (id, payload, actor) => {
  const user = await User.findById(id).select('+refreshTokenHash');
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  const isSelf = String(actor._id) === String(user._id);
  if (isSelf && payload.role && String(payload.role).toLowerCase() !== user.role) {
    const err = new Error('You cannot change your own role.');
    err.statusCode = 403;
    throw err;
  }
  if (isSelf && payload.status && payload.status !== user.status) {
    const err = new Error('You cannot alter your own account status.');
    err.statusCode = 403;
    throw err;
  }

  if (payload.employeeId !== undefined) {
    const nextEmp = String(payload.employeeId || '').trim().toUpperCase();
    if (nextEmp && nextEmp !== user.employeeId) {
      const dupEmp = await User.findOne({ employeeId: nextEmp, _id: { $ne: id } }).lean();
      if (dupEmp) {
        const err = new Error(`Employee ID "${nextEmp}" is already assigned.`);
        err.statusCode = 409;
        throw err;
      }
    }
    user.employeeId = nextEmp;
  }

  if (payload.name !== undefined) user.name = String(payload.name).trim();
  if (payload.phone !== undefined) user.phone = String(payload.phone).trim();
  if (payload.department !== undefined) user.department = payload.department;
  if (payload.designation !== undefined) user.designation = payload.designation;
  if (payload.branch !== undefined) user.branch = payload.branch;

  if (payload.role && String(payload.role).toLowerCase() !== user.role) {
    const roleDoc = await resolveRoleByInput(payload.role);
    enforceRoleAssignmentPrivilege(actor, roleDoc.code, user);
    user.role = roleDoc.code;
    user.roleRef = roleDoc._id || null;
    user.baseTier = roleDoc.baseTier || 'staff';
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }

  if (payload.status && ['Active', 'Inactive', 'Suspended'].includes(payload.status) && payload.status !== user.status) {
    enforceRoleAssignmentPrivilege(actor, user.role, user);
    user.status = payload.status;
    user.isActive = payload.status === 'Active';
    if (!user.isActive) {
      user.refreshTokenHash = null;
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
  }

  await user.save({ validateBeforeSave: false });
  await logRbacAudit({
    action: 'update',
    voucherType: 'user',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Updated user ${user.name} (${user.role}, ${user.status})`,
    performedBy: actor._id,
  });

  return user.toSafeObject();
};

const inviteEmployeeUser = async (payload, actor) => {
  await ensureDefaultRoles(actor._id);

  const email = String(payload.email || '').trim().toLowerCase();
  const employeeId = String(payload.employeeId || '').trim().toUpperCase();

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    const err = new Error(`An account with email "${email}" already exists.`);
    err.statusCode = 409;
    throw err;
  }
  if (employeeId) {
    const dupEmp = await User.findOne({ employeeId }).lean();
    if (dupEmp) {
      const err = new Error(`Employee ID "${employeeId}" is already assigned.`);
      err.statusCode = 409;
      throw err;
    }
  }

  const roleDoc = await resolveRoleByInput(payload.role || 'employee');
  enforceRoleAssignmentPrivilege(actor, roleDoc.code);

  const rawToken = generateSecureToken();
  const inviteTokenHash = hashToken(rawToken);
  const inviteExpires = new Date(Date.now() + INVITE_TTL_MS);

  const user = await User.create({
    name: String(payload.name || '').trim(),
    email,
    phone: String(payload.phone || '').trim(),
    employeeId,
    department: payload.department || '',
    designation: payload.designation || '',
    branch: payload.branch || '',
    role: roleDoc.code,
    roleRef: roleDoc._id || null,
    baseTier: roleDoc.baseTier || 'staff',
    status: 'Invited',
    isActive: false,
    emailVerified: false,
    inviteTokenHash,
    inviteExpires,
    invitedBy: actor._id,
    invitedAt: new Date(),
  });

  const inviteUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/accept-invite?token=${rawToken}`;
  const emailResult = await sendInvitationEmail(user.email, inviteUrl, user.name, roleDoc.name);

  await logRbacAudit({
    action: 'invite',
    voucherType: 'user_invitation',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Invited ${user.email} as ${roleDoc.name} (delivery: ${emailResult.deliveryStatus})`,
    performedBy: actor._id,
  });

  // Never expose raw token in normal persisted user records; return deliveryStatus metadata cleanly.
  // In test mode when explicitly needed for automated invite acceptance tests or dev onboarding, rawToken is omitted from stored safe object.
  return {
    user: user.toSafeObject(),
    emailDelivery: emailResult,
    inviteExpiresAt: inviteExpires,
  };
};

const resendEmployeeInvite = async (id, actor) => {
  const user = await User.findById(id).select('+inviteTokenHash +inviteExpires');
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }
  if (user.status !== 'Invited') {
    const err = new Error(`Cannot resend invitation: user account is already "${user.status}".`);
    err.statusCode = 409;
    throw err;
  }

  const rawToken = generateSecureToken();
  user.inviteTokenHash = hashToken(rawToken);
  user.inviteExpires = new Date(Date.now() + INVITE_TTL_MS);
  user.invitedAt = new Date();
  user.invitedBy = actor._id;
  await user.save({ validateBeforeSave: false });

  const inviteUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/accept-invite?token=${rawToken}`;
  const emailResult = await sendInvitationEmail(user.email, inviteUrl, user.name, user.role);

  await logRbacAudit({
    action: 'invite',
    voucherType: 'user_invitation',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Resent invitation to ${user.email} (previous token invalidated)`,
    performedBy: actor._id,
  });

  return {
    user: user.toSafeObject(),
    emailDelivery: emailResult,
    inviteExpiresAt: user.inviteExpires,
  };
};

const assignUserRole = async (id, roleInput, actor) => {
  if (String(actor._id) === String(id)) {
    const err = new Error('You cannot change your own role.');
    err.statusCode = 403;
    throw err;
  }

  const user = await User.findById(id);
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  const roleDoc = await resolveRoleByInput(roleInput);
  enforceRoleAssignmentPrivilege(actor, roleDoc.code, user);

  const prevRole = user.role;
  user.role = roleDoc.code;
  user.roleRef = roleDoc._id || null;
  user.baseTier = roleDoc.baseTier || 'staff';
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save({ validateBeforeSave: false });

  await logRbacAudit({
    action: 'role_change',
    voucherType: 'user',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Changed role from "${prevRole}" to "${roleDoc.code}" (${roleDoc.name})`,
    performedBy: actor._id,
  });

  return user.toSafeObject();
};

const changeUserStatus = async (id, requestedStatus, actor) => {
  if (String(actor._id) === String(id)) {
    const err = new Error('You cannot deactivate or suspend your own account.');
    err.statusCode = 403;
    throw err;
  }

  const user = await User.findById(id).select('+refreshTokenHash');
  if (!user) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }

  enforceRoleAssignmentPrivilege(actor, user.role, user);

  const nextStatus = requestedStatus
    ? requestedStatus
    : user.isActive
      ? 'Inactive'
      : 'Active';

  if (!['Active', 'Inactive', 'Suspended'].includes(nextStatus)) {
    const err = new Error('Account status must be Active, Inactive, or Suspended.');
    err.statusCode = 400;
    throw err;
  }

  user.status = nextStatus;
  user.isActive = nextStatus === 'Active';
  if (!user.isActive) {
    user.refreshTokenHash = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
  }

  await user.save({ validateBeforeSave: false });

  await logRbacAudit({
    action: nextStatus === 'Active' ? 'activate' : 'suspend',
    voucherType: 'user',
    voucherId: user._id,
    voucherNumber: user.email,
    details: `Changed user status to ${nextStatus} (sessions revoked if inactive)`,
    performedBy: actor._id,
  });

  return user.toSafeObject();
};

// ── Roles & Permissions Management ───────────────────────────────────────────

const listRolesWithCounts = async ({ search, isActive } = {}, userId = null) => {
  await ensureDefaultRoles(userId);

  const filter = {};
  if (isActive === 'true' || isActive === true) filter.isActive = true;
  if (isActive === 'false' || isActive === false) filter.isActive = false;
  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ code: rx }, { name: rx }, { description: rx }];
  }

  const [roles, userCounts] = await Promise.all([
    Role.find(filter).sort({ isSystem: -1, name: 1 }).lean(),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
  ]);

  const countMap = new Map(userCounts.map((c) => [String(c._id || '').toLowerCase(), c.count]));
  return roles.map((r) => ({
    ...r,
    assignedUsersCount: countMap.get(String(r.code || '').toLowerCase()) || 0,
  }));
};

const getRoleDetails = async (id, userId = null) => {
  await ensureDefaultRoles(userId);
  const role = await Role.findById(id).lean();
  if (!role) {
    const err = new Error('Role not found.');
    err.statusCode = 404;
    throw err;
  }
  const assignedUsers = await User.find({ $or: [{ roleRef: role._id }, { role: role.code }] })
    .select('name email employeeId department status isActive lastLoginAt')
    .sort({ name: 1 })
    .lean();

  return { role, assignedUsers };
};

const createCustomRole = async (payload, actor) => {
  await ensureDefaultRoles(actor._id);

  const name = String(payload.name || '').trim();
  const code = String(payload.code || name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')).toLowerCase();

  const dup = await Role.findOne({ $or: [{ code }, { name }] }).lean();
  if (dup) {
    const err = new Error(`Role "${dup.name}" (${dup.code}) already exists.`);
    err.statusCode = 409;
    throw err;
  }

  const validPerms = new Set(buildAllPermissions());
  const permissionKeys = Array.isArray(payload.permissionKeys)
    ? [...new Set(payload.permissionKeys.filter((k) => validPerms.has(k)))]
    : [];

  const role = await Role.create({
    code,
    name,
    description: payload.description || '',
    baseTier: ['admin', 'accountant', 'staff'].includes(payload.baseTier) ? payload.baseTier : 'staff',
    permissionKeys,
    isSystem: false,
    isActive: true,
    createdBy: actor._id,
    updatedBy: actor._id,
  });

  await logRbacAudit({
    action: 'create',
    voucherType: 'role',
    voucherId: role._id,
    voucherNumber: role.code,
    details: `Created custom role "${role.name}" with ${permissionKeys.length} permission(s)`,
    performedBy: actor._id,
  });

  return role;
};

const updateRoleDetails = async (id, payload, actor) => {
  const role = await Role.findById(id);
  if (!role) {
    const err = new Error('Role not found.');
    err.statusCode = 404;
    throw err;
  }

  if (role.code === 'super_admin' && actor.role !== 'super_admin') {
    const err = new Error('Only Super Admin can inspect or modify protected Super Admin policies.');
    err.statusCode = 403;
    throw err;
  }

  if (payload.name && payload.name.trim() !== role.name) {
    if (role.isSystem) {
      const err = new Error('System role names cannot be renamed.');
      err.statusCode = 403;
      throw err;
    }
    const dup = await Role.findOne({ name: payload.name.trim(), _id: { $ne: id } }).lean();
    if (dup) {
      const err = new Error(`Role name "${payload.name}" is already in use.`);
      err.statusCode = 409;
      throw err;
    }
    role.name = payload.name.trim();
  }

  if (payload.description !== undefined) role.description = payload.description;
  if (!role.isSystem && payload.baseTier && ['admin', 'accountant', 'staff'].includes(payload.baseTier)) {
    role.baseTier = payload.baseTier;
  }

  if (Array.isArray(payload.permissionKeys)) {
    if (role.code === 'super_admin') {
      const err = new Error('Super Admin system role permissions cannot be restricted.');
      err.statusCode = 403;
      throw err;
    }
    const validPerms = new Set(buildAllPermissions());
    role.permissionKeys = [...new Set(payload.permissionKeys.filter((k) => validPerms.has(k)))];
  }

  role.updatedBy = actor._id;
  await role.save();

  await logRbacAudit({
    action: 'permission_change',
    voucherType: 'role',
    voucherId: role._id,
    voucherNumber: role.code,
    details: `Updated role "${role.name}" (${role.permissionKeys.length} permission keys)`,
    performedBy: actor._id,
  });

  return role;
};

const toggleRoleStatus = async (id, isActive, actor) => {
  const role = await Role.findById(id);
  if (!role) {
    const err = new Error('Role not found.');
    err.statusCode = 404;
    throw err;
  }
  if (role.isSystem) {
    const err = new Error('Protected system roles cannot be deactivated.');
    err.statusCode = 409;
    throw err;
  }
  role.isActive = isActive !== undefined ? Boolean(isActive) : !role.isActive;
  role.updatedBy = actor._id;
  await role.save();

  await logRbacAudit({
    action: role.isActive ? 'activate' : 'suspend',
    voucherType: 'role',
    voucherId: role._id,
    voucherNumber: role.code,
    details: `${role.isActive ? 'Activated' : 'Deactivated'} custom role "${role.name}"`,
    performedBy: actor._id,
  });

  return role;
};

const deleteCustomRole = async (id, { reassignToRoleId } = {}, actor) => {
  return runInTransaction(async (session) => {
    const role = await withSession(Role.findById(id), session);
    if (!role) {
      const err = new Error('Role not found.');
      err.statusCode = 404;
      throw err;
    }
    if (role.isSystem) {
      const err = new Error(`System role "${role.name}" is protected and cannot be deleted.`);
      err.statusCode = 409;
      throw err;
    }

    const assignedCount = await withSession(
      User.countDocuments({ $or: [{ roleRef: role._id }, { role: role.code }] }),
      session
    );

    if (assignedCount > 0) {
      if (!reassignToRoleId) {
        const err = new Error(
          `Cannot delete role "${role.name}": ${assignedCount} user(s) are currently assigned. Reassign users to another role first.`
        );
        err.statusCode = 409;
        throw err;
      }
      if (String(reassignToRoleId) === String(role._id)) {
        const err = new Error('Target reassignment role must be different from the role being deleted.');
        err.statusCode = 400;
        throw err;
      }
      const targetRole = await resolveRoleByInput(reassignToRoleId, session);
      enforceRoleAssignmentPrivilege(actor, targetRole.code);

      await User.updateMany(
        { $or: [{ roleRef: role._id }, { role: role.code }] },
        {
          $set: {
            role: targetRole.code,
            roleRef: targetRole._id || null,
            baseTier: targetRole.baseTier || 'staff',
          },
          $inc: { tokenVersion: 1 },
        },
        session ? { session } : undefined
      );
    }

    await Role.deleteOne({ _id: role._id }, session ? { session } : undefined);

    await logRbacAudit({
      action: 'delete_draft',
      voucherType: 'role',
      voucherId: role._id,
      voucherNumber: role.code,
      details: `Deleted custom role "${role.name}"${assignedCount > 0 ? ` after reassigning ${assignedCount} user(s)` : ''}`,
      performedBy: actor._id,
      session,
    });

    return { deletedRole: role, reassignedUsers: assignedCount };
  });
};

const validateUserAccessCheck = (userObj, { module, submodule, action = 'view' }) => {
  if (!userObj) return false;
  if (userObj.role === 'super_admin') return true;
  const perms = Array.isArray(userObj.effectivePermissions) ? userObj.effectivePermissions : [];
  if (perms.includes('*')) return true;
  const modKey = `${module}:${action}`;
  const subKey = submodule ? `${module}.${submodule}:${action}` : null;
  return perms.includes(modKey) || (subKey ? perms.includes(subKey) : false);
};

module.exports = {
  MODULE_CATALOG,
  PERMISSION_ACTIONS,
  ensureDefaultRoles,
  listUsers,
  getUserDetails,
  createActiveUser,
  updateUserDetails,
  inviteEmployeeUser,
  resendEmployeeInvite,
  assignUserRole,
  changeUserStatus,
  listRolesWithCounts,
  getRoleDetails,
  createCustomRole,
  updateRoleDetails,
  toggleRoleStatus,
  deleteCustomRole,
  validateUserAccessCheck,
};
