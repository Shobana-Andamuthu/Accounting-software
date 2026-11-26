const express = require('express');
const router = express.Router();

const {
  getSuppliers,
  getSupplierById,
  getSupplierLedger,
  addSupplierLedgerEntry,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} = require('../controllers/supplierController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  createSupplierValidator,
  updateSupplierValidator,
} = require('../validators/supplierValidators');

router.use(authenticate);

// GET /api/suppliers - List suppliers with filters & stats
router.get('/', getSuppliers);

// GET /api/suppliers/:id - Single supplier details
router.get('/:id', getSupplierById);

// GET /api/suppliers/:id/ledger - Party statement of account with running balance
router.get('/:id/ledger', getSupplierLedger);

// POST /api/suppliers/:id/ledger - Record voucher (bill, payment, debit note)
router.post(
  '/:id/ledger',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  addSupplierLedgerEntry
);

// POST /api/suppliers - Create supplier
router.post(
  '/',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createSupplierValidator,
  createSupplier
);

// PATCH /api/suppliers/:id - Update supplier
router.patch(
  '/:id',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  updateSupplierValidator,
  updateSupplier
);

// DELETE /api/suppliers/:id - Delete supplier & ledger
router.delete(
  '/:id',
  authorize('super_admin', 'admin'),
  deleteSupplier
);

module.exports = router;
