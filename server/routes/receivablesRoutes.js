const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/receivablesController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const { collectionValidator, followUpValidator } = require('../validators/receivablesValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Lookups & Audit
router.get('/lookups', ctrl.getReceivablesLookups);
router.get('/audit-logs', ctrl.getReceivablesAuditLogs);

// Customer Outstanding, Invoice Receivables & Ageing
router.get('/outstanding', ctrl.getCustomerOutstanding);
router.get('/customers/:id/history', ctrl.getCustomerReceivablesHistory);
router.get('/invoices', ctrl.getReceivableInvoices);
router.get('/ageing', ctrl.getAgeingAnalysis);

// Payment Collections
router.get('/collections', ctrl.getCollections);
router.post('/collections', authorize(...WRITE_ROLES), collectionValidator, ctrl.createCollection);
router.post('/collections/:id/reverse', authorize(...APPROVE_ROLES), ctrl.reverseCollection);

// Collection Follow-ups & Reminders
router.get('/followups', ctrl.getFollowUps);
router.post('/followups', authorize(...WRITE_ROLES), followUpValidator(false), ctrl.createFollowUp);
router.put('/followups/:id', authorize(...WRITE_ROLES), followUpValidator(true), ctrl.updateFollowUp);
router.patch('/followups/:id/remind', authorize(...WRITE_ROLES), ctrl.sendReminder);
router.delete('/followups/:id', authorize(...ADMIN_ROLES), ctrl.deleteFollowUp);

module.exports = router;
