import api from './api'

/**
 * Expenses, Expense Categories, Payment Methods, Tax Treatment & Attachments API Service
 */
export const getExpenses = (params = {}) => api.get('/expenses', { params })

export const getExpenseOverview = () => api.get('/expenses/overview')

export const getCategories = () => api.get('/expenses/categories')

export const createCategory = (data) => api.post('/expenses/categories', data)

export const createExpense = (data) => api.post('/expenses', data)

export const updateExpense = (id, data) => api.put(`/expenses/${id}`, data)

export const deleteExpense = (id) => api.delete(`/expenses/${id}`)

const expenseService = {
  getExpenses,
  getExpenseOverview,
  getCategories,
  createCategory,
  createExpense,
  updateExpense,
  deleteExpense,
}

export default expenseService
