import api from './api'

const dashboardService = {
  getOverview: (params = {}) => api.get('/dashboard/overview', { params }),
  getFinancialSummary: (params = {}) => api.get('/dashboard/financial-summary', { params }),
  getAlerts: (params = {}) => api.get('/dashboard/alerts', { params }),
  acknowledgeAlert: (alertKey, payload = {}) =>
    api.patch(`/dashboard/alerts/${encodeURIComponent(alertKey)}/acknowledge`, payload),
  reopenAlert: (alertKey) =>
    api.patch(`/dashboard/alerts/${encodeURIComponent(alertKey)}/reopen`),
  acknowledgeAllAlerts: () => api.post('/dashboard/alerts/acknowledge-all'),
}

export default dashboardService
