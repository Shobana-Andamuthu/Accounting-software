import api from './api'

/**
 * Sales, Quotations, Customer Receipts & Credit Notes Service
 */
export const getSales = (params = {}) => api.get('/sales', { params })
export const getSaleById = (id) => api.get(`/sales/${id}`)
export const createSale = (data) => api.post('/sales', data)
export const convertQuotationToInvoice = (id) => api.post(`/sales/convert-quotation/${id}`)
export const createCreditNote = (data) => api.post('/sales/credit-note', data)
export const recordCustomerPayment = (data) => api.post('/sales/payment', data)
export const getCustomerPayments = (params = {}) => api.get('/sales/payments', { params })
export const deleteSale = (id) => api.delete(`/sales/${id}`)

const saleService = {
  getSales,
  getSaleById,
  createSale,
  convertQuotationToInvoice,
  createCreditNote,
  recordCustomerPayment,
  getCustomerPayments,
  deleteSale,
}

export default saleService
