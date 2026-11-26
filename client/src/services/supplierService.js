import api from './api'

/**
 * Supplier & Vendor Ledger Service
 * Handles vendor details, GSTIN, payment terms, opening balance, and party ledger statement.
 */
export const getSuppliers = (params = {}) => api.get('/suppliers', { params })
export const getSupplierById = (id) => api.get(`/suppliers/${id}`)
export const createSupplier = (data) => api.post('/suppliers', data)
export const updateSupplier = (id, data) => api.patch(`/suppliers/${id}`, data)
export const deleteSupplier = (id) => api.delete(`/suppliers/${id}`)

// Ledger endpoints
export const getSupplierLedger = (id, params = {}) => api.get(`/suppliers/${id}/ledger`, { params })
export const addSupplierLedgerEntry = (id, data) => api.post(`/suppliers/${id}/ledger`, data)

const supplierService = {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierLedger,
  addSupplierLedgerEntry,
}

export default supplierService
