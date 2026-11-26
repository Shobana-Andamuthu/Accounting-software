const express = require('express');
const router = express.Router();
const { getDashboardSummary } = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/auth');

// All dashboard endpoints require valid authentication session
router.use(authenticate);

// GET /api/dashboard/summary
router.get('/summary', getDashboardSummary);

module.exports = router;
