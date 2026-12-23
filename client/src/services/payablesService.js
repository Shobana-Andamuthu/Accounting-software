import api from './api'

const payablesService = {
  getLookups: () => api.get('/payables/lookups'),
  getAuditLogs: () => api.get('/payables/audit-logs'),

  // Supplier Outstanding
  getOutstanding: (params) => api.get('/payables/outstanding', { params }),
  getSupplierHistory: (supplierId) => api.get(`/payables/suppliers/${supplierId}/history`),

  // Due Payments & Payment Vouchers
  getDuePayments: (params) => api.get('/payables/due-payments', { params }),
  getPaymentVouchers: (params) => api.get('/payables/payments', { params }),
  getPaymentVoucherById: (id) => api.get(`/payables/payments/${id}`),
  createPayment: (data) => api.post('/payables/payments', data),
  reversePayment: (id, data = {}) => api.post(`/payables/payments/${id}/reverse`, data),

  // Follow-ups & Reminders
  getFollowUps: (params) => api.get('/payables/followups', { params }),
  createFollowUp: (data) => api.post('/payables/followups', data),
  updateFollowUp: (id, data) => api.put(`/payables/followups/${id}`, data),
  sendReminder: (id) => api.patch(`/payables/followups/${id}/remind`),
  deleteFollowUp: (id) => api.delete(`/payables/followups/${id}`),
}

export default payablesService
