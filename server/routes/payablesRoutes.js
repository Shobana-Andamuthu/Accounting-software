const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/payablesController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const { supplierPaymentValidator, payableFollowUpValidator } = require('../validators/payablesValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Lookups & Audit
router.get('/lookups', ctrl.getPayablesLookups);
router.get('/audit-logs', ctrl.getPayablesAuditLogs);

// Supplier Outstanding
router.get('/outstanding', ctrl.getSupplierOutstanding);
router.get('/suppliers/:id/history', ctrl.getSupplierPayablesHistory);

// Due Payments & Payment Vouchers
router.get('/due-payments', ctrl.getDuePayments);
router.get('/payments', ctrl.getPaymentVouchers);
router.get('/payments/:id', ctrl.getPaymentVoucherById);
router.post('/payments', authorize(...WRITE_ROLES), supplierPaymentValidator, ctrl.createSupplierPayment);
router.post('/payments/:id/reverse', authorize(...APPROVE_ROLES), ctrl.reverseSupplierPayment);

// Payment Follow-ups & Reminders
router.get('/followups', ctrl.getPayableFollowUps);
router.post('/followups', authorize(...WRITE_ROLES), payableFollowUpValidator(false), ctrl.createPayableFollowUp);
router.put('/followups/:id', authorize(...WRITE_ROLES), payableFollowUpValidator(true), ctrl.updatePayableFollowUp);
router.patch('/followups/:id/remind', authorize(...WRITE_ROLES), ctrl.sendPayableReminder);
router.delete('/followups/:id', authorize(...ADMIN_ROLES), ctrl.deletePayableFollowUp);

module.exports = router;
