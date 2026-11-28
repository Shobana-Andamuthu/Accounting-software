const express = require('express');
const router = express.Router();

const {
  getBankingOverview,
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  getTransactions,
  createTransaction,
  deleteTransaction,
  reconcileAccount,
} = require('../controllers/bankingController');

const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// Overview metrics & stats
router.get('/overview', getBankingOverview);

// Accounts CRUD
router.get('/accounts', getAccounts);
router.post('/accounts', createAccount);
router.put('/accounts/:id', updateAccount);
router.delete('/accounts/:id', deleteAccount);

// Transactions CRUD
router.get('/transactions', getTransactions);
router.post('/transactions', createTransaction);
router.delete('/transactions/:id', deleteTransaction);

// Bank Reconciliation (BRS)
router.post('/reconcile', reconcileAccount);

module.exports = router;
