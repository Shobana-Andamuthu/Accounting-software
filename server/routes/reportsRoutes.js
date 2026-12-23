const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/reportsController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const { reportFilterValidator, exportValidator } = require('../validators/reportsValidators');

router.use(authenticate);

const FINANCE_ROLES = ['super_admin', 'admin', 'accountant'];

// Shared Filter Lookups
router.get('/lookups', ctrl.getReportLookups);

// Executive Overview & All Sensitive Financial Statements (restricted from staff)
router.get('/overview', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getOverview);
router.get('/financial/profit-loss', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getProfitAndLoss);
router.get('/financial/balance-sheet', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getBalanceSheet);
router.get('/financial/cash-flow', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getCashFlow);
router.get('/financial/trial-balance', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getTrialBalance);
router.get('/financial/general-ledger', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getGeneralLedger);
router.get('/financial/day-book', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getDayBook);
router.get('/financial/other', authorize(...FINANCE_ROLES), reportFilterValidator, ctrl.getOtherFinancials);

// Sales & Purchase Analytics
router.get('/sales', reportFilterValidator, ctrl.getSalesReports);
router.get('/purchase', reportFilterValidator, ctrl.getPurchaseReports);

// Respecting active filters: CSV & Excel (.xls) Export
router.get('/export', authorize(...FINANCE_ROLES), exportValidator, ctrl.exportReport);

module.exports = router;
