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
const Sale = require('../models/Sale');
const Supplier = require('../models/Supplier');
const TaxConfigRule = require('../models/TaxConfigRule');
const EinvoiceRecord = require('../models/EinvoiceRecord');
const EwayBillRecord = require('../models/EwayBillRecord');
const TdsTcsTransaction = require('../models/TdsTcsTransaction');
const {
  validateGstin,
  validatePan,
  resolvePlaceOfSupply,
  computeGstBreakdown,
  computeTdsCalculation,
  computeTcsCalculation,
} = require('../services/taxEngineService');
const { getPortalIntegrationStatus } = require('../services/gstPortalService');
const { generateAccessToken } = require('../utils/jwt');

const validRuleId = '65f000000000000000000701';
const validPartyId = '65f000000000000000000702';
const validSaleId = '65f000000000000000000703';
const validTdsId = '65f000000000000000000704';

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

describe('/api/gst & Centralized Tax Calculation Engine', () => {
  it('blocks unauthenticated requests with 401', async () => {
    const [r1, r2, r3, r4] = await Promise.all([
      request(app).get('/api/gst/transactions'),
      request(app).get('/api/gst/einvoices'),
      request(app).get('/api/gst/ewaybills'),
      request(app).get('/api/gst/tds-tcs'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('enforces RBAC permissions on tax configuration and admin deletes (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rRule, rManualGst, rDelRule] = await Promise.all([
      withAuth(request(app).post('/api/gst/rules').send({ ruleType: 'TDS', sectionCode: '194C', name: 'Test', rate: 2 }), 'staff'),
      withAuth(request(app).post('/api/gst/transactions').send({ direction: 'output', taxableValue: 1000 }), 'staff'),
      withAuth(request(app).delete(`/api/gst/rules/${validRuleId}`), 'staff'),
    ]);

    expect(rRule.status).toBe(403);
    expect(rManualGst.status).toBe(403);
    expect(rDelRule.status).toBe(403);
  });

  it('validates GSTIN, PAN, and request payloads cleanly (400)', async () => {
    expect(validateGstin('33AAACA1234F1Z5').valid).toBe(true);
    expect(validateGstin('33AAACA1234F1Z5').stateCode).toBe('33');
    expect(validateGstin('33AAACA1234F1Z5').pan).toBe('AAACA1234F');
    expect(validateGstin('BADGSTIN').valid).toBe(false);

    expect(validatePan('AAACA1234F').valid).toBe(true);
    expect(validatePan('INVALID123').valid).toBe(false);

    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    const [rBadGst, rBadTds] = await Promise.all([
      withAuth(request(app).post('/api/gst/transactions').send({ direction: 'output', taxableValue: -10, partyGstin: 'BAD' }), 'admin'),
      withAuth(request(app).post('/api/gst/tds-tcs').send({ taxCategory: 'TDS', ruleId: 'bad', partyId: 'bad', taxableAmount: 0 }), 'admin'),
    ]);
    expect(rBadGst.status).toBe(400);
    expect(rBadTds.status).toBe(400);
  });

  it('computes intra-state CGST+SGST, inter-state IGST, and exempt GST accurately', () => {
    const posIntra = resolvePlaceOfSupply({ sellerGstin: '33AAACA1234F1Z5', buyerGstin: '33AAACP5678M1Z2' });
    expect(posIntra.isInterstate).toBe(false);

    const posInter = resolvePlaceOfSupply({ sellerGstin: '33AAACA1234F1Z5', buyerGstin: '27AAACP5678M1Z2' });
    expect(posInter.isInterstate).toBe(true);

    const intra = computeGstBreakdown({
      rawItems: [{ name: 'Fabric', quantity: 2, rate: 1000, discountPct: 10, gstRate: 18 }],
      isInterstate: false,
    });
    expect(intra.subtotal).toBe(1800);
    expect(intra.cgstTotal).toBe(162);
    expect(intra.sgstTotal).toBe(162);
    expect(intra.igstTotal).toBe(0);
    expect(intra.grandTotal).toBe(2124);

    const inter = computeGstBreakdown({
      rawItems: [{ name: 'Fabric', quantity: 2, rate: 1000, discountPct: 10, gstRate: 18 }],
      isInterstate: true,
    });
    expect(inter.cgstTotal).toBe(0);
    expect(inter.sgstTotal).toBe(0);
    expect(inter.igstTotal).toBe(324);

    const exempt = computeGstBreakdown({
      rawItems: [{ name: 'Exempt Item', quantity: 1, rate: 1000, gstRate: 18 }],
      isExempt: true,
    });
    expect(exempt.totalTax).toBe(0);
    expect(exempt.grandTotal).toBe(1000);
  });

  it('evaluates configurable TDS & TCS thresholds, PAN status, effective dates & exemptions', () => {
    const tdsRule = {
      ruleType: 'TDS',
      sectionCode: '194C',
      rate: 2,
      noPanRate: 20,
      singleThreshold: 30000,
      annualThreshold: 100000,
      effectiveFrom: new Date('2026-04-01'),
      isActive: true,
    };

    const belowTds = computeTdsCalculation({
      grossAmount: 20000,
      sectionRule: tdsRule,
      cumulativePriorAmount: 10000,
      pan: 'AAACA1234F',
      transactionDate: new Date('2026-12-20'),
    });
    expect(belowTds.applicable).toBe(false);
    expect(belowTds.tdsAmount).toBe(0);

    const validTds = computeTdsCalculation({
      grossAmount: 40000,
      sectionRule: tdsRule,
      cumulativePriorAmount: 0,
      pan: 'AAACA1234F',
      transactionDate: new Date('2026-12-20'),
    });
    expect(validTds.applicable).toBe(true);
    expect(validTds.tdsAmount).toBe(800);
    expect(validTds.netPayable).toBe(39200);

    const noPanTds = computeTdsCalculation({
      grossAmount: 40000,
      sectionRule: tdsRule,
      pan: '',
      transactionDate: new Date('2026-12-20'),
    });
    expect(noPanTds.applicable).toBe(true);
    expect(noPanTds.appliedRate).toBe(20);
    expect(noPanTds.tdsAmount).toBe(8000);

    const tcsRule = {
      ruleType: 'TCS',
      sectionCode: '206C(1H)',
      rate: 0.1,
      singleThreshold: 0,
      annualThreshold: 5000000,
      effectiveFrom: new Date('2026-04-01'),
      isActive: true,
    };
    const overThresholdTcs = computeTcsCalculation({
      grossAmount: 1000000,
      sectionRule: tcsRule,
      cumulativePriorAmount: 4500000,
      pan: 'AAACA1234F',
      transactionDate: new Date('2026-12-20'),
    });
    expect(overThresholdTcs.applicable).toBe(true);
    expect(overThresholdTcs.taxableBase).toBe(500000);
    expect(overThresholdTcs.tcsAmount).toBe(500);
  });

  it('never leaks portal credentials and blocks duplicate IRN / EWB / TDS records with 409', async () => {
    process.env.IRP_CLIENT_SECRET = 'MY_ACTUAL_TOP_SECRET_VALUE';
    const portalStatus = getPortalIntegrationStatus();
    delete process.env.IRP_CLIENT_SECRET;
    expect(JSON.stringify(portalStatus)).not.toContain('MY_ACTUAL_TOP_SECRET_VALUE');
    expect(portalStatus.irp).toHaveProperty('configured');
    expect(portalStatus.ewb).toHaveProperty('configured');

    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    // Duplicate IRN generation blocked
    jest.spyOn(Sale, 'findOne').mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: validSaleId, invoiceNumber: 'INV-2627-010' }),
      }),
    });
    jest.spyOn(EinvoiceRecord, 'findOne').mockResolvedValue({
      _id: '65f000000000000000000710',
      irn: 'REAL_IRN_HASH_ALREADY_EXISTS',
      status: 'Generated',
    });
    const rDupIrn = await withAuth(
      request(app).post('/api/gst/einvoices/prepare').send({ saleId: validSaleId }),
      'admin'
    );
    expect(rDupIrn.status).toBe(409);

    // Duplicate EWB blocked
    jest.spyOn(EwayBillRecord, 'findOne').mockResolvedValue({
      _id: '65f000000000000000000711',
      ewayBillNumber: '331000000001',
      documentNumber: 'INV-2627-010',
    });
    const rDupEwb = await withAuth(
      request(app).post('/api/gst/ewaybills/prepare').send({ sourceType: 'sale', sourceId: validSaleId }),
      'admin'
    );
    expect(rDupEwb.status).toBe(409);

    // Duplicate TDS transaction on same source document & rule blocked
    jest.spyOn(TaxConfigRule, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validRuleId, ruleType: 'TDS', sectionCode: '194C', rate: 2 }),
    });
    jest.spyOn(Supplier, 'findById').mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: validPartyId, name: 'Test Supplier', pan: 'AAACA1234F' }),
      }),
    });
    jest.spyOn(TdsTcsTransaction, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validTdsId, transactionNumber: 'TDS-2627-099' }),
    });
    const rDupTds = await withAuth(
      request(app).post('/api/gst/tds-tcs').send({
        taxCategory: 'TDS',
        ruleId: validRuleId,
        partyId: validPartyId,
        sourceModel: 'Purchase',
        sourceId: validSaleId,
        taxableAmount: 50000,
      }),
      'admin'
    );
    expect(rDupTds.status).toBe(409);

    // Deposited challan reversal blocked with 409
    jest.spyOn(TdsTcsTransaction, 'findById').mockResolvedValue({
      _id: validTdsId,
      transactionNumber: 'TDS-2627-010',
      status: 'Deposited',
    });
    const rRevDep = await withAuth(
      request(app).post(`/api/gst/tds-tcs/${validTdsId}/reverse`).send({ reason: 'Reverse check' }),
      'admin'
    );
    expect(rRevDep.status).toBe(409);
  });
});
