const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/accountingController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  journalValidator,
  voucherValidator,
  reverseValidator,
} = require('../validators/accountingValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Shared Lookups & Module Sync
router.get('/lookups', ctrl.getAccountingLookups);
router.post('/sync-module-payments', authorize(...APPROVE_ROLES), ctrl.syncModuleTransactions);
router.get('/audit-logs', ctrl.getAuditLogs);

// Ledger Management
router.get('/ledger', ctrl.getAccountLedger);
router.get('/ledger/summary', ctrl.getLedgerSummary);

// Journal Entries
router.get('/journals', ctrl.listVouchersByType('journal'));
router.post('/journals', authorize(...WRITE_ROLES), journalValidator(false), ctrl.createJournal);
router.get('/journals/:id', ctrl.getVoucherById);
router.put('/journals/:id', authorize(...WRITE_ROLES), journalValidator(true), ctrl.updateJournal);
router.delete('/journals/:id', authorize(...ADMIN_ROLES), ctrl.deleteDraftVoucher);

// Payment Vouchers
router.get('/payments', ctrl.listVouchersByType('payment'));
router.post('/payments', authorize(...WRITE_ROLES), voucherValidator('payment', false), ctrl.createOperationalVoucher('payment'));
router.get('/payments/:id', ctrl.getVoucherById);
router.put('/payments/:id', authorize(...WRITE_ROLES), voucherValidator('payment', true), ctrl.updateOperationalVoucher('payment'));
router.delete('/payments/:id', authorize(...ADMIN_ROLES), ctrl.deleteDraftVoucher);

// Receipt Vouchers
router.get('/receipts', ctrl.listVouchersByType('receipt'));
router.post('/receipts', authorize(...WRITE_ROLES), voucherValidator('receipt', false), ctrl.createOperationalVoucher('receipt'));
router.get('/receipts/:id', ctrl.getVoucherById);
router.put('/receipts/:id', authorize(...WRITE_ROLES), voucherValidator('receipt', true), ctrl.updateOperationalVoucher('receipt'));
router.delete('/receipts/:id', authorize(...ADMIN_ROLES), ctrl.deleteDraftVoucher);

// Contra Vouchers
router.get('/contras', ctrl.listVouchersByType('contra'));
router.post('/contras', authorize(...WRITE_ROLES), voucherValidator('contra', false), ctrl.createOperationalVoucher('contra'));
router.get('/contras/:id', ctrl.getVoucherById);
router.put('/contras/:id', authorize(...WRITE_ROLES), voucherValidator('contra', true), ctrl.updateOperationalVoucher('contra'));
router.delete('/contras/:id', authorize(...ADMIN_ROLES), ctrl.deleteDraftVoucher);

// Shared Voucher Workflow Transitions (Post, Cancel Draft, Reverse Posted)
router.get('/vouchers/:id', ctrl.getVoucherById);
router.post('/vouchers/:id/post', authorize(...APPROVE_ROLES), ctrl.postDraftVoucher);
router.post('/vouchers/:id/cancel', authorize(...APPROVE_ROLES), reverseValidator, ctrl.cancelDraftVoucher);
router.post('/vouchers/:id/reverse', authorize(...APPROVE_ROLES), reverseValidator, ctrl.reversePostedVoucher);

module.exports = router;
