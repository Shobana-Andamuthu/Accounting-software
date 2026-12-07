import api from './api'

const accountingService = {
  getLookups: () => api.get('/accounting/lookups'),
  syncModulePayments: () => api.post('/accounting/sync-module-payments'),

  // Journal Entries
  getJournals: (params) => api.get('/accounting/journals', { params }),
  createJournal: (data) => api.post('/accounting/journals', data),
  updateJournal: (id, data) => api.put(`/accounting/journals/${id}`, data),
  deleteJournal: (id) => api.delete(`/accounting/journals/${id}`),

  // Payment Vouchers
  getPayments: (params) => api.get('/accounting/payments', { params }),
  createPayment: (data) => api.post('/accounting/payments', data),
  updatePayment: (id, data) => api.put(`/accounting/payments/${id}`, data),
  deletePayment: (id) => api.delete(`/accounting/payments/${id}`),

  // Receipt Vouchers
  getReceipts: (params) => api.get('/accounting/receipts', { params }),
  createReceipt: (data) => api.post('/accounting/receipts', data),
  updateReceipt: (id, data) => api.put(`/accounting/receipts/${id}`, data),
  deleteReceipt: (id) => api.delete(`/accounting/receipts/${id}`),

  // Contra Vouchers
  getContras: (params) => api.get('/accounting/contras', { params }),
  createContra: (data) => api.post('/accounting/contras', data),
  updateContra: (id, data) => api.put(`/accounting/contras/${id}`, data),
  deleteContra: (id) => api.delete(`/accounting/contras/${id}`),

  // Voucher Lifecycle & Audit
  getVoucherById: (id) => api.get(`/accounting/vouchers/${id}`),
  postVoucher: (id) => api.post(`/accounting/vouchers/${id}/post`),
  cancelVoucher: (id, data = {}) => api.post(`/accounting/vouchers/${id}/cancel`, data),
  reverseVoucher: (id, data = {}) => api.post(`/accounting/vouchers/${id}/reverse`, data),
  getAuditLogs: (params) => api.get('/accounting/audit-logs', { params }),

  // Ledger Reports
  getAccountLedger: (params) => api.get('/accounting/ledger', { params }),
  getLedgerSummary: (params) => api.get('/accounting/ledger/summary', { params }),
}

export default accountingService
