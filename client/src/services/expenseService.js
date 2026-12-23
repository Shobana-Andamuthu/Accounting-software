import api from './api'

const expenseService = {
  getLookups: () => api.get('/expenses/lookups'),
  getKpis: () => api.get('/expenses/kpis'),
  getAuditLogs: () => api.get('/expenses/audit-logs'),
  getReports: (params) => api.get('/expenses/reports', { params }),

  // Categories
  getCategories: () => api.get('/expenses/categories'),
  createCategory: (data) => api.post('/expenses/categories', data),
  updateCategory: (id, data) => api.put(`/expenses/categories/${id}`, data),

  // Expenses & Reimbursements
  getExpenses: (params) => api.get('/expenses', { params }),
  getExpenseById: (id) => api.get(`/expenses/${id}`),
  createExpense: (data) => api.post('/expenses', data),
  updateExpense: (id, data) => api.put(`/expenses/${id}`, data),

  // Receipt Attachments
  uploadReceipt: (id, data) => api.post(`/expenses/${id}/attachments`, data),
  fetchReceiptBlob: (id, fileId) => api.get(`/expenses/${id}/attachments/${fileId}`, { responseType: 'blob' }),

  // Approval & Payment Workflow
  submitForApproval: (id) => api.post(`/expenses/${id}/submit`),
  approveExpense: (id, data = {}) => api.post(`/expenses/${id}/approve`, data),
  rejectExpense: (id, data) => api.post(`/expenses/${id}/reject`, data),
  payExpense: (id, data) => api.post(`/expenses/${id}/pay`, data),
  reversePayment: (id, paymentId, data = {}) => api.post(`/expenses/${id}/payments/${paymentId}/reverse`, data),
  cancelExpense: (id, data = {}) => api.post(`/expenses/${id}/cancel`, data),
}

export default expenseService
