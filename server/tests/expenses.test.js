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
const Expense = require('../models/Expense');
const { generateAccessToken } = require('../utils/jwt');

const validExpId = '65f000000000000000000801';
const validPmtId = '65f000000000000000000802';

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

describe('/api/expenses', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/expenses'),
      request(app).get('/api/expenses/kpis'),
      request(app).get('/api/expenses/categories'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('prevents staff role from approving, rejecting, paying, reversing, or adding categories (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rApprove, rReject, rPay, rRev, rCat] = await Promise.all([
      withAuth(request(app).post(`/api/expenses/${validExpId}/approve`).send({}), 'staff'),
      withAuth(request(app).post(`/api/expenses/${validExpId}/reject`).send({ rejectionReason: 'No' }), 'staff'),
      withAuth(request(app).post(`/api/expenses/${validExpId}/pay`).send({ amount: 500 }), 'staff'),
      withAuth(request(app).post(`/api/expenses/${validExpId}/payments/${validPmtId}/reverse`).send({}), 'staff'),
      withAuth(request(app).post('/api/expenses/categories').send({ code: 'NEW', name: 'New Cat' }), 'staff'),
    ]);

    expect(rApprove.status).toBe(403);
    expect(rReject.status).toBe(403);
    expect(rPay.status).toBe(403);
    expect(rRev.status).toBe(403);
    expect(rCat.status).toBe(403);
  });

  it('validates payloads, rejection reason, and spoofed receipt uploads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(Expense, 'findById').mockResolvedValue({
      _id: validExpId,
      employee: 'admin_1',
      attachments: [],
    });

    const [rEmptyTitle, rNoRejectReason, rBadMime, rSpoofedSig] = await Promise.all([
      withAuth(request(app).post('/api/expenses').send({ category: 'Travel', amount: 100 }), 'admin'),
      withAuth(request(app).post(`/api/expenses/${validExpId}/reject`).send({ rejectionReason: '' }), 'admin'),
      withAuth(
        request(app).post(`/api/expenses/${validExpId}/attachments`).send({
          originalName: 'evil.exe',
          mimeType: 'application/x-msdownload',
          base64Data: Buffer.from('MZ90').toString('base64'),
        }),
        'admin'
      ),
      withAuth(
        request(app).post(`/api/expenses/${validExpId}/attachments`).send({
          originalName: 'fake.png',
          mimeType: 'image/png',
          base64Data: Buffer.from('NOT_A_REAL_PNG_HEADER').toString('base64'),
        }),
        'admin'
      ),
    ]);

    expect(rEmptyTitle.status).toBe(400);
    expect(rNoRejectReason.status).toBe(400);
    expect(rBadMime.status).toBe(400);
    expect(rSpoofedSig.status).toBe(400);
  });

  it('blocks duplicate claims and blocks payment on Pending Approval / Rejected requests (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    // Duplicate expense on same day -> 409
    jest.spyOn(Expense, 'findOne').mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: validExpId, expenseNumber: 'EXP-2627-099', title: 'Internet', amount: 2500 }),
      }),
    });
    const rDup = await withAuth(
      request(app).post('/api/expenses').send({ title: 'Internet', category: 'Internet', amount: 2500 }),
      'admin'
    );
    expect(rDup.status).toBe(409);

    // Rejected request cannot proceed to payment -> 409
    jest.spyOn(Expense, 'findById').mockResolvedValue({
      _id: validExpId,
      expenseNumber: 'RMB-2627-001',
      status: 'Rejected',
      amount: 1200,
      paidAmount: 0,
      balanceAmount: 1200,
    });
    const rPayRejected = await withAuth(
      request(app).post(`/api/expenses/${validExpId}/pay`).send({ amount: 1200 }),
      'admin'
    );
    expect(rPayRejected.status).toBe(409);

    // Pending Approval request cannot proceed to payment -> 409
    jest.spyOn(Expense, 'findById').mockResolvedValue({
      _id: validExpId,
      expenseNumber: 'RMB-2627-002',
      status: 'Pending Approval',
      amount: 1200,
      paidAmount: 0,
      balanceAmount: 1200,
    });
    const rPayPending = await withAuth(
      request(app).post(`/api/expenses/${validExpId}/pay`).send({ amount: 1200 }),
      'admin'
    );
    expect(rPayPending.status).toBe(409);

    // Duplicate payment reference on same Approved expense -> 409
    jest.spyOn(Expense, 'findById').mockResolvedValue({
      _id: validExpId,
      expenseNumber: 'EXP-2627-003',
      status: 'Approved',
      amount: 2000,
      paidAmount: 500,
      balanceAmount: 1500,
      payments: [{ paymentNumber: 'PMT-2627-001', reference: 'UTR-EXP-1', isReversed: false }],
    });
    const rDupPay = await withAuth(
      request(app).post(`/api/expenses/${validExpId}/pay`).send({ amount: 500, reference: 'UTR-EXP-1' }),
      'admin'
    );
    expect(rDupPay.status).toBe(409);
  });
});
