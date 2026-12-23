const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  idParamValidator,
  createUserValidator,
  inviteUserValidator,
  updateUserValidator,
} = require('../validators/userRoleValidators');

router.use(authenticate);

// User list & activity (Admin / Super Admin / HR Manager read)
router.get('/', authorize('super_admin', 'admin', 'hr_manager'), ctrl.getAllUsers);
router.get('/:id', authorize('super_admin', 'admin', 'hr_manager'), idParamValidator, ctrl.getUserById);
router.get('/:id/activity', authorize('super_admin', 'admin', 'hr_manager'), idParamValidator, ctrl.getUserActivity);

// Create, Edit, Invite, Role Assignment & Status Management (Super Admin & Admin only)
router.post('/', authorize('super_admin', 'admin'), createUserValidator, ctrl.createUser);
router.post('/invite', authorize('super_admin', 'admin'), inviteUserValidator, ctrl.inviteUser);
router.post('/:id/resend-invite', authorize('super_admin', 'admin'), idParamValidator, ctrl.resendInvite);
router.put('/:id', authorize('super_admin', 'admin'), idParamValidator, updateUserValidator, ctrl.updateUser);
router.patch('/:id/role', authorize('super_admin', 'admin'), idParamValidator, ctrl.updateUserRole);
router.patch('/:id/status', authorize('super_admin', 'admin'), idParamValidator, ctrl.updateUserStatus);

module.exports = router;
