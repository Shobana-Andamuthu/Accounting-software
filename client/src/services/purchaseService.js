import api from './api'

const purchaseService = {
  getLookups: () => api.get('/purchase/lookups'),

  // Purchase Requisitions
  getRequisitions: (params = {}) => api.get('/purchase/requisitions', { params }),
  getRequisitionById: (id) => api.get(`/purchase/requisitions/${id}`),
  createRequisition: (data) => api.post('/purchase/requisitions', data),
  updateRequisition: (id, data) => api.put(`/purchase/requisitions/${id}`, data),
  updateRequisitionStatus: (id, status) => api.patch(`/purchase/requisitions/${id}/status`, { status }),
  deleteRequisition: (id) => api.delete(`/purchase/requisitions/${id}`),
  convertRequisitionToRfq: (id, data = {}) => api.post(`/purchase/requisitions/${id}/convert-to-rfq`, data),

  // RFQ & Supplier Quotation Comparison
  getRfqs: (params = {}) => api.get('/purchase/rfqs', { params }),
  getRfqById: (id) => api.get(`/purchase/rfqs/${id}`),
  createRfq: (data) => api.post('/purchase/rfqs', data),
  updateRfq: (id, data) => api.put(`/purchase/rfqs/${id}`, data),
  deleteRfq: (id) => api.delete(`/purchase/rfqs/${id}`),
  sendRfq: (id) => api.patch(`/purchase/rfqs/${id}/send`),
  addSupplierQuote: (id, data) => api.post(`/purchase/rfqs/${id}/quotations`, data),
  selectWinningQuote: (id, quoteId) => api.patch(`/purchase/rfqs/${id}/select-quote/${quoteId}`),
  convertRfqToPo: (id) => api.post(`/purchase/rfqs/${id}/convert-to-po`),

  // Purchase Orders
  getOrders: (params = {}) => api.get('/purchase/orders', { params }),
  getOrderById: (id) => api.get(`/purchase/orders/${id}`),
  createOrder: (data) => api.post('/purchase/orders', data),
  updateOrder: (id, data) => api.put(`/purchase/orders/${id}`, data),
  updateOrderStatus: (id, status) => api.patch(`/purchase/orders/${id}/status`, { status }),
  deleteOrder: (id) => api.delete(`/purchase/orders/${id}`),

  // GRN (Goods Receipt Note)
  getGrns: (params = {}) => api.get('/purchase/grns', { params }),
  getGrnById: (id) => api.get(`/purchase/grns/${id}`),
  createGrn: (data) => api.post('/purchase/grns', data),
  confirmGrn: (id) => api.patch(`/purchase/grns/${id}/confirm`),
  deleteGrn: (id) => api.delete(`/purchase/grns/${id}`),
  convertGrnToBill: (id, data = {}) => api.post(`/purchase/grns/${id}/convert-to-bill`, data),

  // Purchase Bills & Supplier Payments
  getBills: (params = {}) => api.get('/purchase/bills', { params }),
  getBillById: (id) => api.get(`/purchase/bills/${id}`),
  createBill: (data) => api.post('/purchase/bills', data),
  updateBill: (id, data) => api.put(`/purchase/bills/${id}`, data),
  deleteBill: (id) => api.delete(`/purchase/bills/${id}`),
  recordBillPayment: (id, data) => api.post(`/purchase/bills/${id}/payments`, data),

  // Purchase Returns / Debit Notes
  getReturns: (params = {}) => api.get('/purchase/returns', { params }),
  createReturn: (data) => api.post('/purchase/returns', data),
  deleteReturn: (id) => api.delete(`/purchase/returns/${id}`),
}

export default purchaseService
