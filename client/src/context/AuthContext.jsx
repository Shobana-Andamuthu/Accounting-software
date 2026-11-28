import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const navigate = useNavigate()

  const isAuthenticated = Boolean(user)

  // Check auth status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data } = await authService.getMe()
        const currentUser = data?.data?.user || data?.user || data
        setUser(currentUser)
      } catch {
        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }
    checkAuth()
  }, [])

  const login = useCallback(async (email, password) => {
    const { data } = await authService.login({ email, password })
    const loggedInUser = data?.data?.user || data?.user || data
    setUser(loggedInUser)
    return loggedInUser
  }, [])

  const register = useCallback(async (formData) => {
    const { data } = await authService.register(formData)
    const registeredUser = data?.data?.user || data?.user || data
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
    const updatedUser = data?.data?.user || data?.user || data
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
