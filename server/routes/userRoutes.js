const express = require('express');
const router = express.Router();

const {
  getAllUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
} = require('../controllers/userController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');

// GET /api/users
router.get('/', authenticate, authorize('super_admin', 'admin'), getAllUsers);

// GET /api/users/:id
router.get('/:id', authenticate, authorize('super_admin', 'admin'), getUserById);

// PATCH /api/users/:id/role
router.patch('/:id/role', authenticate, authorize('super_admin', 'admin'), updateUserRole);

// PATCH /api/users/:id/status
router.patch('/:id/status', authenticate, authorize('super_admin', 'admin'), updateUserStatus);

module.exports = router;
