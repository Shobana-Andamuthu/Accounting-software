import api from './api'

const userRoleService = {
  // Users
  listUsers: (params) => api.get('/users', { params }),
  getUser: (id) => api.get(`/users/${id}`),
  getUserActivity: (id, params) => api.get(`/users/${id}/activity`, { params }),
  createUser: (data) => api.post('/users', data),
  inviteUser: (data) => api.post('/users/invite', data),
  resendInvite: (id) => api.post(`/users/${id}/resend-invite`),
  updateUser: (id, data) => api.put(`/users/${id}`, data),
  assignUserRole: (id, data) => api.patch(`/users/${id}/role`, data),
  changeUserStatus: (id, status) => api.patch(`/users/${id}/status`, { status }),

  // Roles & Permissions
  getCatalog: () => api.get('/roles/catalog'),
  getMyEffectivePermissions: () => api.get('/roles/effective/me'),
  validateAccess: (data) => api.post('/roles/validate-access', data),
  getSecurityAuditLogs: (params) => api.get('/roles/audit-logs', { params }),
  listRoles: (params) => api.get('/roles', { params }),
  getRole: (id) => api.get(`/roles/${id}`),
  createRole: (data) => api.post('/roles', data),
  updateRole: (id, data) => api.put(`/roles/${id}`, data),
  updateRolePermissions: (id, permissionKeys) =>
    api.put(`/roles/${id}/permissions`, { permissionKeys }),
  toggleRoleStatus: (id, isActive) => api.patch(`/roles/${id}/status`, { isActive }),
  deleteRole: (id, reassignToRoleId) =>
    api.delete(`/roles/${id}`, {
      params: reassignToRoleId ? { reassignToRoleId } : undefined,
    }),

  // Public Invitation Onboarding
  verifyInviteToken: (token) => api.get(`/auth/invite/${encodeURIComponent(token)}`),
  acceptInvite: (token, password) => api.post('/auth/accept-invite', { token, password }),
}

export default userRoleService
