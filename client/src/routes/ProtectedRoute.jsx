import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoadingPage from '../pages/LoadingPage'

/**
 * ProtectedRoute – guards authenticated routes.
 *
 * Props:
 *   children  – rendered content (or omit to use <Outlet>)
 *   roles     – optional array of allowed roles, e.g. ['admin', 'super_admin']
 */
const ProtectedRoute = ({ children, roles }) => {
  const { isLoading, isAuthenticated, user } = useAuth()

  if (isLoading) return <LoadingPage />

  if (!isAuthenticated) return <Navigate to="/login" replace />

  if (roles && roles.length > 0 && !roles.includes(user?.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return children ?? <Outlet />
}

export default ProtectedRoute
