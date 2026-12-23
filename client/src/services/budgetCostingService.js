import api from './api'

const budgetCostingService = {
  getLookups: () => api.get('/budgeting/lookups'),
  getCostAnalysis: (params) => api.get('/budgeting/cost-analysis', { params }),
  getAuditLogs: (params) => api.get('/budgeting/audit-logs', { params }),

  // Cost Centres
  getCostCentres: (params) => api.get('/budgeting/cost-centres', { params }),
  getCostCentreById: (id) => api.get(`/budgeting/cost-centres/${id}`),
  createCostCentre: (data) => api.post('/budgeting/cost-centres', data),
  updateCostCentre: (id, data) => api.put(`/budgeting/cost-centres/${id}`, data),
  deleteCostCentre: (id, mode = 'delete') =>
    api.delete(`/budgeting/cost-centres/${id}`, { params: { mode } }),

  // Budgets & Workflow
  getBudgets: (params) => api.get('/budgeting/budgets', { params }),
  getBudgetById: (id) => api.get(`/budgeting/budgets/${id}`),
  createBudget: (data) => api.post('/budgeting/budgets', data),
  updateBudget: (id, data) => api.put(`/budgeting/budgets/${id}`, data),
  deleteBudget: (id) => api.delete(`/budgeting/budgets/${id}`),

  submitBudget: (id) => api.post(`/budgeting/budgets/${id}/submit`),
  approveBudget: (id, data = {}) => api.post(`/budgeting/budgets/${id}/approve`, data),
  rejectBudget: (id, data) => api.post(`/budgeting/budgets/${id}/reject`, data),
  activateBudget: (id) => api.post(`/budgeting/budgets/${id}/activate`),
  closeBudget: (id) => api.post(`/budgeting/budgets/${id}/close`),
  reviseBudget: (id, data) => api.post(`/budgeting/budgets/${id}/revise`, data),
}

export default budgetCostingService
