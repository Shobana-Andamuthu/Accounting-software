import api from './api'

const inventoryService = {
  getLookups: () => api.get('/inventory/lookups'),
  syncModuleInventory: () => api.post('/inventory/sync'),
  getAuditLogs: () => api.get('/inventory/audit-logs'),

  // Stock Overview, Valuation & Movements
  getStock: (params) => api.get('/inventory/stock', { params }),
  getMovements: (params) => api.get('/inventory/movements', { params }),
  createStockEntry: (data) => api.post('/inventory/stock-entries', data),
  updateStockThresholds: (data) => api.patch('/inventory/stock-thresholds', data),

  // Warehouses
  getWarehouses: (params) => api.get('/inventory/warehouses', { params }),
  getWarehouseStockReport: (id) => api.get(`/inventory/warehouses/${id}/stock`),
  createWarehouse: (data) => api.post('/inventory/warehouses', data),
  updateWarehouse: (id, data) => api.put(`/inventory/warehouses/${id}`, data),
  deleteWarehouse: (id) => api.delete(`/inventory/warehouses/${id}`),

  // Stock Transfers
  getTransfers: (params) => api.get('/inventory/transfers', { params }),
  createTransfer: (data) => api.post('/inventory/transfers', data),
  updateTransfer: (id, data) => api.put(`/inventory/transfers/${id}`, data),
  deleteTransfer: (id) => api.delete(`/inventory/transfers/${id}`),
  updateTransferStatus: (id, data) => api.patch(`/inventory/transfers/${id}/status`, data),
  receiveTransfer: (id, data) => api.post(`/inventory/transfers/${id}/receive`, data),

  // Stock Adjustments
  getAdjustments: (params) => api.get('/inventory/adjustments', { params }),
  createAdjustment: (data) => api.post('/inventory/adjustments', data),
  updateAdjustment: (id, data) => api.put(`/inventory/adjustments/${id}`, data),
  approveAdjustment: (id, data = {}) => api.patch(`/inventory/adjustments/${id}/approve`, data),
  postAdjustment: (id) => api.post(`/inventory/adjustments/${id}/post`),
  rejectAdjustment: (id, data = {}) => api.patch(`/inventory/adjustments/${id}/reject`, data),
  deleteAdjustment: (id) => api.delete(`/inventory/adjustments/${id}`),
}

export default inventoryService

