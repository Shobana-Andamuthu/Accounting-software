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
const BankMaster = require('../models/BankMaster');
const BankingTransaction = require('../models/BankingTransaction');
const BankReconciliation = require('../models/BankReconciliation');
const JournalEntry = require('../models/JournalEntry');
const CustomerPayment = require('../models/CustomerPayment');
const SupplierPayment = require('../models/SupplierPayment');
const { parseBankStatementCsv } = require('../services/bankingService');
const { generateAccessToken } = require('../utils/jwt');

const validBank1 = '65f000000000000000000401';
const validRecId = '65f000000000000000000402';
const validTxnId = '65f000000000000000000403';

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

describe('/api/banking', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/banking/accounts'),
      request(app).get('/api/banking/transactions'),
      request(app).get('/api/banking/reconciliations'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('prevents staff role from managing bank accounts, importing statements, or completing/reversing reconciliations (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rAcc, rDelAcc, rCsv, rComplete, rRev, rSync] = await Promise.all([
      withAuth(request(app).post('/api/banking/accounts').send({ accountName: 'Test Bank' }), 'staff'),
      withAuth(request(app).delete(`/api/banking/accounts/${validBank1}`), 'staff'),
      withAuth(request(app).post('/api/banking/reconciliations/import-csv').send({ bankAccount: validBank1, csvContent: 'x' }), 'staff'),
      withAuth(request(app).post(`/api/banking/reconciliations/${validRecId}/complete`), 'staff'),
      withAuth(request(app).post(`/api/banking/transactions/${validTxnId}/reverse`), 'staff'),
      withAuth(request(app).post('/api/banking/sync-transactions'), 'staff'),
    ]);

    expect(rAcc.status).toBe(403);
    expect(rDelAcc.status).toBe(403);
    expect(rCsv.status).toBe(403);
    expect(rComplete.status).toBe(403);
    expect(rRev.status).toBe(403);
    expect(rSync.status).toBe(403);
  });

  it('validates bank account IFSC, invalid transaction amount, and malformed CSV statements with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const rBadIfsc = await withAuth(
      request(app).post('/api/banking/accounts').send({ accountName: 'Axis Current', ifscCode: 'INVALID' }),
      'admin'
    );
    expect(rBadIfsc.status).toBe(400);

    const rBadTxn = await withAuth(
      request(app).post('/api/banking/transactions').send({ type: 'deposit', account: validBank1, amount: 0 }),
      'admin'
    );
    expect(rBadTxn.status).toBe(400);

    expect(() => parseBankStatementCsv('')).toThrow(/empty/i);
    expect(() => parseBankStatementCsv('Foo,Bar\n1,2')).toThrow(/Invalid CSV format/i);
  });

  it('parses standard bank CSV statements accurately with SHA-256 hash and DD-MM-YYYY dates', () => {
    const csv = [
      'Date,Description,Reference,Debit,Credit,Balance',
      '10-12-2026,"NEFT Customer Payment, Inv 01",UTR991,0,"15,000.50",65000.50',
      '12/12/2026,Bank SMS Charge,CHG01,250.00,0,64750.50',
    ].join('\n');

    const parsed = parseBankStatementCsv(csv);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].direction).toBe('credit');
    expect(parsed.rows[0].amount).toBe(15000.5);
    expect(parsed.rows[1].direction).toBe('debit');
    expect(parsed.rows[1].debit).toBe(250);
    expect(parsed.statementClosingBalance).toBe(64750.5);
    expect(parsed.fileHash).toHaveLength(64);
  });

  it('blocks duplicate CSV import, linked bank deletion, completed recon edits, and reconciled reversals (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(BankReconciliation, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validRecId, reconciliationNumber: 'REC-2627-001' }),
    });
    const rDupCsv = await withAuth(
      request(app).post('/api/banking/reconciliations/import-csv').send({
        bankAccount: validBank1,
        csvContent: 'Date,Description,Debit,Credit\n2026-12-10,Deposit,0,1000',
      }),
      'admin'
    );
    expect(rDupCsv.status).toBe(409);

    jest.spyOn(BankMaster, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validBank1, accountName: 'HDFC Current' }),
    });
    jest.spyOn(BankingTransaction, 'countDocuments').mockResolvedValue(3);
    jest.spyOn(BankReconciliation, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(JournalEntry, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(CustomerPayment, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(SupplierPayment, 'countDocuments').mockResolvedValue(0);
    const rDelBank = await withAuth(request(app).delete(`/api/banking/accounts/${validBank1}`), 'admin');
    expect(rDelBank.status).toBe(409);

    jest.spyOn(BankReconciliation, 'findById').mockResolvedValue({
      _id: validRecId,
      reconciliationNumber: 'REC-2627-001',
      status: 'Completed',
    });
    const rMatchCompleted = await withAuth(
      request(app).post(`/api/banking/reconciliations/${validRecId}/match`).send({
        lineId: '65f000000000000000000499',
        transactionIds: [validTxnId],
      }),
      'admin'
    );
    expect(rMatchCompleted.status).toBe(409);

    jest.spyOn(BankingTransaction, 'findById').mockResolvedValue({
      _id: validTxnId,
      transactionNumber: 'BNK-2627-001',
      status: 'Posted',
      reconciliationStatus: 'reconciled',
    });
    const rRevRec = await withAuth(request(app).post(`/api/banking/transactions/${validTxnId}/reverse`), 'admin');
    expect(rRevRec.status).toBe(409);
  });
});
