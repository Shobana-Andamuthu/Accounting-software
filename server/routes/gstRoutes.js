const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/gstController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  manualGstValidator,
  itcClassifyValidator,
  einvoicePrepareValidator,
  ewayPrepareValidator,
  taxConfigRuleValidator,
  tdsTcsCreateValidator,
} = require('../validators/gstValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];
const ADMIN_ROLES = ['super_admin', 'admin'];

// Shared Lookups, Overview KPIs & Validation
router.get('/lookups', ctrl.getGstLookups);
router.get('/kpis', ctrl.getTaxOverviewKpis);
router.get('/audit-logs', ctrl.getTaxAuditLogs);
router.post('/validate-ids', ctrl.validateTaxIdentifiers);

// 1. GST Management & Reports
router.get('/transactions', ctrl.getGstTransactions);
router.post('/transactions/sync', authorize(...WRITE_ROLES), ctrl.syncGstTransactions);
router.post('/transactions', authorize(...APPROVE_ROLES), manualGstValidator, ctrl.createManualGstAdjustment);
router.patch('/transactions/:id/itc', authorize(...APPROVE_ROLES), itcClassifyValidator, ctrl.updateGstItcEligibility);
router.get('/reports', ctrl.getGstReports);

// 2. E-Invoice Management
router.get('/einvoices', ctrl.getEinvoices);
router.post('/einvoices/prepare', authorize(...WRITE_ROLES), einvoicePrepareValidator, ctrl.prepareEinvoice);
router.post('/einvoices/:id/submit', authorize(...APPROVE_ROLES), ctrl.submitEinvoice);
router.post('/einvoices/:id/cancel', authorize(...APPROVE_ROLES), ctrl.cancelEinvoiceController);

// 3. E-Way Bill Management
router.get('/ewaybills', ctrl.getEwayBills);
router.post('/ewaybills/prepare', authorize(...WRITE_ROLES), ewayPrepareValidator, ctrl.prepareEwayBill);
router.post('/ewaybills/:id/submit', authorize(...APPROVE_ROLES), ctrl.submitEwayBill);
router.post('/ewaybills/:id/extend', authorize(...APPROVE_ROLES), ctrl.extendEwayBillController);
router.post('/ewaybills/:id/cancel', authorize(...APPROVE_ROLES), ctrl.cancelEwayBillController);

// 4 & 5. Configurable TDS & TCS Rules & Transactions
router.get('/rules', ctrl.getTaxRules);
router.post('/rules', authorize(...APPROVE_ROLES), taxConfigRuleValidator(false), ctrl.createTaxRule);
router.put('/rules/:id', authorize(...APPROVE_ROLES), taxConfigRuleValidator(true), ctrl.updateTaxRule);
router.delete('/rules/:id', authorize(...ADMIN_ROLES), ctrl.deleteTaxRule);

router.post('/tds-tcs/preview', ctrl.previewTdsTcsController);
router.get('/tds-tcs', ctrl.getTdsTcsTransactions);
router.post('/tds-tcs', authorize(...WRITE_ROLES), tdsTcsCreateValidator, ctrl.createTdsTcsController);
router.patch('/tds-tcs/:id/deposit', authorize(...APPROVE_ROLES), ctrl.markTdsTcsDeposited);
router.post('/tds-tcs/:id/reverse', authorize(...APPROVE_ROLES), ctrl.reverseTdsTcsController);

module.exports = router;
