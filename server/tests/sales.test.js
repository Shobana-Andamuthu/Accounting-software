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
const Product = require('../models/Product');
const SalesEnquiry = require('../models/SalesEnquiry');
const SalesOrder = require('../models/SalesOrder');
const Sale = require('../models/Sale');
const BankMaster = require('../models/BankMaster');
const { computeLineItemsAndTotals } = require('../services/salesCalculator');
const { generateAccessToken } = require('../utils/jwt');

const validCustId = '65f000000000000000000001';
const validProdId = '65f000000000000000000002';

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

describe('/api/sales', () => {
  it('blocks unauthenticated access with 401', async () => {
    const res = await request(app).get('/api/sales/invoices');
    expect(res.status).toBe(401);
  });

  it('prevents staff role from deleting an enquiry or invoice (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));
    const r1 = await withAuth(request(app).delete('/api/sales/enquiries/65f000000000000000000010'), 'staff');
    const r2 = await withAuth(request(app).delete('/api/sales/invoices/65f000000000000000000011'), 'staff');
    expect(r1.status).toBe(403);
    expect(r2.status).toBe(403);
  });

  it('calculates subtotal, discount, CGST/SGST, IGST, and grand total accurately', async () => {
    jest.spyOn(Product, 'find').mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        { _id: validProdId, name: 'Yarn', sku: 'YRN1', hsnSacCode: '5205', unit: 'kg', sellingPrice: 1000, gstRate: 18 },
      ]),
    });

    const intra = await computeLineItemsAndTotals(
      [{ product: validProdId, quantity: 2, rate: 1000, discountPct: 10, gstRate: 18 }],
      false
    );
    // 2 * 1000 = 2000; 10% disc = 200 -> taxable 1800; 18% GST = 324 (CGST 162 + SGST 162); grand = 2124
    expect(intra.subtotal).toBe(1800);
    expect(intra.totalDiscount).toBe(200);
    expect(intra.cgstTotal).toBe(162);
    expect(intra.sgstTotal).toBe(162);
    expect(intra.igstTotal).toBe(0);
    expect(intra.grandTotal).toBe(2124);

    const inter = await computeLineItemsAndTotals(
      [{ product: validProdId, quantity: 2, rate: 1000, discountPct: 10, gstRate: 18 }],
      true
    );
    expect(inter.cgstTotal).toBe(0);
    expect(inter.igstTotal).toBe(324);
    expect(inter.grandTotal).toBe(2124);
  });

  it('prevents duplicate conversion from enquiry to quotation (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(SalesEnquiry, 'findById').mockResolvedValue({
      _id: 'enq_1',
      convertedQuotationId: 'qtn_existing',
      convertedQuotationNumber: 'QTN-2627-001',
    });

    const res = await withAuth(request(app).post('/api/sales/enquiries/enq_1/convert-to-quotation'), 'admin');
    expect(res.status).toBe(409);
  });

  it('prevents converting a non-Accepted quotation to a Sales Order (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(Sale, 'findOne').mockResolvedValue({
      _id: 'qtn_1',
      saleType: 'quotation',
      quotationStatus: 'Sent',
      convertedOrderId: null,
    });

    const res = await withAuth(request(app).post('/api/sales/quotations/qtn_1/convert-to-order'), 'admin');
    expect(res.status).toBe(409);
  });

  it('prevents converting a Cancelled sales order to an invoice (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(SalesOrder, 'findById').mockResolvedValue({
      _id: 'so_1',
      status: 'Cancelled',
      convertedInvoiceId: null,
    });

    const res = await withAuth(request(app).post('/api/sales/orders/so_1/convert-to-invoice'), 'admin');
    expect(res.status).toBe(409);
  });

  it('rejects overpayment exceeding pending invoice balance (400)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('accountant'));
    jest.spyOn(Sale, 'findOne').mockResolvedValue({
      _id: 'inv_1',
      saleType: 'invoice',
      status: 'issued',
      grandTotal: 1000,
      paidAmount: 400,
      balanceAmount: 600,
    });

    const res = await withAuth(request(app).post('/api/sales/invoices/inv_1/payments'), 'accountant').send({
      amount: 700,
      paymentMode: 'UPI',
    });
    expect(res.status).toBe(400);
  });

  it('validates quotation payload requires customer and items (400)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    const res = await withAuth(request(app).post('/api/sales/quotations'), 'admin').send({
      customer: validCustId,
      items: [],
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
