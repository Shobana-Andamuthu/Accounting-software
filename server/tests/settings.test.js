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
const FinancialYear = require('../models/FinancialYear');
const { MODULE_CATALOG } = require('../config/permissionsCatalog');
const { generateAccessToken } = require('../utils/jwt');

const validUserId = '65f000000000000000000901';
const validFyId = '65f000000000000000000902';

function buildUserDoc(role = 'super_admin') {
  return {
    _id: validUserId,
    name: `${role} User`,
    email: `${role}@accubooks.com`,
    role,
    baseTier: role === 'sales_executive' ? 'staff' : role,
    status: 'Active',
    isActive: true,
    tokenVersion: 0,
    toSafeObject: () => ({
      _id: validUserId,
      name: `${role} User`,
      email: `${role}@accubooks.com`,
      role,
      baseTier: role,
      status: 'Active',
      isActive: true,
    }),
  };
}

function withAuth(req, role = 'super_admin') {
  const token = generateAccessToken({ userId: validUserId, role, tv: 0 });
  return req.set('Cookie', `accessToken=${token}`);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('/api/settings Security, Validation & Business Rules Tests', () => {
  it('blocks unauthenticated requests across settings endpoints with 401', async () => {
    const [r1, r2, r3, r4, r5] = await Promise.all([
      request(app).get('/api/settings/context'),
      request(app).get('/api/settings/company'),
      request(app).get('/api/settings/financial-years'),
      request(app).get('/api/settings/preferences'),
      request(app).get('/api/settings/audit-logs'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
    expect(r5.status).toBe(401);
  });

  it('enforces RBAC: blocks staff & accountant from Admin-only settings writes (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc('staff'));
    const [rComp, rLogo, rFy, rClose, rFinPref, rDocPref, rAudit] = await Promise.all([
      withAuth(request(app).put('/api/settings/company').send({ name: 'Hacker Co' }), 'staff'),
      withAuth(request(app).post('/api/settings/company/logo').send({ dataUrl: 'data:image/png;base64,AA==' }), 'staff'),
      withAuth(request(app).post('/api/settings/financial-years').send({ name: 'FY', code: 'FY29', startDate: '2029-01-01', endDate: '2029-12-31' }), 'staff'),
      withAuth(request(app).post(`/api/settings/financial-years/${validFyId}/close`).send({}), 'staff'),
      withAuth(request(app).put('/api/settings/preferences/financial').send({ defaultCurrency: 'USD' }), 'staff'),
      withAuth(request(app).put('/api/settings/preferences/documents').send({ defaultInvoiceTemplate: 'classic' }), 'staff'),
      withAuth(request(app).get('/api/settings/audit-logs'), 'staff'),
    ]);

    expect(rComp.status).toBe(403);
    expect(rLogo.status).toBe(403);
    expect(rFy.status).toBe(403);
    expect(rClose.status).toBe(403);
    expect(rFinPref.status).toBe(403);
    expect(rDocPref.status).toBe(403);
    expect(rAudit.status).toBe(403);

    // Accountant also blocked from Admin-only close & company edit
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc('accountant'));
    const [rAccComp, rAccClose] = await Promise.all([
      withAuth(request(app).put('/api/settings/company').send({ name: 'Co' }), 'accountant'),
      withAuth(request(app).post(`/api/settings/financial-years/${validFyId}/close`).send({}), 'accountant'),
    ]);
    expect(rAccComp.status).toBe(403);
    expect(rAccClose.status).toBe(403);
  });

  it('validates GSTIN, PAN, TAN, FY dates, logo upload and reopen reason with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc('admin'));

    const [rBadGstin, rBadPan, rBadTan, rBadLogo, rBadFy, rBadReopen, rBadId] = await Promise.all([
      withAuth(request(app).put('/api/settings/company').send({ gstin: 'INVALID123' }), 'admin'),
      withAuth(request(app).put('/api/settings/company').send({ pan: 'BADPAN' }), 'admin'),
      withAuth(request(app).put('/api/settings/company').send({ tan: '12345' }), 'admin'),
      withAuth(request(app).post('/api/settings/company/logo').send({ dataUrl: '' }), 'admin'),
      withAuth(request(app).post('/api/settings/financial-years').send({ name: 'FY', code: 'FY29', startDate: '2029-12-31', endDate: '2029-01-01' }), 'admin'),
      withAuth(request(app).post(`/api/settings/financial-years/${validFyId}/reopen`).send({ reason: 'ok' }), 'admin'),
      withAuth(request(app).put('/api/settings/financial-years/bad-id').send({ name: 'Test' }), 'admin'),
    ]);

    expect(rBadGstin.status).toBe(400);
    expect(rBadPan.status).toBe(400);
    expect(rBadTan.status).toBe(400);
    expect(rBadLogo.status).toBe(400);
    expect(rBadFy.status).toBe(400);
    expect(rBadReopen.status).toBe(400);
    expect(rBadId.status).toBe(400);
  });

  it('prevents editing or re-setting-current a Closed financial year (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc('super_admin'));
    jest.spyOn(FinancialYear, 'findById').mockResolvedValue({
      _id: validFyId,
      code: 'FY-2025-26',
      status: 'Closed',
    });

    const [rEdit, rSetCurr] = await Promise.all([
      withAuth(request(app).put(`/api/settings/financial-years/${validFyId}`).send({ name: 'Modified' }), 'super_admin'),
      withAuth(request(app).post(`/api/settings/financial-years/${validFyId}/set-current`), 'super_admin'),
    ]);

    expect(rEdit.status).toBe(409);
    expect(rSetCurr.status).toBe(409);
  });

  it('blocks reopening an already Active (non-Closed) financial year with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUserDoc('admin'));
    jest.spyOn(FinancialYear, 'findById').mockResolvedValue({
      _id: validFyId,
      code: 'FY-2026-27',
      status: 'Active',
    });

    const res = await withAuth(
      request(app).post(`/api/settings/financial-years/${validFyId}/reopen`).send({ reason: 'Testing guard' }),
      'admin'
    );
    expect(res.status).toBe(409);
  });

  it('includes Settings module inside centralized ERP MODULE_CATALOG', () => {
    const settingsMod = MODULE_CATALOG.find((m) => m.key === 'settings');
    expect(settingsMod).toBeTruthy();
    expect(settingsMod.submodules).toEqual(['company', 'financial_year', 'preferences']);
  });
});
