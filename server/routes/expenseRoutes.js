const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/expenseController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  categoryValidator,
  expenseCreateValidator,
  expenseUpdateValidator,
  rejectValidator,
  paymentValidator,
  receiptUploadValidator,
} = require('../validators/expenseValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];

// Lookups, KPIs, Reports, Audit
router.get('/lookups', ctrl.getExpenseLookups);
router.get('/kpis', ctrl.getExpenseKpis);
router.get('/reports', ctrl.getExpenseReports);
router.get('/audit-logs', ctrl.getExpenseAuditLogs);

// Configurable Expense Categories
router.get('/categories', ctrl.getCategories);
router.post('/categories', authorize(...APPROVE_ROLES), categoryValidator, ctrl.createCategory);
router.put('/categories/:id', authorize(...APPROVE_ROLES), categoryValidator, ctrl.updateCategory);

// Expenses, Reimbursements & Approval Actions
router.get('/', ctrl.getExpenses);
router.get('/:id', ctrl.getExpenseById);
router.post('/', authorize(...WRITE_ROLES), expenseCreateValidator, ctrl.createExpense);
router.put('/:id', authorize(...WRITE_ROLES), expenseUpdateValidator, ctrl.updateExpense);

// Receipt Upload & Preview/Download
router.post('/:id/attachments', authorize(...WRITE_ROLES), receiptUploadValidator, ctrl.uploadReceipt);
router.get('/:id/attachments/:fileId', ctrl.downloadReceipt);

// Workflow Transitions
router.post('/:id/submit', authorize(...WRITE_ROLES), ctrl.submitExpense);
router.post('/:id/approve', authorize(...APPROVE_ROLES), ctrl.approveExpense);
router.post('/:id/reject', authorize(...APPROVE_ROLES), rejectValidator, ctrl.rejectExpense);
router.post('/:id/pay', authorize(...APPROVE_ROLES), paymentValidator, ctrl.payExpense);
router.post('/:id/payments/:paymentId/reverse', authorize(...APPROVE_ROLES), ctrl.reversePayment);
router.post('/:id/cancel', authorize(...WRITE_ROLES), ctrl.cancelExpense);

module.exports = router;
