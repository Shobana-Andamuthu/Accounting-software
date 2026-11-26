/**
 * Client-side validation utilities
 * All functions return an error string on failure, or null on success.
 */

export const validateEmail = (email) => {
  if (!email || !email.trim()) return 'Email is required'
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!re.test(email.trim())) return 'Please enter a valid email address'
  return null
}

export const validatePassword = (password) => {
  if (!password) return 'Password is required'
  if (password.length < 8) return 'Password must be at least 8 characters'
  if (!/[A-Z]/.test(password)) return 'Password must contain at least one uppercase letter'
  if (!/[a-z]/.test(password)) return 'Password must contain at least one lowercase letter'
  if (!/[0-9]/.test(password)) return 'Password must contain at least one number'
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password))
    return 'Password must contain at least one special character'
  return null
}

export const validateName = (name) => {
  if (!name || !name.trim()) return 'Full name is required'
  if (name.trim().length < 2) return 'Name must be at least 2 characters'
  if (name.trim().length > 100) return 'Name must be less than 100 characters'
  return null
}

export const validatePhone = (phone) => {
  if (!phone || !phone.trim()) return null // Phone is optional
  const cleaned = phone.replace(/[\s\-().+]/g, '')
  if (!/^\d{7,15}$/.test(cleaned)) return 'Please enter a valid phone number'
  return null
}

export const validatePasswordMatch = (password, confirm) => {
  if (!confirm) return 'Please confirm your password'
  if (password !== confirm) return 'Passwords do not match'
  return null
}
