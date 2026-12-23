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
const { resolveReportDateRange } = require('../services/reportsDateHelper');
const { formatExportPayload } = require('../services/reportsExportService');
const { generateAccessToken } = require('../utils/jwt');

function buildUser(role = 'super_admin') {
  return {
    _id: `${role}_1`,
    name: `${role} User`,
    email: `${role}@accubooks.com`,
    role,
    isActive: true,
    toSafeObject: () => ({
      _id: `${role}_1`,
      name: `${role} User`,
      email: `${role}@accubooks.com`,
      role,
      isActive: true,
    }),
  };
}

function withAuth(req, role = 'super_admin') {
  const token = generateAccessToken({ userId: `${role}_1`, role });
  return req.set('Cookie', `accessToken=${token}`);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('/api/reports', () => {
  it('blocks unauthenticated requests with 401', async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      request(app).get('/api/reports/overview'),
      request(app).get('/api/reports/financial/profit-loss'),
      request(app).get('/api/reports/sales'),
      request(app).get('/api/reports/export?reportType=profit-loss'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('prevents staff role from viewing sensitive financial statements or exports (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));
    const [rOv, rPl, rBs, rTb, rExp] = await Promise.all([
      withAuth(request(app).get('/api/reports/overview'), 'staff'),
      withAuth(request(app).get('/api/reports/financial/profit-loss'), 'staff'),
      withAuth(request(app).get('/api/reports/financial/balance-sheet'), 'staff'),
      withAuth(request(app).get('/api/reports/financial/trial-balance'), 'staff'),
      withAuth(request(app).get('/api/reports/export?reportType=profit-loss'), 'staff'),
    ]);

    expect(rOv.status).toBe(403);
    expect(rPl.status).toBe(403);
    expect(rBs.status).toBe(403);
    expect(rTb.status).toBe(403);
    expect(rExp.status).toBe(403);
  });

  it('validates invalid report filters and export types with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    const [rBadDate, rBadFy, rBadAcc, rBadExpType, rBadExpFmt] = await Promise.all([
      withAuth(request(app).get('/api/reports/sales?fromDate=not-a-date'), 'admin'),
      withAuth(request(app).get('/api/reports/purchase?financialYear=2026'), 'admin'),
      withAuth(request(app).get('/api/reports/financial/general-ledger?accountId=invalid-id'), 'admin'),
      withAuth(request(app).get('/api/reports/export?reportType=unknown-report'), 'admin'),
      withAuth(request(app).get('/api/reports/export?reportType=profit-loss&format=docx'), 'admin'),
    ]);

    expect(rBadDate.status).toBe(400);
    expect(rBadFy.status).toBe(400);
    expect(rBadAcc.status).toBe(400);
    expect(rBadExpType.status).toBe(400);
    expect(rBadExpFmt.status).toBe(400);
  });

  it('resolves date presets cleanly and generates valid CSV & Excel SpreadsheetML exports', () => {
    const today = resolveReportDateRange({ preset: 'today' });
    expect(today.fromDate.toISOString().slice(0, 10)).toBe(today.toDate.toISOString().slice(0, 10));

    const prevFy = resolveReportDateRange({ preset: 'prev_year' });
    expect(prevFy.fromDate < prevFy.toDate).toBe(true);

    const custom = resolveReportDateRange({ fromDate: '2026-04-01', toDate: '2026-12-31' });
    expect(custom.preset).toBe('custom');
    expect(custom.fromDate.toISOString().slice(0, 10)).toBe('2026-04-01');

    const csv = formatExportPayload({
      title: 'Test',
      headers: ['Account', 'Amount'],
      rows: [['Sales "A"', 12500]],
      format: 'csv',
    });
    expect(csv.contentType).toContain('text/csv');
    expect(csv.body).toContain('"Sales ""A"""');

    const xls = formatExportPayload({
      title: 'Trial Balance',
      headers: ['Account', 'Debit'],
      rows: [['Cash', 5000]],
      format: 'excel',
    });
    expect(xls.contentType).toContain('application/vnd.ms-excel');
    expect(xls.body).toContain('<Workbook');
    expect(xls.body).toContain('<Data ss:Type="Number">5000</Data>');
  });
});
