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
const Warehouse = require('../models/Warehouse');
const WarehouseStock = require('../models/WarehouseStock');
const StockMovement = require('../models/StockMovement');
const StockTransfer = require('../models/StockTransfer');
const StockAdjustment = require('../models/StockAdjustment');
const { applyWarehouseStockChange } = require('../services/inventoryService');
const { generateAccessToken } = require('../utils/jwt');

const validWh1 = '65f000000000000000000301';
const validWh2 = '65f000000000000000000302';
const validProdId = '65f000000000000000000303';
const validTransferId = '65f000000000000000000304';
const validAdjId = '65f000000000000000000305';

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

describe('/api/inventory', () => {
  it('blocks unauthenticated access with 401', async () => {
    const [r1, r2] = await Promise.all([
      request(app).get('/api/inventory/stock'),
      request(app).get('/api/inventory/transfers'),
    ]);
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
  });

  it('prevents staff role from managing warehouses, approving transfers, or approving/posting/deleting adjustments (403)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('staff'));

    const [rWhCreate, rWhDel, rTrApprove, rAdjApprove, rAdjPost, rAdjDel] = await Promise.all([
      withAuth(request(app).post('/api/inventory/warehouses').send({ code: 'WH-2', name: 'North Hub' }), 'staff'),
      withAuth(request(app).delete(`/api/inventory/warehouses/${validWh2}`), 'staff'),
      withAuth(request(app).patch(`/api/inventory/transfers/${validTransferId}/status`).send({ status: 'Approved' }), 'staff'),
      withAuth(request(app).patch(`/api/inventory/adjustments/${validAdjId}/approve`), 'staff'),
      withAuth(request(app).post(`/api/inventory/adjustments/${validAdjId}/post`), 'staff'),
      withAuth(request(app).delete(`/api/inventory/adjustments/${validAdjId}`), 'staff'),
    ]);

    expect(rWhCreate.status).toBe(403);
    expect(rWhDel.status).toBe(403);
    expect(rTrApprove.status).toBe(403);
    expect(rAdjApprove.status).toBe(403);
    expect(rAdjPost.status).toBe(403);
    expect(rAdjDel.status).toBe(403);
  });

  it('validates same-warehouse transfer and invalid stock entry payloads with 400', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    const rSameWh = await withAuth(
      request(app).post('/api/inventory/transfers').send({
        fromWarehouse: validWh1,
        toWarehouse: validWh1,
        items: [{ product: validProdId, quantity: 5 }],
      }),
      'admin'
    );
    expect(rSameWh.status).toBe(400);
    expect(rSameWh.body.message).toMatch(/must be different/i);

    const rBadEntry = await withAuth(
      request(app).post('/api/inventory/stock-entries').send({
        product: 'bad-id',
        warehouse: validWh1,
        quantity: 0,
      }),
      'admin'
    );
    expect(rBadEntry.status).toBe(400);
  });

  it('blocks negative stock deduction when allowNegative is false (400) and duplicate stock movements (409)', async () => {
    jest.spyOn(Product, 'findById').mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue({
        _id: validProdId,
        name: 'Cotton Yarn',
        sku: 'SKU-1',
        unit: 'pcs',
        itemType: 'goods',
        purchasePrice: 500,
      }),
    });
    jest.spyOn(Warehouse, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validWh1, code: 'WH-MAIN', name: 'Main Warehouse' }),
    });
    jest.spyOn(StockMovement, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });
    jest.spyOn(WarehouseStock, 'findOne').mockResolvedValue({
      _id: 'ws_1',
      warehouse: validWh1,
      product: validProdId,
      availableQty: 4,
      reservedQty: 0,
      damagedQty: 0,
    });

    await expect(
      applyWarehouseStockChange({
        warehouseId: validWh1,
        productId: validProdId,
        deltaAvailable: -10,
        allowNegative: false,
        voucherType: 'adjustment',
        voucherId: validAdjId,
        voucherNumber: 'ADJ-2627-001',
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    jest.spyOn(StockMovement, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: 'sm_dup' }),
    });

    await expect(
      applyWarehouseStockChange({
        warehouseId: validWh1,
        productId: validProdId,
        deltaAvailable: 5,
        voucherType: 'transfer_out',
        voucherId: validTransferId,
        voucherNumber: 'TRF-2627-001',
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('prevents deleting default warehouse, posting unapproved adjustments, or re-receiving completed transfers (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(buildUser('admin'));

    jest.spyOn(Warehouse, 'findById').mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: validWh1, name: 'Main Warehouse', isDefault: true }),
    });
    const rDelDef = await withAuth(request(app).delete(`/api/inventory/warehouses/${validWh1}`), 'admin');
    expect(rDelDef.status).toBe(409);

    jest.spyOn(StockAdjustment, 'findById').mockResolvedValue({
      _id: validAdjId,
      adjustmentNumber: 'ADJ-2627-001',
      status: 'Pending Approval',
      stockPosted: false,
    });
    const rPostUnapproved = await withAuth(request(app).post(`/api/inventory/adjustments/${validAdjId}/post`), 'admin');
    expect(rPostUnapproved.status).toBe(409);

    jest.spyOn(StockTransfer, 'findById').mockResolvedValue({
      _id: validTransferId,
      transferNumber: 'TRF-2627-001',
      status: 'Received',
      stockCompleted: true,
    });
    const rReReceive = await withAuth(
      request(app).post(`/api/inventory/transfers/${validTransferId}/receive`).send({
        items: [{ product: validProdId, quantity: 1 }],
      }),
      'admin'
    );
    expect(rReReceive.status).toBe(409);
  });
});

