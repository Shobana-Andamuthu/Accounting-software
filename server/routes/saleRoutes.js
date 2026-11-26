const express = require('express');
const router = express.Router();

const {
  getSales,
  getSaleById,
  createSale,
  convertQuotationToInvoice,
  createCreditNote,
  recordCustomerPayment,
  getCustomerPayments,
  deleteSale,
} = require('../controllers/saleController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

router.use(authenticate);

// GET /api/sales - List invoices, quotations, or credit notes
router.get('/', getSales);

// GET /api/sales/payments - List customer payment receipts
router.get('/payments', getCustomerPayments);

// GET /api/sales/:id - Single sale / quotation / credit note details
router.get('/:id', getSaleById);

// POST /api/sales - Create sales invoice or quotation
router.post(
  '/',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createSale
);

// POST /api/sales/convert-quotation/:id - Convert quotation to sales invoice
router.post(
  '/convert-quotation/:id',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  convertQuotationToInvoice
);

// POST /api/sales/credit-note - Issue credit note & sales return
router.post(
  '/credit-note',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  createCreditNote
);

// POST /api/sales/payment - Record payment receipt from customer
router.post(
  '/payment',
  authorize('super_admin', 'admin', 'accountant', 'staff'),
  recordCustomerPayment
);

// DELETE /api/sales/:id - Void or delete sale record
router.delete(
  '/:id',
  authorize('super_admin', 'admin'),
  deleteSale
);

module.exports = router;
