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
const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const CustomerPayment = require('../models/CustomerPayment');
const BankingTransaction = require('../models/BankingTransaction');
const { computeOverdueInfo } = require('../services/receivablesService');
const { generateAccessToken } = require('../utils/jwt');

const validCustId = '65f000000000000000000501';
const validInvId = '65f000000000000000000502';
const validPaymentId = '65f000000000000000000503';
const validFollowUpId = '65f000000000000000000504';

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

describe('/api/receivables', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/receivables/outstanding'),
      request(app).get('/api/receivables/ageing'),
      request(app).get('/api/receivables/collections'),
    ]);

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('prevents staff role from reversing collections or deleting follow-ups (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rReverse, rDeleteFollowUp] = await Promise.all([
      withAuth(request(app).post(`/api/receivables/collections/${validPaymentId}/reverse`).send({ reason: 'Test' }), 'staff'),
      withAuth(request(app).delete(`/api/receivables/followups/${validFollowUpId}`), 'staff'),
    ]);

    expect(rReverse.status).toBe(403);
    expect(rDeleteFollowUp.status).toBe(403);
  });

  it('validates collection & follow-up payloads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const [rMissingCust, rZeroAmt, rMissingFollowUpCust] = await Promise.all([
      withAuth(request(app).post('/api/receivables/collections').send({ amount: 500 }), 'admin'),
      withAuth(request(app).post('/api/receivables/collections').send({ customer: validCustId, amount: 0 }), 'admin'),
      withAuth(request(app).post('/api/receivables/followups').send({ channel: 'Phone Call', notes: 'Call' }), 'admin'),
    ]);

    expect(rMissingCust.status).toBe(400);
    expect(rZeroAmt.status).toBe(400);
    expect(rMissingFollowUpCust.status).toBe(400);
  });

  it('categorizes invoice overdue ageing buckets accurately across all 5 tiers', () => {
    const asOf = new Date('2026-12-23T00:00:00.000Z');

    const currentNotDue = computeOverdueInfo('2026-12-30T00:00:00.000Z', '2026-12-01T00:00:00.000Z', asOf);
    expect(currentNotDue).toEqual({
      overdueDays: 0,
      bucket: 'current',
      bucketLabel: 'Current / Not Due',
      isOverdue: false,
    });

    const b1 = computeOverdueInfo('2026-12-08T00:00:00.000Z', '2026-11-20T00:00:00.000Z', asOf);
    expect(b1.overdueDays).toBe(15);
    expect(b1.bucket).toBe('1_30');
    expect(b1.isOverdue).toBe(true);

    const b2 = computeOverdueInfo('2026-11-08T00:00:00.000Z', '2026-10-20T00:00:00.000Z', asOf);
    expect(b2.overdueDays).toBe(45);
    expect(b2.bucket).toBe('31_60');

    const b3 = computeOverdueInfo('2026-10-09T00:00:00.000Z', '2026-09-20T00:00:00.000Z', asOf);
    expect(b3.overdueDays).toBe(75);
    expect(b3.bucket).toBe('61_90');

    const b4 = computeOverdueInfo('2026-09-04T00:00:00.000Z', '2026-08-20T00:00:00.000Z', asOf);
    expect(b4.overdueDays).toBe(110);
    expect(b4.bucket).toBe('90_plus');
  });

  it('blocks duplicate payment references, already-paid invoices, and reconciled reversals with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(Customer, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validCustId, name: 'Test Customer' }),
    });

    // 1. Duplicate CustomerPayment reference on same day -> 409
    jest.spyOn(CustomerPayment, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validPaymentId, receiptNumber: 'RCPT-2627-099', reference: 'UTR-DUP' }),
    });
    const rDupRef = await withAuth(
      request(app).post('/api/receivables/collections').send({
        customer: validCustId,
        amount: 1200,
        paymentDate: '2026-12-23',
        reference: 'UTR-DUP',
      }),
      'admin'
    );
    expect(rDupRef.status).toBe(409);

    // 2. Invoice already paid -> 409
    jest.spyOn(CustomerPayment, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });
    jest.spyOn(Sale, 'findOne').mockResolvedValue({
      _id: validInvId,
      invoiceNumber: 'INV-2627-099',
      customer: validCustId,
      grandTotal: 5000,
      paidAmount: 5000,
      balanceAmount: 0,
      paymentStatus: 'paid',
    });
    const rAlreadyPaid = await withAuth(
      request(app).post('/api/receivables/collections').send({
        customer: validCustId,
        amount: 500,
        allocatedInvoices: [{ invoice: validInvId, amountAllocated: 500 }],
      }),
      'admin'
    );
    expect(rAlreadyPaid.status).toBe(409);

    // 3. Reversal on already-reconciled BankingTransaction -> 409
    jest.spyOn(CustomerPayment, 'findById').mockResolvedValue({
      _id: validPaymentId,
      receiptNumber: 'RCPT-2627-015',
    });
    jest.spyOn(BankingTransaction, 'findOne').mockResolvedValue({
      _id: '65f000000000000000000599',
      reconciliationStatus: 'reconciled',
    });
    const rReconciledRev = await withAuth(
      request(app).post(`/api/receivables/collections/${validPaymentId}/reverse`).send({ reason: 'Reverse check' }),
      'admin'
    );
    expect(rReconciledRev.status).toBe(409);
  });
});
