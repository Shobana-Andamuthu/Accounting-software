import api from './api'

/**
 * Inventory, Stock Inward/Outward, Valuation, Transfers & Adjustments Service
 */
export const getInventoryOverview = () => api.get('/inventory/overview')
export const getInventoryItems = (params = {}) => api.get('/inventory/items', { params })
export const updateOpeningStock = (data) => api.post('/inventory/opening-stock', data)
export const getStockMovements = (params = {}) => api.get('/inventory/movements', { params })
export const getStockAdjustments = () => api.get('/inventory/adjustments')
export const createStockAdjustment = (data) => api.post('/inventory/adjustments', data)
export const getStockTransfers = () => api.get('/inventory/transfers')
export const createStockTransfer = (data) => api.post('/inventory/transfers', data)
export const getValuationReport = () => api.get('/inventory/valuation')

const inventoryService = {
  getInventoryOverview,
  getInventoryItems,
  updateOpeningStock,
  getStockMovements,
  getStockAdjustments,
  createStockAdjustment,
  getStockTransfers,
  createStockTransfer,
  getValuationReport,
}

export default inventoryService
