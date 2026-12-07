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
const ChartAccount = require('../models/ChartAccount');
const JournalEntry = require('../models/JournalEntry');
const LedgerEntry = require('../models/LedgerEntry');
const { buildAndValidateJournalLines, postToLedger } = require('../services/accountingService');
const { generateAccessToken } = require('../utils/jwt');

const validAcc1 = '65f000000000000000000201';
const validAcc2 = '65f000000000000000000202';
const validBank1 = '65f000000000000000000203';
const validVoucherId = '65f000000000000000000204';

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

describe('/api/accounting', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2] = await Promise.all([
      request(app).get('/api/accounting/journals'),
      request(app).get('/api/accounting/ledger?accountId=' + validAcc1),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
  });

  it('prevents staff role from posting, reversing, syncing, or deleting accounting vouchers (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rPost, rReverse, rCancel, rSync, rDel] = await Promise.all([
      withAuth(request(app).post(`/api/accounting/vouchers/${validVoucherId}/post`), 'staff'),
      withAuth(request(app).post(`/api/accounting/vouchers/${validVoucherId}/reverse`).send({ reason: 'Test' }), 'staff'),
      withAuth(request(app).post(`/api/accounting/vouchers/${validVoucherId}/cancel`).send({ reason: 'Test' }), 'staff'),
      withAuth(request(app).post('/api/accounting/sync-module-payments'), 'staff'),
      withAuth(request(app).delete(`/api/accounting/journals/${validVoucherId}`), 'staff'),
    ]);

    expect(rPost.status).toBe(403);
    expect(rReverse.status).toBe(403);
    expect(rCancel.status).toBe(403);
    expect(rSync.status).toBe(403);
    expect(rDel.status).toBe(403);
  });

  it('validates invalid journal, payment, and contra requests with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const rJournal = await withAuth(
      request(app).post('/api/accounting/journals').send({ lines: [{ account: validAcc1, debit: 100 }] }),
      'admin'
    );
    expect(rJournal.status).toBe(400);

    const rPayment = await withAuth(
      request(app).post('/api/accounting/payments').send({ amount: 0, bankAccount: 'bad-id' }),
      'admin'
    );
    expect(rPayment.status).toBe(400);

    const rContraSame = await withAuth(
      request(app).post('/api/accounting/contras').send({
        bankAccount: validBank1,
        toBankAccount: validBank1,
        amount: 5000,
      }),
      'admin'
    );
    expect(rContraSame.status).toBe(400);
    expect(rContraSame.body.message).toMatch(/must be different/i);
  });

  it('enforces balanced double-entry Debit == Credit in buildAndValidateJournalLines', async () => {
    jest.spyOn(ChartAccount, 'find').mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { _id: validAcc1, code: '1001', name: 'Cash in Hand', accountType: 'Asset' },
        { _id: validAcc2, code: '5001', name: 'Office Rent', accountType: 'Expense' },
      ]),
    });

    const balanced = await buildAndValidateJournalLines([
      { account: validAcc2, debit: 12500, credit: 0 },
      { account: validAcc1, debit: 0, credit: 12500 },
    ]);
    expect(balanced.totalDebit).toBe(12500);
    expect(balanced.totalCredit).toBe(12500);

    await expect(
      buildAndValidateJournalLines([
        { account: validAcc2, debit: 12500, credit: 0 },
        { account: validAcc1, debit: 0, credit: 10000 },
      ])
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      buildAndValidateJournalLines([
        { account: validAcc2, debit: 500, credit: 500 },
        { account: validAcc1, debit: 0, credit: 500 },
      ])
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('prevents deleting Posted vouchers and double reversing/double posting (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(JournalEntry, 'findById').mockResolvedValue({
      _id: validVoucherId,
      entryNumber: 'JRN-2627-001',
      status: 'Posted',
      voucherType: 'journal',
    });

    const rDelPosted = await withAuth(
      request(app).delete(`/api/accounting/journals/${validVoucherId}`),
      'admin'
    );
    expect(rDelPosted.status).toBe(409);
    expect(rDelPosted.body.message).toMatch(/reverse entry/i);

    jest.spyOn(JournalEntry, 'findById').mockResolvedValue({
      _id: validVoucherId,
      entryNumber: 'JRN-2627-001',
      status: 'Reversed',
      reversedByEntryId: '65f000000000000000000299',
      reversedByEntryNumber: 'REV-2627-001',
    });

    const rDupRev = await withAuth(
      request(app).post(`/api/accounting/vouchers/${validVoucherId}/reverse`).send({ reason: 'Retry' }),
      'admin'
    );
    expect(rDupRev.status).toBe(409);

    jest.spyOn(LedgerEntry, 'countDocuments').mockResolvedValue(2);
    await expect(
      postToLedger({ _id: validVoucherId, entryNumber: 'JRN-2627-001', lines: [] }, 'admin_1')
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
