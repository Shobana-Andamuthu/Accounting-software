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
const Product = require('../models/Product');
const PurchaseRequisition = require('../models/PurchaseRequisition');
const PurchaseRfq = require('../models/PurchaseRfq');
const PurchaseOrder = require('../models/PurchaseOrder');
const PurchaseGrn = require('../models/PurchaseGrn');
const Purchase = require('../models/Purchase');
const { computePurchaseItemsAndTotals } = require('../services/purchaseCalculator');
const { generateAccessToken } = require('../utils/jwt');

const validSuppId = '65f000000000000000000101';
const validProdId = '65f000000000000000000102';
const validPrId = '65f000000000000000000103';
const validRfqId = '65f000000000000000000104';
const validPoId = '65f000000000000000000105';
const validGrnId = '65f000000000000000000106';
const validBillId = '65f000000000000000000107';
const validQuoteId = '65f000000000000000000108';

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

describe('/api/purchase', () => {
  it('blocks unauthenticated access with 401', async () => {
    const res = await request(app).get('/api/purchase/orders');
    expect(res.status).toBe(401);
  });

  it('prevents staff role from approving PR/PO, selecting RFQ winner, converting RFQ->PO, or deleting records (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rPrApprove, rPoApprove, rQuoteSel, rConvertPo, rDelPr, rDelBill] = await Promise.all([
      withAuth(request(app).patch(`/api/purchase/requisitions/${validPrId}/status`).send({ status: 'Approved' }), 'staff'),
      withAuth(request(app).patch(`/api/purchase/orders/${validPoId}/status`).send({ status: 'Approved' }), 'staff'),
      withAuth(request(app).patch(`/api/purchase/rfqs/${validRfqId}/select-quote/${validQuoteId}`), 'staff'),
      withAuth(request(app).post(`/api/purchase/rfqs/${validRfqId}/convert-to-po`), 'staff'),
      withAuth(request(app).delete(`/api/purchase/requisitions/${validPrId}`), 'staff'),
      withAuth(request(app).delete(`/api/purchase/bills/${validBillId}`), 'staff'),
    ]);

    expect(rPrApprove.status).toBe(403);
    expect(rPoApprove.status).toBe(403);
    expect(rQuoteSel.status).toBe(403);
    expect(rConvertPo.status).toBe(403);
    expect(rDelPr.status).toBe(403);
    expect(rDelBill.status).toBe(403);
  });

  it('validates invalid purchase order & requisition payloads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const resPr = await withAuth(
      request(app).post('/api/purchase/requisitions').send({ items: [] }),
      'admin'
    );
    expect(resPr.status).toBe(400);

    const resPo = await withAuth(
      request(app).post('/api/purchase/orders').send({ supplier: 'bad-id', items: [{ quantity: 0 }] }),
      'admin'
    );
    expect(resPo.status).toBe(400);

    const resGrn = await withAuth(
      request(app).post('/api/purchase/grns').send({ purchaseOrder: 'bad-id', items: [] }),
      'admin'
    );
    expect(resGrn.status).toBe(400);
  });

  it('calculates subtotal, discount, CGST+SGST, IGST, and grandTotal accurately', async () => {
    jest.spyOn(Product, 'find').mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([
        {
          _id: validProdId,
          name: 'Cotton Grey Fabric',
          sku: 'CGF-01',
          hsnSacCode: '5208',
          unit: 'mtr',
          purchasePrice: 500,
          gstRate: 5,
        },
      ]),
    });

    const intra = await computePurchaseItemsAndTotals(
      [{ product: validProdId, quantity: 4, rate: 500, discountPct: 10, gstRate: 18 }],
      false
    );
    // 4 * 500 = 2000; 10% disc = 200 -> taxable 1800; 18% GST = 324 (CGST 162 + SGST 162); grand = 2124
    expect(intra.subtotal).toBe(1800);
    expect(intra.totalDiscount).toBe(200);
    expect(intra.cgstTotal).toBe(162);
    expect(intra.sgstTotal).toBe(162);
    expect(intra.igstTotal).toBe(0);
    expect(intra.totalTax).toBe(324);
    expect(intra.grandTotal).toBe(2124);

    const inter = await computePurchaseItemsAndTotals(
      [{ product: validProdId, quantity: 4, rate: 500, discountPct: 10, gstRate: 18 }],
      true
    );
    expect(inter.cgstTotal).toBe(0);
    expect(inter.sgstTotal).toBe(0);
    expect(inter.igstTotal).toBe(324);
    expect(inter.grandTotal).toBe(2124);
  });

  it('prevents duplicate PR -> RFQ conversion with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(PurchaseRequisition, 'findById').mockResolvedValue({
      _id: validPrId,
      prNumber: 'PR-2627-001',
      status: 'Converted',
      convertedRfqId: validRfqId,
      convertedRfqNumber: 'RFQ-2627-001',
    });

    const res = await withAuth(
      request(app).post(`/api/purchase/requisitions/${validPrId}/convert-to-rfq`),
      'admin'
    );
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already converted/i);
  });

  it('prevents duplicate RFQ -> PO conversion and missing winning quote with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(PurchaseRfq, 'findById').mockResolvedValue({
      _id: validRfqId,
      rfqNumber: 'RFQ-2627-001',
      convertedPoId: validPoId,
      convertedPoNumber: 'PO-2627-001',
      quotations: [],
    });

    const resDup = await withAuth(
      request(app).post(`/api/purchase/rfqs/${validRfqId}/convert-to-po`),
      'admin'
    );
    expect(resDup.status).toBe(409);
    expect(resDup.body.message).toMatch(/already converted/i);

    jest.spyOn(PurchaseRfq, 'findById').mockResolvedValue({
      _id: validRfqId,
      rfqNumber: 'RFQ-2627-002',
      convertedPoId: null,
      quotations: [],
    });

    const resNoWinner = await withAuth(
      request(app).post(`/api/purchase/rfqs/${validRfqId}/convert-to-po`),
      'admin'
    );
    expect(resNoWinner.status).toBe(409);
    expect(resNoWinner.body.message).toMatch(/select the best supplier quotation/i);
  });

  it('prevents duplicate stock entry on already confirmed GRN (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(PurchaseGrn, 'findById').mockResolvedValue({
      _id: validGrnId,
      grnNumber: 'GRN-2627-001',
      purchaseOrder: validPoId,
      status: 'Confirmed',
      stockUpdated: true,
    });
    jest.spyOn(PurchaseOrder, 'findById').mockResolvedValue({
      _id: validPoId,
      poNumber: 'PO-2627-001',
      items: [],
    });

    const res = await withAuth(
      request(app).patch(`/api/purchase/grns/${validGrnId}/confirm`),
      'admin'
    );
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already confirmed and stock updated/i);
  });

  it('prevents duplicate GRN -> Purchase Bill conversion (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(PurchaseGrn, 'findById').mockResolvedValue({
      _id: validGrnId,
      grnNumber: 'GRN-2627-001',
      status: 'Confirmed',
      convertedBillId: validBillId,
      convertedBillNumber: 'BILL-2627-001',
    });

    const res = await withAuth(
      request(app).post(`/api/purchase/grns/${validGrnId}/convert-to-bill`),
      'admin'
    );
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already billed/i);
  });

  it('rejects supplier payment exceeding pending bill balance with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(Purchase, 'findOne').mockResolvedValue({
      _id: validBillId,
      purchaseType: 'bill',
      billNumber: 'BILL-2627-001',
      supplier: validSuppId,
      supplierName: 'Acme Yarns',
      grandTotal: 10000,
      paidAmount: 4000,
      balanceAmount: 6000,
    });

    const res = await withAuth(
      request(app)
        .post(`/api/purchase/bills/${validBillId}/payments`)
        .send({ amount: 7500, paymentMode: 'Bank Transfer (NEFT/RTGS)' }),
      'admin'
    );
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/exceeds pending payable/i);
  });
});
