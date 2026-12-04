import api from './api'

const salesService = {
  getLookups: () => api.get('/sales/lookups'),

  // Enquiry Management
  getEnquiries: (params = {}) => api.get('/sales/enquiries', { params }),
  getEnquiryById: (id) => api.get(`/sales/enquiries/${id}`),
  createEnquiry: (data) => api.post('/sales/enquiries', data),
  updateEnquiry: (id, data) => api.put(`/sales/enquiries/${id}`, data),
  deleteEnquiry: (id) => api.delete(`/sales/enquiries/${id}`),
  convertEnquiryToQuotation: (id, data = {}) => api.post(`/sales/enquiries/${id}/convert-to-quotation`, data),

  // Quotation Management
  getQuotations: (params = {}) => api.get('/sales/quotations', { params }),
  getQuotationById: (id) => api.get(`/sales/quotations/${id}`),
  createQuotation: (data) => api.post('/sales/quotations', data),
  updateQuotation: (id, data) => api.put(`/sales/quotations/${id}`, data),
  updateQuotationStatus: (id, status) => api.patch(`/sales/quotations/${id}/status`, { status }),
  deleteQuotation: (id) => api.delete(`/sales/quotations/${id}`),
  convertQuotationToOrder: (id) => api.post(`/sales/quotations/${id}/convert-to-order`),

  // Sales Order Management
  getOrders: (params = {}) => api.get('/sales/orders', { params }),
  getOrderById: (id) => api.get(`/sales/orders/${id}`),
  createOrder: (data) => api.post('/sales/orders', data),
  updateOrder: (id, data) => api.put(`/sales/orders/${id}`, data),
  updateOrderStatus: (id, status) => api.patch(`/sales/orders/${id}/status`, { status }),
  deleteOrder: (id) => api.delete(`/sales/orders/${id}`),
  convertOrderToInvoice: (id) => api.post(`/sales/orders/${id}/convert-to-invoice`),

  // Sales Invoice & Payments Management
  getInvoices: (params = {}) => api.get('/sales/invoices', { params }),
  getInvoiceById: (id) => api.get(`/sales/invoices/${id}`),
  createInvoice: (data) => api.post('/sales/invoices', data),
  updateInvoice: (id, data) => api.put(`/sales/invoices/${id}`, data),
  issueDraftInvoice: (id) => api.patch(`/sales/invoices/${id}/issue`),
  deleteInvoice: (id) => api.delete(`/sales/invoices/${id}`),
  getInvoicePayments: (id) => api.get(`/sales/invoices/${id}/payments`),
  recordInvoicePayment: (id, data) => api.post(`/sales/invoices/${id}/payments`, data),

  // Sales Returns Management
  getReturns: (params = {}) => api.get('/sales/returns', { params }),
  getReturnById: (id) => api.get(`/sales/returns/${id}`),
  createReturn: (data) => api.post('/sales/returns', data),
  deleteReturn: (id) => api.delete(`/sales/returns/${id}`),
}

export default salesService
