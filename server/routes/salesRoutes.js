const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/salesController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  enquiryValidator,
  quotationValidator,
  orderValidator,
  invoiceValidator,
  paymentValidator,
  salesReturnValidator,
} = require('../validators/salesValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const ADMIN_ROLES = ['super_admin', 'admin'];
const FINANCE_ROLES = ['super_admin', 'admin', 'accountant'];

// Masters & invoice lookups
router.get('/lookups', ctrl.getSalesLookups);

// Enquiries
router.get('/enquiries', ctrl.getEnquiries);
router.get('/enquiries/:id', ctrl.getEnquiryById);
router.post('/enquiries', authorize(...WRITE_ROLES), enquiryValidator(false), ctrl.createEnquiry);
router.put('/enquiries/:id', authorize(...WRITE_ROLES), enquiryValidator(true), ctrl.updateEnquiry);
router.patch('/enquiries/:id', authorize(...WRITE_ROLES), enquiryValidator(true), ctrl.updateEnquiry);
router.delete('/enquiries/:id', authorize(...ADMIN_ROLES), ctrl.deleteEnquiry);
router.post('/enquiries/:id/convert-to-quotation', authorize(...WRITE_ROLES), ctrl.convertEnquiryToQuotation);

// Quotations
router.get('/quotations', ctrl.getQuotations);
router.get('/quotations/:id', ctrl.getQuotationById);
router.post('/quotations', authorize(...WRITE_ROLES), quotationValidator(false), ctrl.createQuotation);
router.put('/quotations/:id', authorize(...WRITE_ROLES), quotationValidator(true), ctrl.updateQuotation);
router.patch('/quotations/:id', authorize(...WRITE_ROLES), quotationValidator(true), ctrl.updateQuotation);
router.patch('/quotations/:id/status', authorize(...WRITE_ROLES), ctrl.updateQuotationStatus);
router.delete('/quotations/:id', authorize(...ADMIN_ROLES), ctrl.deleteQuotation);
router.post('/quotations/:id/convert-to-order', authorize(...WRITE_ROLES), ctrl.convertQuotationToOrder);

// Sales Orders
router.get('/orders', ctrl.getOrders);
router.get('/orders/:id', ctrl.getOrderById);
router.post('/orders', authorize(...WRITE_ROLES), orderValidator(false), ctrl.createOrder);
router.put('/orders/:id', authorize(...WRITE_ROLES), orderValidator(true), ctrl.updateOrder);
router.patch('/orders/:id', authorize(...WRITE_ROLES), orderValidator(true), ctrl.updateOrder);
router.patch('/orders/:id/status', authorize(...WRITE_ROLES), ctrl.updateOrderStatus);
router.delete('/orders/:id', authorize(...ADMIN_ROLES), ctrl.deleteOrder);
router.post('/orders/:id/convert-to-invoice', authorize(...WRITE_ROLES), ctrl.convertOrderToInvoice);

// Sales Invoices & Payments
router.get('/invoices', ctrl.getInvoices);
router.get('/invoices/:id', ctrl.getInvoiceById);
router.post('/invoices', authorize(...WRITE_ROLES), invoiceValidator(false), ctrl.createInvoice);
router.put('/invoices/:id', authorize(...WRITE_ROLES), invoiceValidator(true), ctrl.updateInvoice);
router.patch('/invoices/:id', authorize(...WRITE_ROLES), invoiceValidator(true), ctrl.updateInvoice);
router.patch('/invoices/:id/issue', authorize(...WRITE_ROLES), ctrl.issueDraftInvoice);
router.delete('/invoices/:id', authorize(...ADMIN_ROLES), ctrl.deleteInvoice);
router.get('/invoices/:id/payments', ctrl.getInvoicePayments);
router.post('/invoices/:id/payments', authorize(...FINANCE_ROLES, 'staff'), paymentValidator, ctrl.recordInvoicePayment);

// Sales Returns
router.get('/returns', ctrl.getReturns);
router.get('/returns/:id', ctrl.getReturnById);
router.post('/returns', authorize(...FINANCE_ROLES, 'staff'), salesReturnValidator, ctrl.createReturn);
router.delete('/returns/:id', authorize(...ADMIN_ROLES), ctrl.deleteReturn);

module.exports = router;
