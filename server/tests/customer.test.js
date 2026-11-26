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
const { generateAccessToken } = require('../utils/jwt');

function buildAdminUser() {
  const user = {
    _id: 'admin_1',
    name: 'Admin User',
    email: 'admin@accubooks.com',
    role: 'super_admin',
    isActive: true,
    toSafeObject: () => ({
      _id: 'admin_1',
      name: 'Admin User',
      email: 'admin@accubooks.com',
      role: 'super_admin',
      isActive: true,
    }),
  };
  return user;
}

function withAuth(req, role = 'super_admin') {
  const token = generateAccessToken({ userId: 'admin_1', role });
  return req.set('Cookie', `accessToken=${token}`);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('/api/customers', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/customers');
    expect(res.status).toBe(401);
  });

  it('lists customers with pagination and summary', async () => {
    const admin = buildAdminUser();
    jest.spyOn(User, 'findById').mockResolvedValue(admin);

    const mockCustomers = [
      { _id: 'cust_1', name: 'Acme Corp', phone: '+919876543210', openingBalance: 5000, isActive: true },
    ];

    jest.spyOn(Customer, 'find').mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      populate: jest.fn().mockResolvedValue(mockCustomers),
    });
    jest.spyOn(Customer, 'countDocuments').mockResolvedValue(1);
    jest.spyOn(Customer, 'aggregate').mockResolvedValue([{ _id: null, total: 5000 }]);

    const res = await withAuth(request(app).get('/api/customers'));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.customers).toHaveLength(1);
    expect(res.body.data.summary.totalOpeningReceivable).toBe(5000);
  });

  it('creates a new customer when valid data is provided', async () => {
    const admin = buildAdminUser();
    jest.spyOn(User, 'findById').mockResolvedValue(admin);

    const payload = {
      name: 'Sri Murugan Traders',
      phone: '+919876543210',
      email: 'contact@murugan.in',
      gstin: '33ABCDE1234F1Z5',
      openingBalance: 12000,
      balanceType: 'receivable',
      creditLimit: 50000,
    };

    jest.spyOn(Customer, 'create').mockResolvedValue({ _id: 'cust_new', ...payload });

    const res = await withAuth(request(app).post('/api/customers')).send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.customer.name).toBe('Sri Murugan Traders');
  });

  it('returns 400 when customer name or phone is missing', async () => {
    const admin = buildAdminUser();
    jest.spyOn(User, 'findById').mockResolvedValue(admin);

    const res = await withAuth(request(app).post('/api/customers')).send({ email: 'a@b.com' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 403 when staff tries to delete a customer', async () => {
    const staff = {
      ...buildAdminUser(),
      role: 'staff',
      toSafeObject: () => ({ _id: 'staff_1', role: 'staff', isActive: true }),
    };
    jest.spyOn(User, 'findById').mockResolvedValue(staff);

    const res = await withAuth(request(app).delete('/api/customers/cust_1'), 'staff');
    expect(res.status).toBe(403);
  });
});

