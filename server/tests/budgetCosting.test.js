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
const Budget = require('../models/Budget');
const CostCentre = require('../models/CostCentre');
const { computeMetrics, resolveBudgetPeriod } = require('../services/budgetCostingService');
const { generateAccessToken } = require('../utils/jwt');

const validBudgetId = '65f000000000000000000701';
const validCcId = '65f000000000000000000702';
const validAccId = '65f000000000000000000703';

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

describe('/api/budgeting', () => {
  it('blocks unauthenticated requests with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/budgeting/budgets'),
      request(app).get('/api/budgeting/cost-centres'),
      request(app).get('/api/budgeting/cost-analysis'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('enforces RBAC: blocks staff from writes and accountant from admin-only approvals/revisions (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));
    const [rStaffBud, rStaffCc] = await Promise.all([
      withAuth(request(app).post('/api/budgeting/budgets').send({ name: 'X' }), 'staff'),
      withAuth(request(app).post('/api/budgeting/cost-centres').send({ name: 'CC X' }), 'staff'),
    ]);
    expect(rStaffBud.status).toBe(403);
    expect(rStaffCc.status).toBe(403);

    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('accountant'));
    const [rAccApprove, rAccReject, rAccRevise, rAccDelCc] = await Promise.all([
      withAuth(request(app).post(`/api/budgeting/budgets/${validBudgetId}/approve`).send({}), 'accountant'),
      withAuth(request(app).post(`/api/budgeting/budgets/${validBudgetId}/reject`).send({ rejectionReason: 'Over' }), 'accountant'),
      withAuth(request(app).post(`/api/budgeting/budgets/${validBudgetId}/revise`).send({ revisionSummary: 'Up' }), 'accountant'),
      withAuth(request(app).delete(`/api/budgeting/cost-centres/${validCcId}`), 'accountant'),
    ]);
    expect(rAccApprove.status).toBe(403);
    expect(rAccReject.status).toBe(403);
    expect(rAccRevise.status).toBe(403);
    expect(rAccDelCc.status).toBe(403);
  });

  it('validates payloads and invalid identifiers with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const [rBadBud, rBadReject, rBadRevise, rBadId] = await Promise.all([
      withAuth(request(app).post('/api/budgeting/budgets').send({ name: '', lines: [] }), 'admin'),
      withAuth(request(app).post(`/api/budgeting/budgets/${validBudgetId}/reject`).send({ rejectionReason: '' }), 'admin'),
      withAuth(request(app).post(`/api/budgeting/budgets/${validBudgetId}/revise`).send({ revisionSummary: '' }), 'admin'),
      withAuth(request(app).get('/api/budgeting/budgets/bad-id'), 'admin'),
    ]);

    expect(rBadBud.status).toBe(400);
    expect(rBadReject.status).toBe(400);
    expect(rBadRevise.status).toBe(400);
    expect(rBadId.status).toBe(400);
  });

  it('prevents direct edits to Approved/Active budgets and deletion of non-Draft budgets (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(Budget, 'findById').mockResolvedValue({
      _id: validBudgetId,
      budgetCode: 'BUD-2627-001',
      status: 'Active',
    });

    const [rEditActive, rDelActive] = await Promise.all([
      withAuth(request(app).put(`/api/budgeting/budgets/${validBudgetId}`).send({ name: 'Tamper' }), 'admin'),
      withAuth(request(app).delete(`/api/budgeting/budgets/${validBudgetId}`), 'admin'),
    ]);
    expect(rEditActive.status).toBe(409);
    expect(rDelActive.status).toBe(409);

    jest.spyOn(CostCentre, 'findById').mockResolvedValue({ _id: validCcId, code: 'CC-001', name: 'Plant' });
    const rSelfParent = await withAuth(
      request(app).put(`/api/budgeting/cost-centres/${validCcId}`).send({ parentCostCentre: validCcId }),
      'admin'
    );
    expect(rSelfParent.status).toBe(400);
  });

  it('computes budget utilization, variance, zero-budget safety, and FY period bounds accurately', () => {
    // Normal under-budget expense
    const under = computeMetrics(100000, 45000, 'expense');
    expect(under.remainingBudget).toBe(55000);
    expect(under.utilizationPct).toBe(45);
    expect(under.variance).toBe(-55000);
    expect(under.variancePct).toBe(-55);
    expect(under.budgetState).toBe('Under Budget');

    // Over-budget expense
    const over = computeMetrics(50000, 62500, 'expense');
    expect(over.remainingBudget).toBe(-12500);
    expect(over.utilizationPct).toBe(125);
    expect(over.variance).toBe(12500);
    expect(over.variancePct).toBe(25);
    expect(over.budgetState).toBe('Over Budget');

    // Zero budget safety (no NaN / Infinity)
    const zero = computeMetrics(0, 1200, 'expense');
    expect(zero.utilizationPct).toBe(0);
    expect(zero.variancePct).toBe(0);
    expect(zero.budgetState).toBe('Unbudgeted Spend');

    // Quarterly FY bounds (Q3 FY 2026-27 = Oct 1 2026 to Dec 31 2026)
    const q3 = resolveBudgetPeriod({ periodType: 'quarterly', financialYear: '2026-27', quarter: 'Q3' });
    expect(q3.periodKey).toBe('Q3-2026-27');
    expect(q3.periodStart.toISOString().slice(0, 10)).toBe('2026-10-01');
    expect(q3.periodEnd.toISOString().slice(0, 10)).toBe('2026-12-31');
  });
});
