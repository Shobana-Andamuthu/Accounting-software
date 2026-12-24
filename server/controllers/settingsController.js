const { successResponse } = require('../utils/response');
const settingsService = require('../services/settingsService');

const getCompanyIdFromReq = (req) =>
  req.query.companyId || req.body?.companyId || req.headers['x-company-id'] || null;

const getContext = async (req, res, next) => {
  try {
    const data = await settingsService.getErpSettingsContext(getCompanyIdFromReq(req), req.user);
    return successResponse(res, 200, 'ERP settings context retrieved.', data);
  } catch (error) {
    next(error);
  }
};

const getCompany = async (req, res, next) => {
  try {
    const data = await settingsService.getCompanySettings(getCompanyIdFromReq(req));
    return successResponse(res, 200, 'Company settings retrieved successfully.', data);
  } catch (error) {
    next(error);
  }
};

const putCompany = async (req, res, next) => {
  try {
    const company = await settingsService.updateCompanySettings(getCompanyIdFromReq(req), req.body, req.user);
    return successResponse(res, 200, 'Company settings updated successfully.', { company });
  } catch (error) {
    next(error);
  }
};

const putCompanyAddress = async (req, res, next) => {
  try {
    const company = await settingsService.updateCompanySettings(getCompanyIdFromReq(req), req.body, req.user);
    return successResponse(res, 200, 'Company addresses updated successfully.', { company });
  } catch (error) {
    next(error);
  }
};

const putCompanyConfiguration = async (req, res, next) => {
  try {
    const company = await settingsService.updateCompanySettings(getCompanyIdFromReq(req), req.body, req.user);
    return successResponse(res, 200, 'Company configuration updated successfully.', { company });
  } catch (error) {
    next(error);
  }
};

const postCompanyLogo = async (req, res, next) => {
  try {
    const company = await settingsService.uploadCompanyLogo(getCompanyIdFromReq(req), req.body, req.user);
    return successResponse(res, 200, 'Company logo uploaded successfully.', { company });
  } catch (error) {
    next(error);
  }
};

const deleteCompanyLogo = async (req, res, next) => {
  try {
    const company = await settingsService.removeCompanyLogo(getCompanyIdFromReq(req), req.user);
    return successResponse(res, 200, 'Company logo removed.', { company });
  } catch (error) {
    next(error);
  }
};

// ── Financial Years ───────────────────────────────────────────────────────────

const getFinancialYears = async (req, res, next) => {
  try {
    const data = await settingsService.listFinancialYears(getCompanyIdFromReq(req), req.user);
    return successResponse(res, 200, 'Financial years retrieved successfully.', data);
  } catch (error) {
    next(error);
  }
};

const getCurrentFinancialYear = async (req, res, next) => {
  try {
    const data = await settingsService.getCurrentFinancialYear(getCompanyIdFromReq(req), req.user);
    return successResponse(res, 200, 'Current financial year retrieved.', data);
  } catch (error) {
    next(error);
  }
};

const postFinancialYear = async (req, res, next) => {
  try {
    const financialYear = await settingsService.createFinancialYear(getCompanyIdFromReq(req), req.body, req.user);
    return successResponse(res, 201, `Financial year ${financialYear.code} created.`, { financialYear });
  } catch (error) {
    next(error);
  }
};

const putFinancialYear = async (req, res, next) => {
  try {
    const financialYear = await settingsService.updateFinancialYear(req.params.id, req.body, req.user);
    return successResponse(res, 200, `Financial year ${financialYear.code} updated.`, { financialYear });
  } catch (error) {
    next(error);
  }
};

const setCurrentFinancialYear = async (req, res, next) => {
  try {
    const financialYear = await settingsService.setCurrentFinancialYear(req.params.id, req.user);
    return successResponse(res, 200, `${financialYear.code} set as current financial year.`, { financialYear });
  } catch (error) {
    next(error);
  }
};

const getFinancialYearClosePreview = async (req, res, next) => {
  try {
    const preview = await settingsService.previewFinancialYearClose(req.params.id);
    return successResponse(res, 200, 'Financial year closing checklist retrieved.', preview);
  } catch (error) {
    next(error);
  }
};

const closeFinancialYear = async (req, res, next) => {
  try {
    const financialYear = await settingsService.closeFinancialYear(req.params.id, req.body || {}, req.user);
    return successResponse(res, 200, `Financial year ${financialYear.code} closed cleanly.`, { financialYear });
  } catch (error) {
    next(error);
  }
};

const reopenFinancialYear = async (req, res, next) => {
  try {
    const financialYear = await settingsService.reopenFinancialYear(req.params.id, req.body?.reason, req.user);
    return successResponse(res, 200, `Financial year ${financialYear.code} reopened.`, { financialYear });
  } catch (error) {
    next(error);
  }
};

const getFinancialYearHistory = async (req, res, next) => {
  try {
    const history = await settingsService.getFinancialYearHistory(getCompanyIdFromReq(req));
    return successResponse(res, 200, 'Financial year history retrieved.', history);
  } catch (error) {
    next(error);
  }
};

// ── Preferences ───────────────────────────────────────────────────────────────

const getPreferences = async (req, res, next) => {
  try {
    const data = await settingsService.getPreferences(getCompanyIdFromReq(req), req.user);
    return successResponse(res, 200, 'Application preferences retrieved.', data);
  } catch (error) {
    next(error);
  }
};

const putSection = (section) => async (req, res, next) => {
  try {
    const data = await settingsService.updatePreferenceSection(section, getCompanyIdFromReq(req), req.body || {}, req.user);
    return successResponse(res, 200, `${section.charAt(0).toUpperCase() + section.slice(1)} preferences saved.`, data);
  } catch (error) {
    next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const logs = await settingsService.getSettingsAuditLogs(req.query || {});
    return successResponse(res, 200, 'Settings audit history retrieved.', { logs });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getContext,
  getCompany,
  putCompany,
  putCompanyAddress,
  putCompanyConfiguration,
  postCompanyLogo,
  deleteCompanyLogo,
  getFinancialYears,
  getCurrentFinancialYear,
  postFinancialYear,
  putFinancialYear,
  setCurrentFinancialYear,
  getFinancialYearClosePreview,
  closeFinancialYear,
  reopenFinancialYear,
  getFinancialYearHistory,
  getPreferences,
  putGeneralPreferences: putSection('general'),
  putFinancialPreferences: putSection('financial'),
  putNotificationPreferences: putSection('notifications'),
  putDisplayPreferences: putSection('display'),
  putDocumentPreferences: putSection('documents'),
  getAuditLogs,
};
