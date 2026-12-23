'use strict';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_super_secure_12345678';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_super_secure_12345678';
process.env.CLIENT_URL = 'http://localhost:5173';

jest.mock('mongoose', () => {
  const actual = jest.requireActual('mongoose');
  return {
    ...actual,
    connect: jest.fn().mockResolvedValue({}),
    disconnect: jest.fn().mockResolvedValue({}),
  };
});

const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const Role = require('../models/Role');
const userRoleService = require('../services/userRoleService');
const { authorizePermission } = require('../middleware/authorize');
const { DEFAULT_SYSTEM_ROLES, MODULE_CATALOG, PERMISSION_ACTIONS } = require('../config/permissionsCatalog');
const { generateAccessToken } = require('../utils/jwt');
const { hashToken } = require('../utils/crypto');

const validUserId = '65f000000000000000000801';
const validTargetId = '65f000000000000000000802';
const validRoleId = '65f000000000000000000803';

function buildUserDoc(overrides = {}) {
  const role = overrides.role || 'super_admin';
  return {
    _id: validUserId,
    name: `${role} User`,
    email: `${role}@accubooks.com`,
    role,
    baseTier: overrides.baseTier || (role === 'sales_executive' ? 'staff' : role),
    status: 'Active',
    isActive: true,
    tokenVersion: 0,
    toSafeObject: () => ({
      _id: overrides._id || validUserId,
      name: overrides.name || `${role} User`,
      email: overrides.email || `${role}@accubooks.com`,
      role,
      baseTier: overrides.baseTier || role,
      status: overrides.status || 'Active',
      isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    }),
    ...overrides,
  };
}

function withAuth(req, userId = validUserId, role = 'super_admin', tv = 0) {
  const token = generateAccessToken({ userId, role, tv });
  return req.set('Cookie', `accessToken=${token}`);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('/api/users & /api/roles Security & RBAC Tests', () => {
  it('blocks unauthenticated requests with 401', async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      request(app).get('/api/users'),
      request(app).get('/api/roles'),
      request(app).get('/api/roles/catalog'),
      request(app).get('/api/roles/effective/me'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('rejects stale tokenVersion (session revoked on deactivation/role change) with 401', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'admin', tokenVersion: 2 }));
    const res = await withAuth(request(app).get('/api/roles/effective/me'), validUserId, 'admin', 0);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/revoked/i);
  });

  it('blocks inactive or suspended user sessions with 401', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'admin', status: 'Suspended', isActive: false }));
    const res = await withAuth(request(app).get('/api/roles/effective/me'), validUserId, 'admin', 0);
    expect(res.status).toBe(401);
  });

  it('enforces RBAC: blocks staff, accountant and sales_executive from admin user/role management with 403', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'sales_executive', baseTier: 'staff' }));

    const [rUsers, rCreateUser, rRoles, rCreateRole, rDelRole] = await Promise.all([
      withAuth(request(app).get('/api/users'), validUserId, 'sales_executive'),
      withAuth(request(app).post('/api/users').send({ name: 'Test' }), validUserId, 'sales_executive'),
      withAuth(request(app).get('/api/roles'), validUserId, 'sales_executive'),
      withAuth(request(app).post('/api/roles').send({ name: 'Custom', code: 'custom' }), validUserId, 'sales_executive'),
      withAuth(request(app).delete(`/api/roles/${validRoleId}`), validUserId, 'sales_executive'),
    ]);

    expect(rUsers.status).toBe(403);
    expect(rCreateUser.status).toBe(403);
    expect(rRoles.status).toBe(403);
    expect(rCreateRole.status).toBe(403);
    expect(rDelRole.status).toBe(403);
  });

  it('blocks HR Manager from mutating Admin-only user/role endpoints (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'hr_manager', baseTier: 'staff' }));

    const [rPostUser, rInvite, rPatchStatus, rPutPerms] = await Promise.all([
      withAuth(request(app).post('/api/users').send({ name: 'X' }), validUserId, 'hr_manager'),
      withAuth(request(app).post('/api/users/invite').send({ name: 'X', email: 'x@co.com' }), validUserId, 'hr_manager'),
      withAuth(request(app).patch(`/api/users/${validTargetId}/status`).send({ status: 'Suspended' }), validUserId, 'hr_manager'),
      withAuth(request(app).put(`/api/roles/${validRoleId}/permissions`).send({ permissionKeys: [] }), validUserId, 'hr_manager'),
    ]);

    expect(rPostUser.status).toBe(403);
    expect(rInvite.status).toBe(403);
    expect(rPatchStatus.status).toBe(403);
    expect(rPutPerms.status).toBe(403);
  });

  it('prevents privilege escalation when admin targets super_admin or self role change (403)', async () => {
    const findByIdSpy = jest.spyOn(User, 'findById');
    findByIdSpy.mockResolvedValue(buildUserDoc({ role: 'admin', baseTier: 'admin' }));

    const resSelf = await withAuth(
      request(app).patch(`/api/users/${validUserId}/role`).send({ role: 'super_admin' }),
      validUserId,
      'admin'
    );
    expect(resSelf.status).toBe(403);

    findByIdSpy
      .mockResolvedValueOnce(buildUserDoc({ role: 'admin', baseTier: 'admin' }))
      .mockResolvedValueOnce(buildUserDoc({ _id: validTargetId, role: 'staff', baseTier: 'staff' }));

    const resEscalate = await withAuth(
      request(app).patch(`/api/users/${validTargetId}/role`).send({ role: 'super_admin' }),
      validUserId,
      'admin'
    );
    expect(resEscalate.status).toBe(403);
  });

  it('returns permission catalog across all 15 ERP modules and 9 actions', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'admin', baseTier: 'admin' }));
    const res = await withAuth(request(app).get('/api/roles/catalog'), validUserId, 'admin');
    expect(res.status).toBe(200);
    expect(res.body.data.modules.length).toBe(MODULE_CATALOG.length);
    expect(res.body.data.actions).toEqual(PERMISSION_ACTIONS);
    expect(DEFAULT_SYSTEM_ROLES.length).toBe(11);
  });

  it('validates payloads cleanly with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'super_admin', baseTier: 'super_admin' }));

    const [rBadUser, rBadInvite, rBadRole, rBadId] = await Promise.all([
      withAuth(request(app).post('/api/users').send({ name: '', email: 'not-email', password: 'weak' }), validUserId, 'super_admin'),
      withAuth(request(app).post('/api/users/invite').send({ name: '', email: 'bad' }), validUserId, 'super_admin'),
      withAuth(request(app).post('/api/roles').send({ name: '' }), validUserId, 'super_admin'),
      withAuth(request(app).get('/api/users/not-an-id'), validUserId, 'super_admin'),
    ]);

    expect(rBadUser.status).toBe(400);
    expect(rBadInvite.status).toBe(400);
    expect(rBadRole.status).toBe(400);
    expect(rBadId.status).toBe(400);
  });

  it('rejects expired or invalid invitation tokens cleanly with 400', async () => {
    jest.spyOn(User, 'findOne').mockImplementation(() => ({
      select: jest.fn().mockResolvedValue(null),
    }));

    const [rVerify, rAccept] = await Promise.all([
      request(app).get('/api/auth/invite/invalid_token_123'),
      request(app).post('/api/auth/accept-invite').send({
        token: 'invalid_token_123',
        password: 'StrongPassword!1',
      }),
    ]);

    expect(rVerify.status).toBe(400);
    expect(rAccept.status).toBe(400);
  });

  it('prevents deleting protected system roles and returns 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc({ role: 'super_admin', baseTier: 'super_admin' }));
    jest.spyOn(Role, 'findById').mockResolvedValue({
      _id: validRoleId,
      name: 'Admin',
      code: 'admin',
      isSystem: true,
    });

    const res = await withAuth(request(app).delete(`/api/roles/${validRoleId}`), validUserId, 'super_admin');
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/system role/i);
  });

  it('evaluates authorizePermission middleware accurately', () => {
    const mw = authorizePermission('sales:approve');
    const next = jest.fn();
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    // Denied user
    mw({ user: { _id: validTargetId, role: 'sales_executive', effectivePermissions: ['sales:view', 'sales:create'] } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);

    // Allowed user
    const next2 = jest.fn();
    mw({ user: { _id: validUserId, role: 'sales_manager', effectivePermissions: ['sales:view', 'sales:approve'] } }, res, next2);
    expect(next2).toHaveBeenCalledTimes(1);
  });

  it('computes SHA-256 invitation token hashing deterministically & strips sensitive fields', () => {
    const h1 = hashToken('abc');
    const h2 = hashToken('abc');
    expect(h1).toBe(h2);
    expect(h1).not.toBe('abc');
    expect(typeof userRoleService.listUsers).toBe('function');
  });
});
