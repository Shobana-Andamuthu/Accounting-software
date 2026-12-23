const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/bankingController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  bankAccountValidator,
  bankingTxnValidator,
  csvImportValidator,
  manualMatchValidator,
} = require('../validators/bankingValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Shared Lookups, Sync & Audit
router.get('/lookups', ctrl.getBankingLookups);
router.post('/sync-transactions', authorize(...APPROVE_ROLES), ctrl.syncTransactionsFromModules);
router.get('/audit-logs', ctrl.getBankingAuditLogs);

// Bank Account Management
router.get('/accounts', ctrl.getBankAccounts);
router.post('/accounts', authorize(...APPROVE_ROLES), bankAccountValidator(false), ctrl.createBankAccount);
router.put('/accounts/:id', authorize(...APPROVE_ROLES), bankAccountValidator(true), ctrl.updateBankAccount);
router.delete('/accounts/:id', authorize(...ADMIN_ROLES), ctrl.deleteBankAccount);

// Bank Transactions
router.get('/transactions', ctrl.getTransactions);
router.post('/transactions', authorize(...WRITE_ROLES), bankingTxnValidator, ctrl.createTransaction);
router.post('/transactions/:id/reverse', authorize(...APPROVE_ROLES), ctrl.reverseTransaction);

// Bank Reconciliation & CSV Import
router.get('/reconciliations', ctrl.getReconciliations);
router.get('/reconciliations/:id', ctrl.getReconciliationById);
router.post('/reconciliations/import-csv', authorize(...APPROVE_ROLES), csvImportValidator, ctrl.importCsvStatement);
router.post('/reconciliations/:id/match', authorize(...APPROVE_ROLES), manualMatchValidator, ctrl.manualMatchLine);
router.post('/reconciliations/:id/unmatch', authorize(...APPROVE_ROLES), ctrl.unmatchLine);
router.post('/reconciliations/:id/create-adjustment', authorize(...APPROVE_ROLES), ctrl.createAdjustmentFromLine);
router.post('/reconciliations/:id/complete', authorize(...APPROVE_ROLES), ctrl.completeReconciliation);
router.delete('/reconciliations/:id', authorize(...ADMIN_ROLES), ctrl.deleteReconciliation);

module.exports = router;

