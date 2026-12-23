import api from './api'

const bankingService = {
  getLookups: () => api.get('/banking/lookups'),
  syncTransactions: () => api.post('/banking/sync-transactions'),
  getAuditLogs: () => api.get('/banking/audit-logs'),

  // Bank Accounts
  getAccounts: (params) => api.get('/banking/accounts', { params }),
  createAccount: (data) => api.post('/banking/accounts', data),
  updateAccount: (id, data) => api.put(`/banking/accounts/${id}`, data),
  deleteAccount: (id) => api.delete(`/banking/accounts/${id}`),

  // Bank Transactions
  getTransactions: (params) => api.get('/banking/transactions', { params }),
  createTransaction: (data) => api.post('/banking/transactions', data),
  reverseTransaction: (id, data = {}) => api.post(`/banking/transactions/${id}/reverse`, data),

  // Bank Reconciliation
  getReconciliations: (params) => api.get('/banking/reconciliations', { params }),
  getReconciliationById: (id) => api.get(`/banking/reconciliations/${id}`),
  importCsvStatement: (data) => api.post('/banking/reconciliations/import-csv', data),
  manualMatchLine: (recId, data) => api.post(`/banking/reconciliations/${recId}/match`, data),
  unmatchLine: (recId, data) => api.post(`/banking/reconciliations/${recId}/unmatch`, data),
  createAdjustmentFromLine: (recId, data) => api.post(`/banking/reconciliations/${recId}/create-adjustment`, data),
  completeReconciliation: (recId) => api.post(`/banking/reconciliations/${recId}/complete`),
  deleteReconciliation: (recId) => api.delete(`/banking/reconciliations/${recId}`),
}

export default bankingService

