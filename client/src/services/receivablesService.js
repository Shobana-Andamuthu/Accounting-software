import api from './api'

const receivablesService = {
  getLookups: () => api.get('/receivables/lookups'),
  getAuditLogs: () => api.get('/receivables/audit-logs'),

  // Customer Outstanding & Invoices
  getOutstanding: (params) => api.get('/receivables/outstanding', { params }),
  getCustomerHistory: (customerId) => api.get(`/receivables/customers/${customerId}/history`),
  getInvoices: (params) => api.get('/receivables/invoices', { params }),
  getAgeing: (params) => api.get('/receivables/ageing', { params }),

  // Payment Collections
  getCollections: (params) => api.get('/receivables/collections', { params }),
  createCollection: (data) => api.post('/receivables/collections', data),
  reverseCollection: (id, data = {}) => api.post(`/receivables/collections/${id}/reverse`, data),

  // Follow-ups & Reminders
  getFollowUps: (params) => api.get('/receivables/followups', { params }),
  createFollowUp: (data) => api.post('/receivables/followups', data),
  updateFollowUp: (id, data) => api.put(`/receivables/followups/${id}`, data),
  sendReminder: (id) => api.patch(`/receivables/followups/${id}/remind`),
  deleteFollowUp: (id) => api.delete(`/receivables/followups/${id}`),
}

export default receivablesService
