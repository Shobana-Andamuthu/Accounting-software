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
const FixedAsset = require('../models/FixedAsset');
const { computeAssetDepreciationForPeriod, getPeriodBounds } = require('../services/fixedAssetService');
const { generateAccessToken } = require('../utils/jwt');

const validAssetId = '65f000000000000000000901';
const validDepId = '65f000000000000000000902';
const validCatId = '65f000000000000000000903';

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

describe('/api/fixed-assets', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2, r3] = await Promise.all([
      request(app).get('/api/fixed-assets'),
      request(app).get('/api/fixed-assets/kpis'),
      request(app).get('/api/fixed-assets/depreciation'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
  });

  it('prevents staff role from posting depreciation, reversing, disposing, or adding categories (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rCalc, rPost, rRev, rDisp, rCat] = await Promise.all([
      withAuth(request(app).post('/api/fixed-assets/depreciation/calculate').send({ periodType: 'yearly', financialYear: '2026-27' }), 'staff'),
      withAuth(request(app).post(`/api/fixed-assets/depreciation/${validDepId}/post`).send({}), 'staff'),
      withAuth(request(app).post(`/api/fixed-assets/depreciation/${validDepId}/reverse`).send({}), 'staff'),
      withAuth(request(app).post(`/api/fixed-assets/${validAssetId}/dispose`).send({ disposalReason: 'Sold' }), 'staff'),
      withAuth(request(app).post('/api/fixed-assets/categories').send({ code: 'NEW', name: 'New Cat' }), 'staff'),
    ]);

    expect(rCalc.status).toBe(403);
    expect(rPost.status).toBe(403);
    expect(rRev.status).toBe(403);
    expect(rDisp.status).toBe(403);
    expect(rCat.status).toBe(403);
  });

  it('validates asset payloads, disposal payloads, and spoofed document uploads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(FixedAsset, 'findById').mockResolvedValue({
      _id: validAssetId,
      assetCode: 'FA-2627-001',
      attachments: [],
    });

    const [rAsset, rDisposal, rSpoofDoc, rBadId] = await Promise.all([
      withAuth(request(app).post('/api/fixed-assets').send({ name: '', purchaseCost: -10 }), 'admin'),
      withAuth(request(app).post(`/api/fixed-assets/${validAssetId}/dispose`).send({ disposalReason: '', disposalProceeds: -50 }), 'admin'),
      withAuth(
        request(app)
          .post(`/api/fixed-assets/${validAssetId}/attachments`)
          .send({
            originalName: 'fake.png',
            mimeType: 'image/png',
            docType: 'invoice',
            base64Data: Buffer.from('not-a-valid-png').toString('base64'),
          }),
        'admin'
      ),
      withAuth(request(app).get('/api/fixed-assets/invalid-id'), 'admin'),
    ]);

    expect(rAsset.status).toBe(400);
    expect(rDisposal.status).toBe(400);
    expect(rSpoofDoc.status).toBe(400);
    expect(rBadId.status).toBe(400);
  });

  it('blocks duplicate disposal of an already disposed asset with 409', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));
    jest.spyOn(FixedAsset, 'findById').mockReturnValue({
      session: undefined,
      then: (res) =>
        res({
          _id: validAssetId,
          assetCode: 'FA-2627-001',
          status: 'Disposed',
          disposal: { isDisposed: true },
        }),
    });

    const res = await withAuth(
      request(app)
        .post(`/api/fixed-assets/${validAssetId}/dispose`)
        .send({ disposalDate: '2026-12-23', disposalReason: 'Sold', disposalProceeds: 5000, settlementMode: 'cash' }),
      'admin'
    );
    expect(res.status).toBe(409);
  });

  it('calculates SLM, WDV, residual capping, and non-depreciable Land accurately', () => {
    const fyBounds = getPeriodBounds({ periodType: 'yearly', financialYear: '2026-27' });

    // 1. SLM full year: (100,000 - 10,000) / 5 = 18,000
    const slmAsset = {
      isDepreciable: true,
      depreciationMethod: 'SLM',
      status: 'Active',
      purchaseDate: new Date('2026-04-01T00:00:00Z'),
      putToUseDate: new Date('2026-04-01T00:00:00Z'),
      purchaseCost: 100000,
      residualValue: 10000,
      usefulLifeYears: 5,
      accumulatedDepreciation: 0,
      currentBookValue: 100000,
      proratePolicy: 'full_year',
    };
    const slmCalc = computeAssetDepreciationForPeriod(slmAsset, fyBounds);
    expect(slmCalc.eligible).toBe(true);
    expect(slmCalc.depreciationAmount).toBe(18000);
    expect(slmCalc.closingBookValue).toBe(82000);

    // 2. WDV full year: 80,000 * 40% = 32,000
    const wdvAsset = {
      isDepreciable: true,
      depreciationMethod: 'WDV',
      status: 'Active',
      purchaseDate: new Date('2026-04-01T00:00:00Z'),
      putToUseDate: new Date('2026-04-01T00:00:00Z'),
      purchaseCost: 100000,
      residualValue: 5000,
      depreciationRatePct: 40,
      accumulatedDepreciation: 20000,
      currentBookValue: 80000,
      proratePolicy: 'full_year',
    };
    const wdvCalc = computeAssetDepreciationForPeriod(wdvAsset, fyBounds);
    expect(wdvCalc.eligible).toBe(true);
    expect(wdvCalc.depreciationAmount).toBe(32000);
    expect(wdvCalc.closingBookValue).toBe(48000);

    // 3. Residual capping: remaining depreciable = 2,000
    const cappedAsset = { ...slmAsset, accumulatedDepreciation: 88000, currentBookValue: 12000 };
    const cappedCalc = computeAssetDepreciationForPeriod(cappedAsset, fyBounds);
    expect(cappedCalc.eligible).toBe(true);
    expect(cappedCalc.depreciationAmount).toBe(2000);
    expect(cappedCalc.closingBookValue).toBe(10000);

    // 4. Land non-depreciable
    const landAsset = { ...slmAsset, isDepreciable: false, depreciationMethod: 'None' };
    const landCalc = computeAssetDepreciationForPeriod(landAsset, fyBounds);
    expect(landCalc.eligible).toBe(false);
    expect(landCalc.depreciationAmount).toBe(0);
  });
});
