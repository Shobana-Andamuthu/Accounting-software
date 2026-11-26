import api from './api'

/**
 * Product & Service Service
 * Handles CRUD operations, search, category filtering, and inventory tracking.
 */
export const getProducts = (params) => api.get('/products', { params })

export const getProductById = (id) => api.get(`/products/${id}`)

export const createProduct = (productData) => api.post('/products', productData)

export const updateProduct = (id, productData) => api.put(`/products/${id}`, productData)

export const deleteProduct = (id) => api.delete(`/products/${id}`)

const productService = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
}

export default productService
