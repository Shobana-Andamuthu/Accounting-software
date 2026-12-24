import api from './api'

const withCompany = (companyId, extraParams = {}) => ({
  ...(companyId ? { companyId } : {}),
  ...extraParams,
})

const settingsService = {
  // ERP Context (Active Company, Current FY, Preferences)
  getContext: (companyId) => api.get('/settings/context', { params: withCompany(companyId) }),

  // Company Settings
  getCompany: (companyId) => api.get('/settings/company', { params: withCompany(companyId) }),
  updateCompany: (companyId, data) => api.put('/settings/company', { ...data, companyId }),
  updateCompanyAddress: (companyId, data) => api.put('/settings/company/address', { ...data, companyId }),
  updateCompanyConfig: (companyId, data) => api.put('/settings/company/configuration', { ...data, companyId }),
  uploadLogo: (companyId, payload) => api.post('/settings/company/logo', { ...payload, companyId }),
  removeLogo: (companyId) => api.delete('/settings/company/logo', { params: withCompany(companyId) }),

  // Financial Years
  getFinancialYears: (companyId) => api.get('/settings/financial-years', { params: withCompany(companyId) }),
  getCurrentFinancialYear: (companyId) => api.get('/settings/financial-years/current', { params: withCompany(companyId) }),
  getFinancialYearHistory: (companyId) => api.get('/settings/financial-years/history', { params: withCompany(companyId) }),
  createFinancialYear: (companyId, data) => api.post('/settings/financial-years', { ...data, companyId }),
  updateFinancialYear: (id, data) => api.put(`/settings/financial-years/${id}`, data),
  setCurrentFinancialYear: (id) => api.post(`/settings/financial-years/${id}/set-current`),
  getClosePreview: (id) => api.get(`/settings/financial-years/${id}/close-preview`),
  closeFinancialYear: (id, data) => api.post(`/settings/financial-years/${id}/close`, data),
  reopenFinancialYear: (id, reason) => api.post(`/settings/financial-years/${id}/reopen`, { reason }),

  // Preferences
  getPreferences: (companyId) => api.get('/settings/preferences', { params: withCompany(companyId) }),
  updateGeneralPreferences: (companyId, data) => api.put('/settings/preferences/general', { ...data, companyId }),
  updateFinancialPreferences: (companyId, data) => api.put('/settings/preferences/financial', { ...data, companyId }),
  updateNotificationPreferences: (companyId, data) => api.put('/settings/preferences/notifications', { ...data, companyId }),
  updateDisplayPreferences: (companyId, data) => api.put('/settings/preferences/display', { ...data, companyId }),
  updateDocumentPreferences: (companyId, data) => api.put('/settings/preferences/documents', { ...data, companyId }),

  // Audit Logs
  getAuditLogs: (params) => api.get('/settings/audit-logs', { params }),
}

export default settingsService
