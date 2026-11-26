const express = require('express');
const router = express.Router();

const {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} = require('../controllers/customerController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  createCustomerValidator,
  updateCustomerValidator,
} = require('../validators/customerValidators');

router.use(authenticate);

// GET /api/customers
router.get('/', getCustomers);

// GET /api/customers/:id
router.get('/:id', getCustomerById);

// POST /api/customers
router.post(
  '/',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createCustomerValidator,
  createCustomer
);

// PATCH /api/customers/:id
router.patch(
  '/:id',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  updateCustomerValidator,
  updateCustomer
);

// DELETE /api/customers/:id
router.delete(
  '/:id',
  authorize('super_admin', 'admin'),
  deleteCustomer
);

module.exports = router;

