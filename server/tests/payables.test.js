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
const Supplier = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const BankingTransaction = require('../models/BankingTransaction');
const { computeBillDueInfo, normalizeBillPaymentLabel } = require('../services/payablesService');
const { generateAccessToken } = require('../utils/jwt');

const validSupId = '65f000000000000000000601';
const validBillId = '65f000000000000000000602';
const validPaymentId = '65f000000000000000000603';
const validFollowUpId = '65f000000000000000000604';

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

describe('/api/payables', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/payables/outstanding'),
      request(app).get('/api/payables/due-payments'),
      request(app).get('/api/payables/payments'),
    ]);

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('prevents staff role from reversing payments or deleting follow-ups (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rReverse, rDeleteFollowUp] = await Promise.all([
      withAuth(request(app).post(`/api/payables/payments/${validPaymentId}/reverse`).send({ reason: 'Test' }), 'staff'),
      withAuth(request(app).delete(`/api/payables/followups/${validFollowUpId}`), 'staff'),
    ]);

    expect(rReverse.status).toBe(403);
    expect(rDeleteFollowUp.status).toBe(403);
  });

  it('validates supplier payment & follow-up payloads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const [rMissingSup, rZeroAmt, rMissingFuSup] = await Promise.all([
      withAuth(request(app).post('/api/payables/payments').send({ amount: 500 }), 'admin'),
      withAuth(request(app).post('/api/payables/payments').send({ supplier: validSupId, amount: 0 }), 'admin'),
      withAuth(request(app).post('/api/payables/followups').send({ channel: 'Email', notes: 'Due check' }), 'admin'),
    ]);

    expect(rMissingSup.status).toBe(400);
    expect(rZeroAmt.status).toBe(400);
    expect(rMissingFuSup.status).toBe(400);
  });

  it('computes upcoming, due_today, and overdue due buckets & normalized statuses accurately', () => {
    const asOf = new Date('2026-12-23T00:00:00.000Z');

    const upcoming = computeBillDueInfo('2027-01-05T00:00:00.000Z', '2026-12-10T00:00:00.000Z', asOf);
    expect(upcoming.dueBucket).toBe('upcoming');
    expect(upcoming.isUpcoming).toBe(true);
    expect(upcoming.daysUntilDue).toBe(13);

    const dueToday = computeBillDueInfo('2026-12-23T00:00:00.000Z', '2026-12-01T00:00:00.000Z', asOf);
    expect(dueToday.dueBucket).toBe('due_today');
    expect(dueToday.isDueToday).toBe(true);

    const overdue = computeBillDueInfo('2026-11-18T00:00:00.000Z', '2026-10-20T00:00:00.000Z', asOf);
    expect(overdue.dueBucket).toBe('overdue');
    expect(overdue.isOverdue).toBe(true);
    expect(overdue.overdueDays).toBe(35);
    expect(overdue.ageBucket).toBe('31_60');

    expect(normalizeBillPaymentLabel({ grandTotal: 1000, paidAmount: 0, balanceAmount: 1000 })).toBe('Pending');
    expect(normalizeBillPaymentLabel({ grandTotal: 1000, paidAmount: 400, balanceAmount: 600 })).toBe('Partially Paid');
    expect(normalizeBillPaymentLabel({ grandTotal: 1000, paidAmount: 1000, balanceAmount: 0, paymentStatus: 'paid' })).toBe('Fully Paid');
    expect(normalizeBillPaymentLabel({ status: 'cancelled', grandTotal: 1000, balanceAmount: 1000 })).toBe('Cancelled');
  });

  it('blocks duplicate reference, paid/cancelled bills, and bank-reconciled reversals with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(Supplier, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validSupId, name: 'Test Supplier' }),
    });

    // 1. Duplicate SupplierPayment reference on same day -> 409
    jest.spyOn(SupplierPayment, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validPaymentId, paymentNumber: 'PMT-2627-099', reference: 'UTR-SUP-DUP' }),
    });
    const rDupRef = await withAuth(
      request(app).post('/api/payables/payments').send({
        supplier: validSupId,
        amount: 1000,
        paymentDate: '2026-12-23',
        reference: 'UTR-SUP-DUP',
      }),
      'admin'
    );
    expect(rDupRef.status).toBe(409);

    // 2. Already fully paid bill -> 409
    jest.spyOn(SupplierPayment, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });
    jest.spyOn(Purchase, 'findOne').mockResolvedValue({
      _id: validBillId,
      billNumber: 'BILL-2627-099',
      supplier: validSupId,
      status: 'received',
      grandTotal: 4000,
      paidAmount: 4000,
      balanceAmount: 0,
      paymentStatus: 'paid',
    });
    const rAlreadyPaid = await withAuth(
      request(app).post('/api/payables/payments').send({
        supplier: validSupId,
        amount: 400,
        allocatedBills: [{ purchase: validBillId, amountAllocated: 400 }],
      }),
      'admin'
    );
    expect(rAlreadyPaid.status).toBe(409);

    // 3. Cancelled bill -> 409
    jest.spyOn(Purchase, 'findOne').mockResolvedValue({
      _id: validBillId,
      billNumber: 'BILL-2627-100',
      supplier: validSupId,
      status: 'cancelled',
      grandTotal: 4000,
      paidAmount: 0,
      balanceAmount: 4000,
    });
    const rCancelled = await withAuth(
      request(app).post('/api/payables/payments').send({
        supplier: validSupId,
        amount: 400,
        allocatedBills: [{ purchase: validBillId, amountAllocated: 400 }],
      }),
      'admin'
    );
    expect(rCancelled.status).toBe(409);

    // 4. Reversal on already-reconciled BankingTransaction -> 409
    jest.spyOn(SupplierPayment, 'findById').mockResolvedValue({
      _id: validPaymentId,
      paymentNumber: 'PMT-2627-015',
    });
    jest.spyOn(BankingTransaction, 'findOne').mockResolvedValue({
      _id: '65f000000000000000000699',
      reconciliationStatus: 'reconciled',
    });
    const rRevRec = await withAuth(
      request(app).post(`/api/payables/payments/${validPaymentId}/reverse`).send({ reason: 'Reverse check' }),
      'admin'
    );
    expect(rRevRec.status).toBe(409);
  });
});
