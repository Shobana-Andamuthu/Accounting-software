/**
 * General helper utilities
 */

export const getRoleBadgeColor = (role) => {
  switch (role) {
    case 'super_admin':
      return 'bg-navy-800 text-white border border-navy-800'
    case 'admin':
      return 'bg-navy-100 text-navy-900 border border-navy-200'
    case 'finance_manager':
    case 'accountant':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200'
    case 'sales_manager':
    case 'sales_executive':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200'
    case 'purchase_manager':
    case 'purchase_executive':
      return 'bg-amber-50 text-amber-800 border border-amber-200'
    case 'hr_manager':
      return 'bg-purple-50 text-purple-800 border border-purple-200'
    case 'employee':
    case 'staff':
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200'
  }
}

export const getRoleLabel = (role) => {
  const map = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    finance_manager: 'Finance Manager',
    accountant: 'Accountant',
    sales_manager: 'Sales Manager',
    sales_executive: 'Sales Executive',
    purchase_manager: 'Purchase Manager',
    purchase_executive: 'Purchase Executive',
    hr_manager: 'HR Manager',
    employee: 'Employee',
    staff: 'Staff',
  }
  if (map[role]) return map[role]
  if (!role) return 'User'
  return role
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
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
