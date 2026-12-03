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
const Company = require('../models/Company');
const ChartAccount = require('../models/ChartAccount');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const TaxMaster = require('../models/TaxMaster');
const BankMaster = require('../models/BankMaster');
const Customer = require('../models/Customer');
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

describe('/api/masters', () => {
  it('blocks unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/masters/companies');
    expect(res.status).toBe(401);
  });

  it('prevents staff role from creating a company (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));
    const res = await withAuth(request(app).post('/api/masters/companies'), 'staff').send({
      companyCode: 'COMP1',
      name: 'Alpha Textiles',
      phone: '+919876543210',
    });
    expect(res.status).toBe(403);
  });

  it('validates company inputs and returns 400 on invalid GSTIN', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    const res = await withAuth(request(app).post('/api/masters/companies'), 'admin').send({
      companyCode: 'COMP1',
      name: 'Alpha Textiles',
      phone: '+919876543210',
      gstin: 'BADGSTIN',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('creates a company and handles duplicate key 409 conflict', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(Company, 'updateMany').mockResolvedValue({});
    jest.spyOn(Company, 'create').mockResolvedValue({
      _id: 'comp_1',
      companyCode: 'COMP1',
      name: 'Alpha Textiles',
    });

    const okRes = await withAuth(request(app).post('/api/masters/companies'), 'admin').send({
      companyCode: 'COMP1',
      name: 'Alpha Textiles',
      phone: '+919876543210',
      isDefault: true,
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.record.companyCode).toBe('COMP1');

    const dupErr = Object.assign(new Error('Duplicate'), { code: 11000, keyValue: { companyCode: 'COMP1' } });
    jest.spyOn(Company, 'create').mockRejectedValue(dupErr);
    const dupRes = await withAuth(request(app).post('/api/masters/companies'), 'admin').send({
      companyCode: 'COMP1',
      name: 'Alpha Textiles',
      phone: '+919876543210',
    });
    expect(dupRes.status).toBe(409);
  });

  it('blocks deleting a company referenced by master records (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('super_admin'));
    jest.spyOn(ChartAccount, 'countDocuments').mockResolvedValue(1);
    jest.spyOn(Customer, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(Supplier, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(Product, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(TaxMaster, 'countDocuments').mockResolvedValue(0);
    jest.spyOn(BankMaster, 'countDocuments').mockResolvedValue(0);

    const res = await withAuth(request(app).delete('/api/masters/companies/comp_1'));
    expect(res.status).toBe(409);
  });

  it('automatically calculates CGST/SGST when creating a GST tax rule', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('accountant'));
    jest.spyOn(TaxMaster, 'create').mockImplementation(async (doc) => ({ _id: 'tax_1', ...doc }));

    const res = await withAuth(request(app).post('/api/masters/taxes'), 'accountant').send({
      code: 'GST18',
      name: 'GST 18%',
      taxType: 'GST',
      rate: 18,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.record.cgstRate).toBe(9);
    expect(res.body.data.record.sgstRate).toBe(9);
    expect(res.body.data.record.igstRate).toBe(18);
  });

  it('validates bank IFSC format and initializes current balance', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('accountant'));
    const badRes = await withAuth(request(app).post('/api/masters/banks'), 'accountant').send({
      accountName: 'Main Bank',
      ifscCode: 'INVALID',
    });
    expect(badRes.status).toBe(400);

    jest.spyOn(BankMaster, 'create').mockImplementation(async (doc) => ({ _id: 'bank_1', ...doc }));
    const okRes = await withAuth(request(app).post('/api/masters/banks'), 'accountant').send({
      accountName: 'HDFC Main',
      accountKind: 'bank',
      bankName: 'HDFC',
      ifscCode: 'HDFC0001234',
      openingBalance: 10000,
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.record.currentBalance).toBe(10000);
  });

  it('returns relational lookups payload', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));
    const mockLean = (val) => ({
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(val),
    });
    jest.spyOn(Company, 'find').mockReturnValue(mockLean([{ _id: 'c1', companyCode: 'C1', name: 'Co 1' }]));
    jest.spyOn(ChartAccount, 'find').mockReturnValue(mockLean([{ _id: 'a1', code: '1100', name: 'AR' }]));
    jest.spyOn(TaxMaster, 'find').mockReturnValue(mockLean([{ _id: 't1', code: 'GST18', name: 'GST 18%', rate: 18 }]));
    jest.spyOn(Supplier, 'find').mockReturnValue(mockLean([{ _id: 's1', supplierCode: 'SUP1', name: 'Sup 1' }]));

    const res = await withAuth(request(app).get('/api/masters/lookups'), 'staff');
    expect(res.status).toBe(200);
    expect(res.body.data.companies).toHaveLength(1);
    expect(res.body.data.taxes).toHaveLength(1);
  });
});
