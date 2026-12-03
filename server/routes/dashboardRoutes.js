const express = require('express');
const router = express.Router();

const {
  getDashboardOverview,
  getFinancialSummary,
  getDashboardAlerts,
  acknowledgeAlert,
  reopenAlert,
  acknowledgeAllAlerts,
} = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// GET /api/dashboard (Overview summary)
router.get('/', getDashboardOverview);
router.get('/overview', getDashboardOverview);

// GET /api/dashboard/financial-summary
router.get('/financial-summary', getFinancialSummary);

// Alerts endpoints
router.get('/alerts', getDashboardAlerts);
router.post('/alerts/acknowledge-all', acknowledgeAllAlerts);
router.patch('/alerts/:alertKey/acknowledge', acknowledgeAlert);
router.patch('/alerts/:alertKey/reopen', reopenAlert);

module.exports = router;
