const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/budgetCostingController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  idParamValidator,
  costCentreCreateValidator,
  costCentreUpdateValidator,
  budgetCreateValidator,
  budgetUpdateValidator,
  rejectBudgetValidator,
  reviseBudgetValidator,
} = require('../validators/budgetCostingValidators');

router.use(authenticate);

// Roles: staff has read-only; finance/admin can manage drafts & cost centres; admin/super_admin approve/revise/close budgets
const FINANCE_WRITE_ROLES = ['super_admin', 'admin', 'accountant'];
const APPROVE_ROLES = ['super_admin', 'admin'];

// Lookups, Cost Analysis & Audit
router.get('/lookups', ctrl.getLookups);
router.get('/cost-analysis', ctrl.getCostAnalysis);
router.get('/audit-logs', ctrl.getAuditLogs);

// Cost Centres
router.get('/cost-centres', ctrl.getCostCentres);
router.get('/cost-centres/:id', idParamValidator, ctrl.getCostCentreDetail);
router.post('/cost-centres', authorize(...FINANCE_WRITE_ROLES), costCentreCreateValidator, ctrl.postCostCentre);
router.put('/cost-centres/:id', authorize(...FINANCE_WRITE_ROLES), idParamValidator, costCentreUpdateValidator, ctrl.putCostCentre);
router.delete('/cost-centres/:id', authorize(...APPROVE_ROLES), idParamValidator, ctrl.deleteCostCentre);

// Budgets & Approval Workflow
router.get('/budgets', ctrl.getBudgets);
router.get('/budgets/:id', idParamValidator, ctrl.getBudgetById);
router.post('/budgets', authorize(...FINANCE_WRITE_ROLES), budgetCreateValidator, ctrl.postBudget);
router.put('/budgets/:id', authorize(...FINANCE_WRITE_ROLES), idParamValidator, budgetUpdateValidator, ctrl.putBudget);
router.delete('/budgets/:id', authorize(...FINANCE_WRITE_ROLES), idParamValidator, ctrl.deleteBudget);

router.post('/budgets/:id/submit', authorize(...FINANCE_WRITE_ROLES), idParamValidator, ctrl.postSubmitBudget);
router.post('/budgets/:id/approve', authorize(...APPROVE_ROLES), idParamValidator, ctrl.postApproveBudget);
router.post('/budgets/:id/reject', authorize(...APPROVE_ROLES), idParamValidator, rejectBudgetValidator, ctrl.postRejectBudget);
router.post('/budgets/:id/activate', authorize(...APPROVE_ROLES), idParamValidator, ctrl.postActivateBudget);
router.post('/budgets/:id/close', authorize(...APPROVE_ROLES), idParamValidator, ctrl.postCloseBudget);
router.post('/budgets/:id/revise', authorize(...APPROVE_ROLES), idParamValidator, reviseBudgetValidator, ctrl.postReviseBudget);

module.exports = router;
