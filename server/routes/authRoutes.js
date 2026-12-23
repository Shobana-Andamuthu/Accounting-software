const express = require('express');
const router = express.Router();

const {
  register,
  login,
  logout,
  refresh,
  me,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
  verifyInvitationToken,
  acceptInvitation,
} = require('../controllers/authController');

const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const { loginLimiter, forgotPasswordLimiter, registerLimiter } = require('../middleware/rateLimiter');
const {
  registerValidator,
  loginValidator,
  forgotPasswordValidator,
  resetPasswordValidator,
  updateProfileValidator,
  changePasswordValidator,
} = require('../validators/authValidators');

// POST /api/auth/register (Admin only — public registration disabled)
router.post('/register', authenticate, authorize('super_admin', 'admin'), registerLimiter, registerValidator, register);

// POST /api/auth/login
router.post('/login', loginLimiter, loginValidator, login);

// POST /api/auth/logout
router.post('/logout', authenticate, logout);

// POST /api/auth/refresh  (reads cookie directly — no authenticate middleware)
router.post('/refresh', refresh);

// GET /api/auth/me
router.get('/me', authenticate, me);

// POST /api/auth/forgot-password
router.post('/forgot-password', forgotPasswordLimiter, forgotPasswordValidator, forgotPassword);

// POST /api/auth/reset-password
router.post('/reset-password', resetPasswordValidator, resetPassword);

// PATCH /api/auth/update-profile
router.patch('/update-profile', authenticate, updateProfileValidator, updateProfile);

// PATCH /api/auth/change-password
router.patch('/change-password', authenticate, changePasswordValidator, changePassword);

// GET /api/auth/invite/:token
router.get('/invite/:token', verifyInvitationToken);

// POST /api/auth/accept-invite
router.post('/accept-invite', acceptInvitation);

module.exports = router;
