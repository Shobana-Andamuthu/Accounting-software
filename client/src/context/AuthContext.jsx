import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'

const AuthContext = createContext(null)

const extractUser = (payload) => payload?.data?.user || payload?.user || payload

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const navigate = useNavigate()

  const isAuthenticated = Boolean(user && (user._id || user.email))

  const refreshAuth = useCallback(async () => {
    try {
      const { data } = await authService.getMe()
      const freshUser = extractUser(data)
      setUser(freshUser)
      return freshUser
    } catch {
      return null
    }
  }, [])

  // Check auth status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data } = await authService.getMe()
        setUser(extractUser(data))
      } catch {
        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }
    checkAuth()
  }, [])

  const hasPermission = useCallback(
    (moduleKey, action = 'view', submoduleKey = null) => {
      if (!user) return false
      if (!moduleKey || moduleKey === 'profile') return true
      if (user.role === 'super_admin' || user.baseTier === 'super_admin') return true
      const perms = user.effectivePermissions
      if (Array.isArray(perms)) {
        if (perms.includes('*')) return true
        if (submoduleKey && perms.includes(`${moduleKey}.${submoduleKey}:${action}`)) return true
        if (perms.includes(`${moduleKey}:${action}`)) return true
        if (perms.includes(`${moduleKey}:manage`)) return true
        return false
      }
      // Graceful fallback if cached user payload lacks effectivePermissions array
      if (user.role === 'admin') return true
      if (moduleKey === 'users_roles') return false
      return true
    },
    [user]
  )

  const login = useCallback(async (email, password) => {
    const { data } = await authService.login({ email, password })
    const loggedInUser = extractUser(data)
    setUser(loggedInUser)
    return loggedInUser
  }, [])

  const register = useCallback(async (formData) => {
    const { data } = await authService.register(formData)
    const registeredUser = extractUser(data)
    setUser(registeredUser)
    return registeredUser
  }, [])

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      // Even if the server call fails, clear client state
    } finally {
      setUser(null)
      navigate('/login')
    }
  }, [navigate])

  const updateProfile = useCallback(async (profileData) => {
    const { data } = await authService.updateProfile(profileData)
    const updatedUser = extractUser(data)
    setUser(updatedUser)
    return updatedUser
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const { data } = await authService.changePassword(currentPassword, newPassword)
    return data
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated,
        login,
        register,
        logout,
        updateProfile,
        changePassword,
        refreshAuth,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthContext
