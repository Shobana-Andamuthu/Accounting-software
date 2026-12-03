import api from './api'

const mastersService = {
  getLookups: () => api.get('/masters/lookups'),

  // Company Management
  getCompanies: (params = {}) => api.get('/masters/companies', { params }),
  getCompanyById: (id) => api.get(`/masters/companies/${id}`),
  createCompany: (data) => api.post('/masters/companies', data),
  updateCompany: (id, data) => api.put(`/masters/companies/${id}`, data),
  deleteCompany: (id) => api.delete(`/masters/companies/${id}`),

  // Chart of Accounts
  getAccounts: (params = {}) => api.get('/masters/accounts', { params }),
  getAccountById: (id) => api.get(`/masters/accounts/${id}`),
  createAccount: (data) => api.post('/masters/accounts', data),
  updateAccount: (id, data) => api.put(`/masters/accounts/${id}`, data),
  deleteAccount: (id) => api.delete(`/masters/accounts/${id}`),
  seedDefaultAccounts: () => api.post('/masters/accounts/seed-defaults'),

  // Supplier Management
  getSuppliers: (params = {}) => api.get('/masters/suppliers', { params }),
  getSupplierById: (id) => api.get(`/masters/suppliers/${id}`),
  createSupplier: (data) => api.post('/masters/suppliers', data),
  updateSupplier: (id, data) => api.put(`/masters/suppliers/${id}`, data),
  deleteSupplier: (id) => api.delete(`/masters/suppliers/${id}`),

  // Product Management
  getProducts: (params = {}) => api.get('/masters/products', { params }),
  getProductById: (id) => api.get(`/masters/products/${id}`),
  createProduct: (data) => api.post('/masters/products', data),
  updateProduct: (id, data) => api.put(`/masters/products/${id}`, data),
  deleteProduct: (id) => api.delete(`/masters/products/${id}`),

  // Tax Management
  getTaxes: (params = {}) => api.get('/masters/taxes', { params }),
  getTaxById: (id) => api.get(`/masters/taxes/${id}`),
  createTax: (data) => api.post('/masters/taxes', data),
  updateTax: (id, data) => api.put(`/masters/taxes/${id}`, data),
  deleteTax: (id) => api.delete(`/masters/taxes/${id}`),

  // Banking Management
  getBanks: (params = {}) => api.get('/masters/banks', { params }),
  getBankById: (id) => api.get(`/masters/banks/${id}`),
  createBank: (data) => api.post('/masters/banks', data),
  updateBank: (id, data) => api.put(`/masters/banks/${id}`, data),
  deleteBank: (id) => api.delete(`/masters/banks/${id}`),
}

export default mastersService
