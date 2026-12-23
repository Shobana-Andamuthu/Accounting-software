import api from './api'

const fixedAssetService = {
  getLookups: () => api.get('/fixed-assets/lookups'),
  getKpis: () => api.get('/fixed-assets/kpis'),
  getReports: () => api.get('/fixed-assets/reports'),
  getAuditLogs: (params) => api.get('/fixed-assets/audit-logs', { params }),

  // Categories
  getCategories: () => api.get('/fixed-assets/categories'),
  createCategory: (data) => api.post('/fixed-assets/categories', data),
  updateCategory: (id, data) => api.put(`/fixed-assets/categories/${id}`, data),

  // Asset Register
  getAssets: (params) => api.get('/fixed-assets', { params }),
  getAssetById: (id) => api.get(`/fixed-assets/${id}`),
  createAsset: (data) => api.post('/fixed-assets', data),
  updateAsset: (id, data) => api.put(`/fixed-assets/${id}`, data),
  transferAsset: (id, data) => api.post(`/fixed-assets/${id}/transfer`, data),
  recordMaintenance: (id, data) => api.post(`/fixed-assets/${id}/maintenance`, data),

  // Document Attachments
  uploadAttachment: (id, data) => api.post(`/fixed-assets/${id}/attachments`, data),
  fetchAttachmentBlob: (id, fileId) =>
    api.get(`/fixed-assets/${id}/attachments/${fileId}`, { responseType: 'blob' }),

  // Depreciation Engine
  getDepreciations: (params) => api.get('/fixed-assets/depreciation', { params }),
  calculateDepreciation: (data) => api.post('/fixed-assets/depreciation/calculate', data),
  postDepreciation: (id) => api.post(`/fixed-assets/depreciation/${id}/post`),
  batchPostDepreciation: (ids) => api.post('/fixed-assets/depreciation/batch-post', { ids }),
  reverseDepreciation: (id) => api.post(`/fixed-assets/depreciation/${id}/reverse`),
  getAssetSchedule: (assetId, periodType = 'yearly') =>
    api.get(`/fixed-assets/depreciation/schedule/${assetId}`, { params: { periodType } }),

  // Asset Disposal
  disposeAsset: (id, data) => api.post(`/fixed-assets/${id}/dispose`, data),
}

export default fixedAssetService
