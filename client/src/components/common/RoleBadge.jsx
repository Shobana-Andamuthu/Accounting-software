import React from 'react'
import { getRoleBadgeColor, getRoleLabel } from '../../utils/helpers'

const RoleBadge = ({ role }) => {
  if (!role) return null
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide ${getRoleBadgeColor(role)}`}
    >
      {getRoleLabel(role)}
    </span>
  )
}

export default RoleBadge
