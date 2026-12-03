/**
 * General helper utilities
 */

export const getRoleBadgeColor = (role) => {
  switch (role) {
    case 'super_admin':
      return 'bg-navy-800 text-white border border-navy-800'
    case 'admin':
      return 'bg-navy-100 text-navy-900 border border-navy-200'
    case 'accountant':
    case 'staff':
    default:
      return 'bg-navy-50 text-navy-800 border border-navy-200'
  }
}

export const getRoleLabel = (role) => {
  switch (role) {
    case 'super_admin':
      return 'Super Admin'
    case 'admin':
      return 'Admin'
    case 'accountant':
      return 'Accountant'
    case 'staff':
      return 'Staff'
    default:
      return role ? role.charAt(0).toUpperCase() + role.slice(1) : 'User'
  }
}

export const formatDate = (dateStr) => {
  if (!dateStr) return '—'
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  } catch {
    return dateStr
  }
}

export const getInitials = (name) => {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}
