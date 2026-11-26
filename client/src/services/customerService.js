import api from './api'

/**
 * Customer & Ledger Service
 * Handles customers CRUD, credit limits, and Statement of Account (Ledger).
 */
export const getCustomers = (params = {}) => api.get('/customers', { params })
export const getCustomerById = (id) => api.get(`/customers/${id}`)
export const createCustomer = (data) => api.post('/customers', data)
export const updateCustomer = (id, data) => api.patch(`/customers/${id}`, data)
export const deleteCustomer = (id) => api.delete(`/customers/${id}`)

// Ledger endpoints
export const getCustomerLedger = (id, params = {}) => api.get(`/customers/${id}/ledger`, { params })
export const addCustomerLedgerEntry = (id, data) => api.post(`/customers/${id}/ledger`, data)

const customerService = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerLedger,
  addCustomerLedgerEntry,
}

export default customerService
