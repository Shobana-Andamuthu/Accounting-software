const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/inventoryController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  warehouseValidator,
  stockEntryValidator,
  transferValidator,
  transferReceiveValidator,
  adjustmentValidator,
} = require('../validators/inventoryValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Shared Lookups, Sync & Audit
router.get('/lookups', ctrl.getInventoryLookups);
router.post('/sync', authorize(...APPROVE_ROLES), ctrl.syncModuleInventory);
router.get('/audit-logs', ctrl.getAuditLogs);

// Stock Management, Valuation & Movements
router.get('/stock', ctrl.getStockOverview);
router.get('/movements', ctrl.getStockMovements);
router.post('/stock-entries', authorize(...WRITE_ROLES), stockEntryValidator, ctrl.createStockEntry);
router.patch('/stock-thresholds', authorize(...WRITE_ROLES), ctrl.updateStockThresholds);

// Warehouse Management & Warehouse Stock Report
router.get('/warehouses', ctrl.getWarehouses);
router.post('/warehouses', authorize(...APPROVE_ROLES), warehouseValidator(false), ctrl.createWarehouse);
router.get('/warehouses/:id/stock', ctrl.getWarehouseStockReport);
router.put('/warehouses/:id', authorize(...APPROVE_ROLES), warehouseValidator(true), ctrl.updateWarehouse);
router.delete('/warehouses/:id', authorize(...ADMIN_ROLES), ctrl.deleteWarehouse);

// Stock Transfers
router.get('/transfers', ctrl.getTransfers);
router.post('/transfers', authorize(...WRITE_ROLES), transferValidator(false), ctrl.createTransfer);
router.put('/transfers/:id', authorize(...WRITE_ROLES), transferValidator(true), ctrl.updateTransfer);
router.delete('/transfers/:id', authorize(...ADMIN_ROLES), ctrl.deleteTransfer);
router.patch('/transfers/:id/status', authorize(...APPROVE_ROLES), ctrl.updateTransferStatus);
router.post('/transfers/:id/receive', authorize(...WRITE_ROLES), transferReceiveValidator, ctrl.receiveTransfer);

// Stock Adjustments
router.get('/adjustments', ctrl.getAdjustments);
router.post('/adjustments', authorize(...WRITE_ROLES), adjustmentValidator(false), ctrl.createAdjustment);
router.put('/adjustments/:id', authorize(...WRITE_ROLES), adjustmentValidator(true), ctrl.updateAdjustment);
router.patch('/adjustments/:id/approve', authorize(...APPROVE_ROLES), ctrl.approveAdjustment);
router.post('/adjustments/:id/post', authorize(...APPROVE_ROLES), ctrl.postAdjustment);
router.patch('/adjustments/:id/reject', authorize(...APPROVE_ROLES), ctrl.rejectAdjustment);
router.delete('/adjustments/:id', authorize(...ADMIN_ROLES), ctrl.deleteAdjustment);

module.exports = router;

