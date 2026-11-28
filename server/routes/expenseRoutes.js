const express = require('express');
const router = express.Router();

const {
  getExpenses,
  getExpenseOverview,
  getCategories,
  createCategory,
  createExpense,
  updateExpense,
  deleteExpense,
} = require('../controllers/expenseController');

const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// Overview metrics & stats
router.get('/overview', getExpenseOverview);

// Categories
router.get('/categories', getCategories);
router.post('/categories', createCategory);

// Expenses CRUD
router.get('/', getExpenses);
router.post('/', createExpense);
router.put('/:id', updateExpense);
router.delete('/:id', deleteExpense);

module.exports = router;
