const express = require('express');
const router = express.Router();

const {
  getPurchases,
  getPurchaseById,
  createPurchase,
  createDebitNote,
  recordSupplierPayment,
  getSupplierPayments,
  deletePurchase,
} = require('../controllers/purchaseController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.use(authenticate);

// GET /api/purchases - List bills or debit notes with stats
router.get('/', getPurchases);

// GET /api/purchases/payments - List supplier payments
router.get('/payments', getSupplierPayments);

// GET /api/purchases/:id - Single purchase bill / debit note
router.get('/:id', getPurchaseById);

// POST /api/purchases - Create purchase bill
router.post(
  '/',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createPurchase
);

// POST /api/purchases/debit-note - Create debit note & return
router.post(
  '/debit-note',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createDebitNote
);

// POST /api/purchases/payment - Record payment to supplier
router.post(
  '/payment',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  recordSupplierPayment
);

// DELETE /api/purchases/:id - Delete purchase record
router.delete(
  '/:id',
  authorize('super_admin', 'admin'),
  deletePurchase
);

module.exports = router;
