import React from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoadingPage from '../pages/LoadingPage'

/**
 * PublicRoute – for unauthenticated-only pages (login, register, etc.)
 * Redirects already-authenticated users to /dashboard.
 */
const PublicRoute = ({ children }) => {
  const { isLoading, isAuthenticated } = useAuth()

  if (isLoading) return <LoadingPage />

  if (isAuthenticated) return <Navigate to="/dashboard" replace />

  return children ?? <Outlet />
}

export default PublicRoute
