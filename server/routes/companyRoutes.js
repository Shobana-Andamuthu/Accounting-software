const express = require('express');
const router = express.Router();
const { getCompany, updateCompany } = require('../controllers/companyController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

// Require authentication for all company endpoints
router.use(authenticate);

// GET /api/company
router.get('/', getCompany);

// PUT /api/company
router.put('/', updateCompany);

// PATCH /api/company (Alternative route)
router.patch('/', updateCompany);

module.exports = router;
