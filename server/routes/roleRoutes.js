const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/roleController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  idParamValidator,
  createRoleValidator,
  updatePermissionsValidator,
} = require('../validators/userRoleValidators');

router.use(authenticate);

// Current user's effective permissions & access validation (any authenticated user)
router.get('/catalog', ctrl.getCatalog);
router.get('/effective/me', ctrl.getEffectivePermissions);
router.post('/validate-access', ctrl.validateAccess);

// Audit logs & Role management (Admin / Super Admin only)
router.get('/audit-logs', authorize('super_admin', 'admin'), ctrl.getRbacAuditLogs);
router.get('/', authorize('super_admin', 'admin', 'hr_manager'), ctrl.getRoles);
router.get('/:id', authorize('super_admin', 'admin', 'hr_manager'), idParamValidator, ctrl.getRoleById);
router.post('/', authorize('super_admin', 'admin'), createRoleValidator, ctrl.postRole);
router.put('/:id', authorize('super_admin', 'admin'), idParamValidator, ctrl.putRole);
router.put('/:id/permissions', authorize('super_admin', 'admin'), idParamValidator, updatePermissionsValidator, ctrl.putRolePermissions);
router.patch('/:id/status', authorize('super_admin', 'admin'), idParamValidator, ctrl.patchRoleStatus);
router.delete('/:id', authorize('super_admin', 'admin'), idParamValidator, ctrl.removeRole);

module.exports = router;
