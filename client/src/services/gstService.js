import api from './api'

const gstService = {
  getLookups: () => api.get('/gst/lookups'),
  getKpis: () => api.get('/gst/kpis'),
  getAuditLogs: () => api.get('/gst/audit-logs'),
  validateIdentifiers: (data) => api.post('/gst/validate-ids', data),

  // 1. GST Management & Reports
  getTransactions: (params) => api.get('/gst/transactions', { params }),
  syncTransactions: () => api.post('/gst/transactions/sync'),
  createManualEntry: (data) => api.post('/gst/transactions', data),
  classifyItc: (id, data) => api.patch(`/gst/transactions/${id}/itc`, data),
  getReports: (params) => api.get('/gst/reports', { params }),

  // 2. E-Invoice
  getEinvoices: (params) => api.get('/gst/einvoices', { params }),
  prepareEinvoice: (data) => api.post('/gst/einvoices/prepare', data),
  submitEinvoice: (id) => api.post(`/gst/einvoices/${id}/submit`),
  cancelEinvoice: (id, data = {}) => api.post(`/gst/einvoices/${id}/cancel`, data),

  // 3. E-Way Bill
  getEwayBills: (params) => api.get('/gst/ewaybills', { params }),
  prepareEwayBill: (data) => api.post('/gst/ewaybills/prepare', data),
  submitEwayBill: (id) => api.post(`/gst/ewaybills/${id}/submit`),
  extendEwayBill: (id, data) => api.post(`/gst/ewaybills/${id}/extend`, data),
  cancelEwayBill: (id, data = {}) => api.post(`/gst/ewaybills/${id}/cancel`, data),

  // 4 & 5. TDS & TCS Configurable Rules & Transactions
  getRules: (params) => api.get('/gst/rules', { params }),
  createRule: (data) => api.post('/gst/rules', data),
  updateRule: (id, data) => api.put(`/gst/rules/${id}`, data),
  deleteRule: (id) => api.delete(`/gst/rules/${id}`),

  previewTdsTcs: (data) => api.post('/gst/tds-tcs/preview', data),
  getTdsTcs: (params) => api.get('/gst/tds-tcs', { params }),
  createTdsTcs: (data) => api.post('/gst/tds-tcs', data),
  markDeposited: (id, data) => api.patch(`/gst/tds-tcs/${id}/deposit`, data),
  reverseTdsTcs: (id, data = {}) => api.post(`/gst/tds-tcs/${id}/reverse`, data),
}

export default gstService
