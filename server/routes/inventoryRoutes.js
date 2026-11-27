const express = require('express');
const router = express.Router();

const {
  getOverview,
  getItems,
  updateOpeningStock,
  getMovements,
  getAdjustments,
  createAdjustment,
  getTransfers,
  createTransfer,
  getValuationReport,
} = require('../controllers/inventoryController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.use(authenticate);

// Overview KPIs, Valuation & Categories
router.get('/overview', getOverview);

// Item List with Current Stock, Valuation, Reorder Level
router.get('/items', getItems);

// Stock Movements Audit Trail (Inward / Outward)
router.get('/movements', getMovements);

// Valuation Reports (FIFO, WAC, Latest Cost)
router.get('/valuation', getValuationReport);

// Stock Opening Update
router.post(
  '/opening-stock',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  updateOpeningStock
);

// Stock Adjustments (Physical count reconciliation, damage, theft, etc.)
router.get('/adjustments', getAdjustments);
router.post(
  '/adjustments',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createAdjustment
);

// Stock Transfers (Inter-warehouse / location)
router.get('/transfers', getTransfers);
router.post(
  '/transfers',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createTransfer
);

module.exports = router;
