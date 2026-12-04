const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/purchaseController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  prValidator,
  rfqValidator,
  rfqQuoteValidator,
  poValidator,
  grnValidator,
  billValidator,
  supplierPaymentValidator,
  purchaseReturnValidator,
} = require('../validators/purchaseValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Lookups
router.get('/lookups', ctrl.getPurchaseLookups);

// Purchase Requisitions
router.get('/requisitions', ctrl.getRequisitions);
router.get('/requisitions/:id', ctrl.getRequisitionById);
router.post('/requisitions', authorize(...WRITE_ROLES), prValidator(false), ctrl.createRequisition);
router.put('/requisitions/:id', authorize(...WRITE_ROLES), prValidator(true), ctrl.updateRequisition);
router.patch('/requisitions/:id/status', authorize(...APPROVE_ROLES), ctrl.updateRequisitionStatus);
router.delete('/requisitions/:id', authorize(...ADMIN_ROLES), ctrl.deleteRequisition);
router.post('/requisitions/:id/convert-to-rfq', authorize(...WRITE_ROLES), ctrl.convertRequisitionToRfq);

// RFQ & Supplier Quotation Comparison
router.get('/rfqs', ctrl.getRfqs);
router.get('/rfqs/:id', ctrl.getRfqById);
router.post('/rfqs', authorize(...WRITE_ROLES), rfqValidator(false), ctrl.createRfq);
router.put('/rfqs/:id', authorize(...WRITE_ROLES), rfqValidator(true), ctrl.updateRfq);
router.delete('/rfqs/:id', authorize(...ADMIN_ROLES), ctrl.deleteRfq);
router.patch('/rfqs/:id/send', authorize(...WRITE_ROLES), ctrl.sendRfq);
router.post('/rfqs/:id/quotations', authorize(...WRITE_ROLES), rfqQuoteValidator, ctrl.addSupplierQuote);
router.patch('/rfqs/:id/select-quote/:quoteId', authorize(...APPROVE_ROLES), ctrl.selectWinningQuote);
router.post('/rfqs/:id/convert-to-po', authorize(...APPROVE_ROLES), ctrl.convertRfqToPo);

// Purchase Orders
router.get('/orders', ctrl.getPurchaseOrders);
router.get('/orders/:id', ctrl.getPurchaseOrderById);
router.post('/orders', authorize(...WRITE_ROLES), poValidator(false), ctrl.createPurchaseOrder);
router.put('/orders/:id', authorize(...WRITE_ROLES), poValidator(true), ctrl.updatePurchaseOrder);
router.patch('/orders/:id/status', authorize(...APPROVE_ROLES), ctrl.updatePurchaseOrderStatus);
router.delete('/orders/:id', authorize(...ADMIN_ROLES), ctrl.deletePurchaseOrder);

// GRN (Goods Receipt Notes)
router.get('/grns', ctrl.getGrns);
router.get('/grns/:id', ctrl.getGrnById);
router.post('/grns', authorize(...WRITE_ROLES), grnValidator, ctrl.createGrn);
router.patch('/grns/:id/confirm', authorize(...WRITE_ROLES), ctrl.confirmGrn);
router.delete('/grns/:id', authorize(...ADMIN_ROLES), ctrl.deleteGrn);
router.post('/grns/:id/convert-to-bill', authorize(...APPROVE_ROLES, 'staff'), ctrl.convertGrnToBill);

// Purchase Bills & Supplier Payments
router.get('/bills', ctrl.getBills);
router.get('/bills/:id', ctrl.getBillById);
router.post('/bills', authorize(...APPROVE_ROLES, 'staff'), billValidator(false), ctrl.createBill);
router.put('/bills/:id', authorize(...APPROVE_ROLES, 'staff'), billValidator(true), ctrl.updateBill);
router.delete('/bills/:id', authorize(...ADMIN_ROLES), ctrl.deleteBill);
router.post('/bills/:id/payments', authorize(...APPROVE_ROLES, 'staff'), supplierPaymentValidator, ctrl.recordBillPayment);

// Purchase Returns / Debit Notes
router.get('/returns', ctrl.getPurchaseReturns);
router.post('/returns', authorize(...APPROVE_ROLES, 'staff'), purchaseReturnValidator, ctrl.createPurchaseReturn);
router.delete('/returns/:id', authorize(...ADMIN_ROLES), ctrl.deletePurchaseReturn);

module.exports = router;
