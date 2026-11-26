import api from './api'

export const register = (data) => api.post('/auth/register', data)

export const login = (data) => api.post('/auth/login', data)

export const logout = () => api.post('/auth/logout')

export const refreshToken = () => api.post('/auth/refresh')

export const getMe = () => api.get('/auth/me')

export const forgotPassword = (email) =>
  api.post('/auth/forgot-password', { email })

export const resetPassword = (token, newPassword) =>
  api.post('/auth/reset-password', { token, newPassword })

export const updateProfile = (data) => api.patch('/auth/update-profile', data)

export const changePassword = (currentPassword, newPassword) =>
  api.patch('/auth/change-password', { currentPassword, newPassword })

const authService = {
  register,
  login,
  logout,
  refreshToken,
  getMe,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
}

export default authService
