import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoadingPage from '../pages/LoadingPage'

/**
 * ProtectedRoute – guards authenticated routes via role and permission checks.
 *
 * Props:
 *   children            – rendered content (or omit to use <Outlet>)
 *   roles               – optional array of allowed roles/baseTiers
 *   requiredPermission  – optional { module, action, submodule }
 */
const ProtectedRoute = ({ children, roles, requiredPermission }) => {
  const { isLoading, isAuthenticated, user, hasPermission } = useAuth()

  if (isLoading) return <LoadingPage />

  if (!isAuthenticated) return <Navigate to="/login" replace />

  if (roles && roles.length > 0) {
    const hasRoleMatch =
      roles.includes(user?.role) || (user?.baseTier && roles.includes(user.baseTier))
    const hasPermMatch = requiredPermission
      ? hasPermission(
          requiredPermission.module,
          requiredPermission.action || 'view',
          requiredPermission.submodule || null
        )
      : false
    if (!hasRoleMatch && !hasPermMatch) {
      return <Navigate to="/unauthorized" replace />
    }
  } else if (
    requiredPermission &&
    !hasPermission(
      requiredPermission.module,
      requiredPermission.action || 'view',
      requiredPermission.submodule || null
    )
  ) {
    return <Navigate to="/unauthorized" replace />
  }

  return children ?? <Outlet />
}

export default ProtectedRoute
