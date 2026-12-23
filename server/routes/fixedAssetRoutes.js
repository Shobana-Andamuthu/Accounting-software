const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/fixedAssetController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  idParamValidator,
  categoryValidator,
  assetCreateValidator,
  assetUpdateValidator,
  transferValidator,
  maintenanceValidator,
  attachmentUploadValidator,
  depreciationCalculateValidator,
  disposalValidator,
} = require('../validators/fixedAssetValidators');

router.use(authenticate);

const WRITE_ROLES = ['super_admin', 'admin', 'accountant', 'staff'];
const APPROVE_ROLES = ['super_admin', 'admin', 'accountant'];

// Lookups, KPIs, Reports, Audit
router.get('/lookups', ctrl.getLookups);
router.get('/kpis', ctrl.getKpis);
router.get('/reports', ctrl.getReports);
router.get('/audit-logs', ctrl.getAuditLogs);

// Asset Categories
router.get('/categories', ctrl.getCategories);
router.post('/categories', authorize(...APPROVE_ROLES), categoryValidator, ctrl.postCategory);
router.put('/categories/:id', authorize(...APPROVE_ROLES), idParamValidator, categoryValidator, ctrl.putCategory);

// Depreciation Engine & History (must be placed before /:id routes)
router.get('/depreciation', ctrl.getDepreciations);
router.post('/depreciation/calculate', authorize(...APPROVE_ROLES), depreciationCalculateValidator, ctrl.postCalculateDepreciation);
router.post('/depreciation/batch-post', authorize(...APPROVE_ROLES), ctrl.postBatchDepreciation);
router.post('/depreciation/:id/post', authorize(...APPROVE_ROLES), idParamValidator, ctrl.postApproveDepreciation);
router.post('/depreciation/:id/reverse', authorize(...APPROVE_ROLES), idParamValidator, ctrl.postReverseDepreciation);
router.get('/depreciation/schedule/:id', idParamValidator, ctrl.getAssetSchedule);

// Asset Register CRUD, Movements, Maintenance & Attachments
router.get('/', ctrl.getAssets);
router.post('/', authorize(...WRITE_ROLES), assetCreateValidator, ctrl.postAsset);
router.get('/:id', idParamValidator, ctrl.getAssetById);
router.put('/:id', authorize(...WRITE_ROLES), idParamValidator, assetUpdateValidator, ctrl.putAsset);
router.post('/:id/transfer', authorize(...WRITE_ROLES), idParamValidator, transferValidator, ctrl.postTransfer);
router.post('/:id/maintenance', authorize(...WRITE_ROLES), idParamValidator, maintenanceValidator, ctrl.postMaintenance);
router.post('/:id/attachments', authorize(...WRITE_ROLES), idParamValidator, attachmentUploadValidator, ctrl.postAttachment);
router.get('/:id/attachments/:fileId', idParamValidator, ctrl.getAttachment);

// Asset Disposal
router.post('/:id/dispose', authorize(...APPROVE_ROLES), idParamValidator, disposalValidator, ctrl.postDisposeAsset);

module.exports = router;
