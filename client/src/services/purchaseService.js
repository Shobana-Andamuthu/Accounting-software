import api from './api'

/**
 * Purchases, Supplier Payments & Debit Notes Service
 */
export const getPurchases = (params = {}) => api.get('/purchases', { params })
export const getPurchaseById = (id) => api.get(`/purchases/${id}`)
export const createPurchase = (data) => api.post('/purchases', data)
export const createDebitNote = (data) => api.post('/purchases/debit-note', data)
export const recordSupplierPayment = (data) => api.post('/purchases/payment', data)
export const getSupplierPayments = (params = {}) => api.get('/purchases/payments', { params })
export const deletePurchase = (id) => api.delete(`/purchases/${id}`)

const purchaseService = {
  getPurchases,
  getPurchaseById,
  createPurchase,
  createDebitNote,
  recordSupplierPayment,
  getSupplierPayments,
  deletePurchase,
}

export default purchaseService
