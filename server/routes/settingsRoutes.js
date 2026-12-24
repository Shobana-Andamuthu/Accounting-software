const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/settingsController');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorize');
const {
  idParamValidator,
  companySettingsValidator,
  logoUploadValidator,
  createFinancialYearValidator,
  updateFinancialYearValidator,
  reopenFinancialYearValidator,
} = require('../validators/settingsValidators');

router.use(authenticate);

const ADMIN_ROLES = ['super_admin', 'admin'];
const FINANCE_AND_ADMIN = ['super_admin', 'admin', 'finance_manager', 'accountant'];

// ERP-wide active company + current FY + display/format context (all authenticated users)
router.get('/context', ctrl.getContext);

// Company Settings
router.get('/company', ctrl.getCompany);
router.put('/company', authorize(...ADMIN_ROLES), companySettingsValidator, ctrl.putCompany);
router.put('/company/address', authorize(...ADMIN_ROLES), ctrl.putCompanyAddress);
router.put('/company/configuration', authorize(...ADMIN_ROLES), ctrl.putCompanyConfiguration);
router.post('/company/logo', authorize(...ADMIN_ROLES), logoUploadValidator, ctrl.postCompanyLogo);
router.delete('/company/logo', authorize(...ADMIN_ROLES), ctrl.deleteCompanyLogo);

// Financial Years
router.get('/financial-years', ctrl.getFinancialYears);
router.get('/financial-years/current', ctrl.getCurrentFinancialYear);
router.get('/financial-years/history', authorize(...FINANCE_AND_ADMIN), ctrl.getFinancialYearHistory);
router.post('/financial-years', authorize(...ADMIN_ROLES), createFinancialYearValidator, ctrl.postFinancialYear);
router.put('/financial-years/:id', authorize(...ADMIN_ROLES), idParamValidator, updateFinancialYearValidator, ctrl.putFinancialYear);
router.post('/financial-years/:id/set-current', authorize(...ADMIN_ROLES), idParamValidator, ctrl.setCurrentFinancialYear);
router.get('/financial-years/:id/close-preview', authorize(...FINANCE_AND_ADMIN), idParamValidator, ctrl.getFinancialYearClosePreview);
router.post('/financial-years/:id/close', authorize(...ADMIN_ROLES), idParamValidator, ctrl.closeFinancialYear);
router.post('/financial-years/:id/reopen', authorize(...ADMIN_ROLES), idParamValidator, reopenFinancialYearValidator, ctrl.reopenFinancialYear);

// Application Preferences
router.get('/preferences', ctrl.getPreferences);
router.put('/preferences/general', authorize(...ADMIN_ROLES, 'accountant', 'finance_manager'), ctrl.putGeneralPreferences);
router.put('/preferences/financial', authorize(...ADMIN_ROLES), ctrl.putFinancialPreferences);
router.put('/preferences/notifications', authorize(...ADMIN_ROLES, 'accountant', 'finance_manager'), ctrl.putNotificationPreferences);
router.put('/preferences/display', ctrl.putDisplayPreferences);
router.put('/preferences/documents', authorize(...ADMIN_ROLES), ctrl.putDocumentPreferences);

// Audit Logs
router.get('/audit-logs', authorize(...FINANCE_AND_ADMIN), ctrl.getAuditLogs);

module.exports = router;
