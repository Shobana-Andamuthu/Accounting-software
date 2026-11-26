/**
 * General helper utilities
 */

export const getRoleBadgeColor = (role) => {
  switch (role) {
    case 'super_admin':
      return 'bg-purple-100 text-purple-800 border border-purple-200'
    case 'admin':
      return 'bg-red-100 text-red-800 border border-red-200'
    case 'accountant':
      return 'bg-blue-100 text-blue-800 border border-blue-200'
    case 'staff':
      return 'bg-green-100 text-green-800 border border-green-200'
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200'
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
