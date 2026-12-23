import React, { useState, useEffect } from 'react'
import {
  X,
  Loader2,
  UserPlus,
  Mail,
  Shield,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Lock,
  ArrowRightLeft,
} from 'lucide-react'
import Alert from '../common/Alert'
import PasswordInput from '../common/PasswordInput'
import { getRoleBadgeColor, getRoleLabel, formatDate } from '../../utils/helpers'
import { validateEmail, validateName, validatePassword, validatePhone } from '../../utils/validators'

const STATUS_BADGE_MAP = {
  Active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Invited: 'bg-amber-50 text-amber-700 border border-amber-200',
  Inactive: 'bg-slate-100 text-slate-600 border border-slate-200',
  Suspended: 'bg-red-50 text-red-700 border border-red-200',
}

export const StatusPill = ({ status }) => (
  <span
    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
      STATUS_BADGE_MAP[status] || STATUS_BADGE_MAP.Inactive
    }`}
  >
    {status || 'Active'}
  </span>
)

const ModalShell = ({ title, subtitle, onClose, maxWidth = 'max-w-xl', children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
    <div
      className={`bg-white rounded-2xl shadow-xl border border-slate-200 w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}
    >
      <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 flex-shrink-0">
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-slate-900 truncate">{title}</h3>
          {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex-shrink-0"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
    </div>
  </div>
)

/* ============================================================================
 * 1. Create / Edit User Modal
 * ==========================================================================*/
export const UserFormModal = ({ mode = 'create', initialUser, roles = [], currentUserId, onClose, onSaved }) => {
  const isEdit = mode === 'edit' && Boolean(initialUser?._id)
  const isSelf = isEdit && String(initialUser?._id) === String(currentUserId)

  const [form, setForm] = useState({
    name: initialUser?.name || '',
    email: initialUser?.email || '',
    phone: initialUser?.phone || '',
    employeeId: initialUser?.employeeId || '',
    department: initialUser?.department || '',
    designation: initialUser?.designation || '',
    branch: initialUser?.branch || '',
    role: initialUser?.role || 'staff',
    status: initialUser?.status || 'Active',
    password: '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const validate = () => {
    const next = {}
    const nErr = validateName(form.name)
    if (nErr) next.name = nErr
    const eErr = validateEmail(form.email)
    if (eErr) next.email = eErr
    const pErr = validatePhone(form.phone)
    if (pErr) next.phone = pErr
    else if (!form.phone || !form.phone.trim()) next.phone = 'Phone number is required'
    if (!isEdit) {
      const pwErr = validatePassword(form.password)
      if (pwErr) next.password = pwErr
    }
    if (!form.role) next.role = 'Role is required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return

    setSaving(true)
    try {
      await onSaved(form, initialUser?._id)
    } catch (err) {
      setServerError(err?.response?.data?.message || err?.message || 'Failed to save user.')
    } finally {
      setSaving(false)
    }
  }

  const activeRoles = roles.filter((r) => r.isActive !== false || r.code === form.role)

  return (
    <ModalShell
      title={isEdit ? 'Edit User Account' : 'Create User Account'}
      subtitle={isEdit ? `Update profile & organization details for ${initialUser?.email}` : 'Create an immediately active ERP user account'}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      {serverError && (
        <div className="mb-4">
          <Alert type="error" message={serverError} onClose={() => setServerError('')} />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Full Name <span className="text-red-500">*</span></label>
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              className={`input-field ${errors.name ? 'border-red-400' : ''}`}
              placeholder="e.g., Priya Nair"
            />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="label">Email Address <span className="text-red-500">*</span></label>
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              className={`input-field ${errors.email ? 'border-red-400' : ''}`}
              placeholder="priya@company.com"
            />
            {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
          </div>

          <div>
            <label className="label">Employee ID</label>
            <input
              name="employeeId"
              value={form.employeeId}
              onChange={handleChange}
              className="input-field"
              placeholder="EMP-1024"
            />
          </div>

          <div>
            <label className="label">Phone Number <span className="text-red-500">*</span></label>
            <input
              name="phone"
              value={form.phone}
              onChange={handleChange}
              className={`input-field ${errors.phone ? 'border-red-400' : ''}`}
              placeholder="+91 98765 43210"
            />
            {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
          </div>

          <div>
            <label className="label">Department</label>
            <input
              name="department"
              value={form.department}
              onChange={handleChange}
              className="input-field"
              placeholder="Finance & Accounts"
            />
          </div>

          <div>
            <label className="label">Designation</label>
            <input
              name="designation"
              value={form.designation}
              onChange={handleChange}
              className="input-field"
              placeholder="Senior Accountant"
            />
          </div>

          <div>
            <label className="label">Branch / Location</label>
            <input
              name="branch"
              value={form.branch}
              onChange={handleChange}
              className="input-field"
              placeholder="Chennai HQ"
            />
          </div>

          <div>
            <label className="label">Assigned Role <span className="text-red-500">*</span></label>
            <select
              name="role"
              value={form.role}
              onChange={handleChange}
              disabled={isSelf}
              className="input-field"
            >
              {activeRoles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name} {r.isSystem ? '' : '(Custom)'}
                </option>
              ))}
            </select>
            {isSelf && (
              <p className="text-[11px] text-amber-600 mt-1">
                Self role change is restricted for security.
              </p>
            )}
          </div>
        </div>

        {!isEdit ? (
          <div>
            <label className="label">Initial Password <span className="text-red-500">*</span></label>
            <PasswordInput
              name="password"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              placeholder="Min 8 chars with A-Z, a-z, 0-9 & symbol"
            />
          </div>
        ) : (
          <div>
            <label className="label">Account Status</label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              disabled={isSelf || initialUser?.status === 'Invited'}
              className="input-field"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Suspended">Suspended</option>
              {initialUser?.status === 'Invited' && <option value="Invited">Invited</option>}
            </select>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Save Changes' : 'Create User'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

/* ============================================================================
 * 2. Invite Employee Modal
 * ==========================================================================*/
export const InviteUserModal = ({ roles = [], onClose, onInvited }) => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    phone: '',
    department: '',
    designation: '',
    branch: '',
    role: 'employee',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [inviteResult, setInviteResult] = useState(null)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    const next = {}
    const nErr = validateName(form.name)
    if (nErr) next.name = nErr
    const eErr = validateEmail(form.email)
    if (eErr) next.email = eErr
    const pErr = validatePhone(form.phone)
    if (pErr) next.phone = pErr
    else if (!form.phone || !form.phone.trim()) next.phone = 'Phone number is required'
    if (!form.role) next.role = 'Role is required'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const res = await onInvited(form)
      setInviteResult(res)
    } catch (err) {
      setServerError(err?.response?.data?.message || err?.message || 'Failed to create invitation.')
    } finally {
      setSaving(false)
    }
  }

  const activeRoles = roles.filter((r) => r.isActive !== false)

  return (
    <ModalShell
      title="Invite Employee"
      subtitle="Generates a single-use 24-hour onboarding invitation"
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      {inviteResult ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-emerald-900">
                Invitation Created for {inviteResult.user?.email}
              </p>
              <p className="text-emerald-700 mt-1">
                {inviteResult.invitation?.emailSent
                  ? 'Invitation email has been sent to the employee.'
                  : inviteResult.invitation?.message ||
                    'SMTP email service is not configured; employee remains in Invited state awaiting activation.'}
              </p>
              <p className="text-xs text-emerald-700 mt-1">
                Expires in 24 hours ({formatDate(inviteResult.invitation?.expiresAt)}). Status:{' '}
                <span className="font-semibold">
                  {inviteResult.invitation?.deliveryStatus || 'integration_ready'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="button" onClick={onClose} className="btn-primary">
              Done
            </button>
          </div>
        </div>
      ) : (
        <>
          {serverError && (
            <div className="mb-4">
              <Alert type="error" message={serverError} onClose={() => setServerError('')} />
            </div>
          )}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Full Name <span className="text-red-500">*</span></label>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  className={`input-field ${errors.name ? 'border-red-400' : ''}`}
                  placeholder="Karthik Raja"
                />
                {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
              </div>

              <div>
                <label className="label">Work Email <span className="text-red-500">*</span></label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  className={`input-field ${errors.email ? 'border-red-400' : ''}`}
                  placeholder="karthik@company.com"
                />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
              </div>

              <div>
                <label className="label">Initial Role <span className="text-red-500">*</span></label>
                <select name="role" value={form.role} onChange={handleChange} className="input-field">
                  {activeRoles.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Employee ID</label>
                <input
                  name="employeeId"
                  value={form.employeeId}
                  onChange={handleChange}
                  className="input-field"
                  placeholder="EMP-2041"
                />
              </div>

              <div>
                <label className="label">Department</label>
                <input
                  name="department"
                  value={form.department}
                  onChange={handleChange}
                  className="input-field"
                  placeholder="Sales"
                />
              </div>

              <div>
                <label className="label">Designation</label>
                <input
                  name="designation"
                  value={form.designation}
                  onChange={handleChange}
                  className="input-field"
                  placeholder="Sales Executive"
                />
              </div>

              <div>
                <label className="label">Branch</label>
                <input
                  name="branch"
                  value={form.branch}
                  onChange={handleChange}
                  className="input-field"
                  placeholder="Bengaluru"
                />
              </div>

              <div>
                <label className="label">Phone <span className="text-red-500">*</span></label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  className={`input-field ${errors.phone ? 'border-red-400' : ''}`}
                  placeholder="+91 98765 00000"
                />
                {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                Send Invitation
              </button>
            </div>
          </form>
        </>
      )}
    </ModalShell>
  )
}

/* ============================================================================
 * 3. User Detail & Activity History Modal
 * ==========================================================================*/
export const UserDetailModal = ({ detail, loading, onClose }) => {
  const user = detail?.user
  const effectivePermissions = detail?.effectivePermissions || []
  const activity = detail?.activity || []

  const moduleGroups = effectivePermissions.reduce((acc, key) => {
    const [left, act] = key.split(':')
    const mod = left.split('.')[0]
    if (!left.includes('.')) {
      acc[mod] = acc[mod] || []
      if (!acc[mod].includes(act)) acc[mod].push(act)
    }
    return acc
  }, {})

  return (
    <ModalShell
      title={user ? `${user.name} — User Profile` : 'User Details'}
      subtitle={user ? user.email : 'Loading user profile…'}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      {loading ? (
        <div className="py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-navy-700 mx-auto" />
        </div>
      ) : !user ? (
        <p className="text-sm text-slate-500">User record not found.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
            <div>
              <span className="text-slate-400 block">Role & Status</span>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getRoleBadgeColor(user.role)}`}>
                  {detail?.role?.name || getRoleLabel(user.role)}
                </span>
                <StatusPill status={user.status} />
              </div>
            </div>
            <div>
              <span className="text-slate-400 block">Employee / Dept / Branch</span>
              <p className="font-semibold text-slate-800 mt-1">
                {user.employeeId || 'No ID'} · {user.department || 'General'}
              </p>
              <p className="text-slate-500">{user.designation || '—'} · {user.branch || 'HQ'}</p>
            </div>
            <div>
              <span className="text-slate-400 block">Account Timeline</span>
              <p className="font-medium text-slate-800 mt-1">Created: {formatDate(user.createdAt)}</p>
              <p className="text-slate-500">
                Last Login: {user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Never'}
              </p>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Shield className="h-4 w-4 text-navy-700" />
              Effective Module Permissions ({Object.keys(moduleGroups).length} modules)
            </h4>
            {Object.keys(moduleGroups).length === 0 ? (
              <p className="text-xs text-slate-500">No module permissions granted.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {Object.entries(moduleGroups).map(([modKey, acts]) => (
                  <div key={modKey} className="border border-slate-200 rounded-lg px-3 py-2 bg-white">
                    <p className="text-xs font-semibold text-slate-800 uppercase tracking-wide">{modKey}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {acts.map((a) => (
                        <span
                          key={a}
                          className="px-1.5 py-0.5 rounded bg-navy-50 text-navy-800 text-[11px] font-medium"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Activity className="h-4 w-4 text-navy-700" />
              Recent Activity & Audit History ({activity.length})
            </h4>
            {activity.length === 0 ? (
              <p className="text-xs text-slate-500">No recorded activity yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {activity.map((log) => (
                  <div
                    key={log._id}
                    className="flex items-start justify-between gap-3 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 uppercase">{log.action}</span>
                      {log.details && <p className="text-slate-600 mt-0.5">{log.details}</p>}
                    </div>
                    <span className="text-slate-400 flex-shrink-0">{formatDate(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  )
}

/* ============================================================================
 * 4. Role Form Modal (Create Custom Role / Edit Role)
 * ==========================================================================*/
export const RoleFormModal = ({ mode = 'create', initialRole, onClose, onSaved }) => {
  const isEdit = mode === 'edit' && Boolean(initialRole?._id)
  const [form, setForm] = useState({
    name: initialRole?.name || '',
    code: initialRole?.code || '',
    description: initialRole?.description || '',
    baseTier: initialRole?.baseTier || 'staff',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => {
      const updated = { ...prev, [name]: value }
      if (name === 'name' && !isEdit) {
        updated.code = value
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
      }
      return updated
    })
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    const next = {}
    if (!form.name.trim()) next.name = 'Role name is required'
    if (!form.code.trim()) next.code = 'Role code is required'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await onSaved(form, initialRole?._id)
    } catch (err) {
      setServerError(err?.response?.data?.message || err?.message || 'Failed to save role.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell
      title={isEdit ? `Edit Role — ${initialRole?.name}` : 'Create Custom Role'}
      subtitle={
        initialRole?.isSystem
          ? 'System role code and tier are protected; you may update its description.'
          : 'Define a custom ERP role and configure its permissions in the Permissions tab.'
      }
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      {serverError && (
        <div className="mb-4">
          <Alert type="error" message={serverError} onClose={() => setServerError('')} />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label className="label">Role Name <span className="text-red-500">*</span></label>
          <input
            name="name"
            value={form.name}
            onChange={handleChange}
            disabled={initialRole?.isSystem}
            className={`input-field ${errors.name ? 'border-red-400' : ''}`}
            placeholder="e.g., Audit Reviewer"
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div>
          <label className="label">Role Code <span className="text-red-500">*</span></label>
          <input
            name="code"
            value={form.code}
            onChange={handleChange}
            disabled={isEdit}
            className={`input-field font-mono text-xs ${errors.code ? 'border-red-400' : ''}`}
            placeholder="audit_reviewer"
          />
          {errors.code && <p className="text-xs text-red-600 mt-1">{errors.code}</p>}
        </div>

        <div>
          <label className="label">Base Access Tier</label>
          <select
            name="baseTier"
            value={form.baseTier}
            onChange={handleChange}
            disabled={initialRole?.isSystem}
            className="input-field"
          >
            <option value="staff">Staff / Operational</option>
            <option value="accountant">Accountant / Finance</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            name="description"
            rows={3}
            value={form.description}
            onChange={handleChange}
            className="input-field"
            placeholder="Describe responsibilities and scope of this role…"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Update Role' : 'Create Role'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

/* ============================================================================
 * 5. Role Detail Modal
 * ==========================================================================*/
export const RoleDetailModal = ({ detail, loading, onClose }) => {
  const role = detail?.role
  const assignedUsers = detail?.assignedUsers || []

  return (
    <ModalShell
      title={role ? `${role.name} — Role Overview` : 'Role Overview'}
      subtitle={role?.description || 'Role definition and assigned members'}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      {loading ? (
        <div className="py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-navy-700 mx-auto" />
        </div>
      ) : !role ? (
        <p className="text-sm text-slate-500">Role not found.</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
            <div>
              <span className="text-slate-400 block">Code</span>
              <span className="font-mono font-semibold text-slate-800">{role.code}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Base Tier</span>
              <span className="font-semibold text-slate-800 capitalize">{role.baseTier}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Type</span>
              <span className="font-semibold text-slate-800">{role.isSystem ? 'System Role' : 'Custom Role'}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Permissions</span>
              <span className="font-semibold text-navy-800">{(role.permissionKeys || []).length} rules</span>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-2">
              Assigned Users ({assignedUsers.length})
            </h4>
            {assignedUsers.length === 0 ? (
              <p className="text-xs text-slate-500">No users currently assigned to this role.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {assignedUsers.map((u) => (
                  <div
                    key={u._id}
                    className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{u.name}</p>
                      <p className="text-slate-500 truncate">{u.email}</p>
                    </div>
                    <StatusPill status={u.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  )
}

/* ============================================================================
 * 6. Delete Role with Safe Reassignment Modal
 * ==========================================================================*/
export const DeleteRoleReassignModal = ({ role, allRoles = [], onClose, onConfirmDelete }) => {
  const alternatives = allRoles.filter(
    (r) => String(r._id) !== String(role?._id) && r.isActive !== false
  )
  const [reassignToRoleId, setReassignToRoleId] = useState(alternatives[0]?._id || '')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const hasUsers = Number(role?.assignedUsersCount || 0) > 0

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (hasUsers && !reassignToRoleId) {
      setError('Select a target role to reassign existing users before deleting.')
      return
    }
    setDeleting(true)
    try {
      await onConfirmDelete(role._id, hasUsers ? reassignToRoleId : undefined)
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to delete role.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <ModalShell
      title={`Delete Custom Role — ${role?.name}`}
      subtitle="Safe role removal with mandatory user reassignment when active members exist"
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      {error && (
        <div className="mb-4">
          <Alert type="error" message={error} onClose={() => setError('')} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {hasUsers ? (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <ArrowRightLeft className="h-4 w-4" />
              {role.assignedUsersCount} user(s) currently assigned to this role
            </div>
            <p>
              To protect user access continuity, select a replacement role below. All assigned users will be migrated safely inside a database transaction before this role is deleted.
            </p>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
            No users are currently assigned to <span className="font-semibold">{role?.name}</span>. Deleting this custom role is permanent.
          </div>
        )}

        {hasUsers && (
          <div>
            <label className="label">Reassign Users To <span className="text-red-500">*</span></label>
            <select
              value={reassignToRoleId}
              onChange={(e) => setReassignToRoleId(e.target.value)}
              className="input-field"
            >
              <option value="">Select target active role…</option>
              {alternatives.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={deleting} className="px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 inline-flex items-center justify-center gap-2">
            {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
            {hasUsers ? 'Reassign & Delete Role' : 'Delete Role'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

/* ============================================================================
 * 7. Confirmation Dialog
 * ==========================================================================*/
export const ConfirmActionModal = ({
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onClose,
  onConfirm,
}) => (
  <ModalShell title={title} onClose={onClose} maxWidth="max-w-md">
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className={`p-2 rounded-full flex-shrink-0 ${danger ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-slate-600">{message}</p>
      </div>
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
        <button type="button" onClick={onClose} className="btn-secondary">
          Cancel
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={
            danger
              ? 'px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 inline-flex items-center justify-center gap-2'
              : 'btn-primary'
          }
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </div>
  </ModalShell>
)
