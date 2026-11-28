import api from './api'

/**
 * Cash & Bank Accounts, Receipts, Payments, Contra Transfers & BRS Reconciliation Service
 */
export const getBankingOverview = () => api.get('/banking/overview')

export const getAccounts = (params = {}) => api.get('/banking/accounts', { params })

export const createAccount = (data) => api.post('/banking/accounts', data)

export const updateAccount = (id, data) => api.put(`/banking/accounts/${id}`, data)

export const deleteAccount = (id) => api.delete(`/banking/accounts/${id}`)

export const getTransactions = (params = {}) => api.get('/banking/transactions', { params })

export const createTransaction = (data) => api.post('/banking/transactions', data)

export const deleteTransaction = (id) => api.delete(`/banking/transactions/${id}`)

export const reconcileAccount = (data) => api.post('/banking/reconcile', data)

const bankingService = {
  getBankingOverview,
  getAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  getTransactions,
  createTransaction,
  deleteTransaction,
  reconcileAccount,
}

export default bankingService
