import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Users,
  Shield,
  KeyRound,
  Lock,
  Plus,
  Mail,
  Search,
  Eye,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  Ban,
  Send,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  RotateCcw,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import userRoleService from '../services/userRoleService'
import { getRoleBadgeColor, getRoleLabel, formatDate } from '../utils/helpers'
import {
  StatusPill,
  UserFormModal,
  InviteUserModal,
  UserDetailModal,
  RoleFormModal,
  RoleDetailModal,
  DeleteRoleReassignModal,
  ConfirmActionModal,
} from '../components/userRole/UserRoleModals'

const TABS = [
  { id: 'users', label: 'Users', icon: Users },
  { id: 'roles', label: 'Roles', icon: Shield },
  { id: 'permissions', label: 'Permissions', icon: KeyRound },
  { id: 'access', label: 'Access Control', icon: Lock },
]

const UsersRolesPage = () => {
  const { user: currentUser, hasPermission, refreshAuth } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const initialTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'users'

  const [activeTab, setActiveTab] = useState(initialTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const handleTabChange = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id })
  }

  const canCreate = hasPermission('users_roles', 'create') || ['super_admin', 'admin', 'hr_manager'].includes(currentUser?.role)
  const canEdit = hasPermission('users_roles', 'edit') || ['super_admin', 'admin', 'hr_manager'].includes(currentUser?.role)
  const canManage = hasPermission('users_roles', 'manage') || ['super_admin', 'admin'].includes(currentUser?.role)

  const [banner, setBanner] = useState({ type: '', text: '' })

  // Shared Reference Data
  const [roles, setRoles] = useState([])
  const [catalog, setCatalog] = useState({ modules: [], actions: [] })

  // Users Tab State
  const [usersData, setUsersData] = useState({ items: [], total: 0, page: 1, totalPages: 1, summary: {} })
  const [usersLoading, setUsersLoading] = useState(false)
  const [userSearch, setUserSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)

  // Roles Tab State
  const [rolesLoading, setRolesLoading] = useState(false)
  const [roleSearch, setRoleSearch] = useState('')
  const [roleActiveFilter, setRoleActiveFilter] = useState('')

  // Permissions Tab State
  const [selectedRoleId, setSelectedRoleId] = useState('')
  const [draftPerms, setDraftPerms] = useState([])
  const [expandedModules, setExpandedModules] = useState({})
  const [savingPerms, setSavingPerms] = useState(false)

  // Access Control Tab State
  const [myEffective, setMyEffective] = useState(null)
  const [auditLogs, setAuditLogs] = useState([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditActionFilter, setAuditActionFilter] = useState('')
  const [testModule, setTestModule] = useState('sales')
  const [testSubmodule, setTestSubmodule] = useState('invoices')
  const [testAction, setTestAction] = useState('create')
  const [testResult, setTestResult] = useState(null)
  const [testingAccess, setTestingAccess] = useState(false)

  // Modals State
  const [userFormModal, setUserFormModal] = useState({ open: false, mode: 'create', user: null })
  const [inviteModalOpen, setInviteModalOpen] = useState(false)
  const [userDetailModal, setUserDetailModal] = useState({ open: false, loading: false, data: null })
  const [roleFormModal, setRoleFormModal] = useState({ open: false, mode: 'create', role: null })
  const [roleDetailModal, setRoleDetailModal] = useState({ open: false, loading: false, data: null })
  const [deleteRoleModal, setDeleteRoleModal] = useState({ open: false, role: null })
  const [confirmModal, setConfirmModal] = useState({ open: false, title: '', message: '', danger: false, loading: false, action: null })

  const loadCatalogAndRoles = useCallback(async () => {
    setRolesLoading(true)
    try {
      const [catRes, rolesRes] = await Promise.all([
        userRoleService.getCatalog(),
        userRoleService.listRoles(),
      ])
      const catPayload = catRes.data?.data || catRes.data || {}
      const rolesList = rolesRes.data?.data?.roles || rolesRes.data?.roles || []
      setCatalog({
        modules: catPayload.modules || [],
        actions: catPayload.actions || [],
      })
      setRoles(rolesList)
      setSelectedRoleId((prev) => {
        if (prev && rolesList.some((r) => r._id === prev)) return prev
        const firstEditable = rolesList.find((r) => r.code !== 'super_admin') || rolesList[0]
        return firstEditable?._id || ''
      })
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load roles and permission catalog.' })
    } finally {
      setRolesLoading(false)
    }
  }, [])

  const loadUsers = useCallback(async () => {
    setUsersLoading(true)
    try {
      const { data } = await userRoleService.listUsers({
        search: userSearch || undefined,
        role: roleFilter || undefined,
        department: deptFilter || undefined,
        status: statusFilter || undefined,
        sortBy,
        sortOrder,
        page,
        limit: 10,
      })
      const payload = data?.data || data || {}
      setUsersData({
        items: payload.items || [],
        total: payload.total || 0,
        page: payload.page || 1,
        totalPages: payload.totalPages || 1,
        summary: payload.summary || {},
      })
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load users.' })
    } finally {
      setUsersLoading(false)
    }
  }, [userSearch, roleFilter, deptFilter, statusFilter, sortBy, sortOrder, page])

  const loadAccessControl = useCallback(async () => {
    setAuditLoading(true)
    try {
      const [effRes, logRes] = await Promise.all([
        userRoleService.getMyEffectivePermissions(),
        userRoleService.getSecurityAuditLogs({ action: auditActionFilter || undefined, limit: 30 }),
      ])
      setMyEffective(effRes.data?.data || effRes.data || null)
      setAuditLogs(logRes.data?.data?.logs || logRes.data?.logs || [])
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load access control audit logs.' })
    } finally {
      setAuditLoading(false)
    }
  }, [auditActionFilter])

  useEffect(() => {
    loadCatalogAndRoles()
  }, [loadCatalogAndRoles])

  useEffect(() => {
    if (activeTab === 'users') loadUsers()
  }, [activeTab, loadUsers])

  useEffect(() => {
    if (activeTab === 'access') loadAccessControl()
  }, [activeTab, loadAccessControl])

  const selectedRole = useMemo(
    () => roles.find((r) => r._id === selectedRoleId) || null,
    [roles, selectedRoleId]
  )

  useEffect(() => {
    if (selectedRole) {
      setDraftPerms([...(selectedRole.permissionKeys || [])])
    }
  }, [selectedRole])

  const departments = useMemo(() => {
    const set = new Set()
    usersData.items.forEach((u) => {
      if (u.department) set.add(u.department)
    })
    return Array.from(set)
  }, [usersData.items])

  const filteredRoles = useMemo(() => {
    return roles.filter((r) => {
      if (roleSearch) {
        const q = roleSearch.toLowerCase()
        if (
          !r.name.toLowerCase().includes(q) &&
          !r.code.toLowerCase().includes(q) &&
          !(r.description || '').toLowerCase().includes(q)
        ) {
          return false
        }
      }
      if (roleActiveFilter === 'active' && !r.isActive) return false
      if (roleActiveFilter === 'inactive' && r.isActive) return false
      return true
    })
  }, [roles, roleSearch, roleActiveFilter])

  // User Actions
  const handleSaveUser = async (formData, editId) => {
    if (editId) {
      const { password, ...rest } = formData
      await userRoleService.updateUser(editId, rest)
      setBanner({ type: 'success', text: 'User account updated successfully.' })
    } else {
      await userRoleService.createUser(formData)
      setBanner({ type: 'success', text: 'User account created successfully.' })
    }
    setUserFormModal({ open: false, mode: 'create', user: null })
    await Promise.all([loadUsers(), loadCatalogAndRoles()])
  }

  const handleInviteUser = async (formData) => {
    const { data } = await userRoleService.inviteUser(formData)
    setBanner({ type: 'success', text: `Invitation issued for ${formData.email}.` })
    await Promise.all([loadUsers(), loadCatalogAndRoles()])
    return data?.data || data
  }

  const handleOpenUserDetail = async (userId) => {
    setUserDetailModal({ open: true, loading: true, data: null })
    try {
      const { data } = await userRoleService.getUser(userId)
      setUserDetailModal({ open: true, loading: false, data: data?.data || data })
    } catch (err) {
      setUserDetailModal({ open: false, loading: false, data: null })
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Unable to load user details.' })
    }
  }

  const handleConfirmUserStatus = (u, nextStatus) => {
    setConfirmModal({
      open: true,
      title: `${nextStatus} User Account`,
      message:
        nextStatus === 'Active'
          ? `Activate ${u.name} (${u.email}) and restore ERP login access?`
          : `Mark ${u.name} (${u.email}) as ${nextStatus}? Any active login sessions will be revoked immediately.`,
      confirmLabel: `Set ${nextStatus}`,
      danger: nextStatus !== 'Active',
      loading: false,
      action: async () => {
        await userRoleService.changeUserStatus(u._id, nextStatus)
        setBanner({ type: 'success', text: `${u.name} is now ${nextStatus}.` })
        await loadUsers()
      },
    })
  }

  const handleResendInvite = (u) => {
    setConfirmModal({
      open: true,
      title: 'Resend Employee Invitation',
      message: `Generate a fresh 24-hour invitation link for ${u.email}? Any previously issued link will be invalidated immediately.`,
      confirmLabel: 'Resend Invitation',
      danger: false,
      loading: false,
      action: async () => {
        const { data } = await userRoleService.resendInvite(u._id)
        const inv = data?.data?.invitation || {}
        setBanner({
          type: 'success',
          text: inv.emailSent
            ? `Invitation re-sent to ${u.email}.`
            : `Fresh invitation generated for ${u.email}. (${inv.deliveryStatus || 'integration_ready'})`,
        })
        await loadUsers()
      },
    })
  }

  // Role Actions
  const handleSaveRole = async (formData, editId) => {
    if (editId) {
      await userRoleService.updateRole(editId, formData)
      setBanner({ type: 'success', text: 'Role updated successfully.' })
    } else {
      await userRoleService.createRole(formData)
      setBanner({ type: 'success', text: `Custom role "${formData.name}" created.` })
    }
    setRoleFormModal({ open: false, mode: 'create', role: null })
    await loadCatalogAndRoles()
  }

  const handleOpenRoleDetail = async (roleId) => {
    setRoleDetailModal({ open: true, loading: true, data: null })
    try {
      const { data } = await userRoleService.getRole(roleId)
      setRoleDetailModal({ open: true, loading: false, data: data?.data || data })
    } catch (err) {
      setRoleDetailModal({ open: false, loading: false, data: null })
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Unable to load role details.' })
    }
  }

  const handleToggleRoleStatus = (role) => {
    const nextActive = !role.isActive
    setConfirmModal({
      open: true,
      title: `${nextActive ? 'Activate' : 'Deactivate'} Role`,
      message: `${nextActive ? 'Activate' : 'Deactivate'} "${role.name}"?`,
      confirmLabel: nextActive ? 'Activate' : 'Deactivate',
      danger: !nextActive,
      loading: false,
      action: async () => {
        await userRoleService.toggleRoleStatus(role._id, nextActive)
        setBanner({ type: 'success', text: `Role ${role.name} ${nextActive ? 'activated' : 'deactivated'}.` })
        await loadCatalogAndRoles()
      },
    })
  }

  const handleDeleteRole = async (roleId, reassignToRoleId) => {
    await userRoleService.deleteRole(roleId, reassignToRoleId)
    setDeleteRoleModal({ open: false, role: null })
    setBanner({ type: 'success', text: 'Custom role deleted cleanly.' })
    await Promise.all([loadCatalogAndRoles(), loadUsers()])
  }

  // Permission Matrix Helpers
  const permSet = useMemo(() => new Set(draftPerms), [draftPerms])
  const isProtectedRole = selectedRole?.code === 'super_admin'

  const togglePermissionKey = (key) => {
    if (isProtectedRole) return
    setDraftPerms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const toggleModuleRow = (mod) => {
    if (isProtectedRole) return
    const modKeys = [
      ...mod.actions.map((a) => `${mod.key}:${a}`),
      ...mod.submodules.flatMap((s) => mod.actions.map((a) => `${mod.key}.${s}:${a}`)),
    ]
    const allPresent = modKeys.every((k) => permSet.has(k))
    setDraftPerms((prev) => {
      if (allPresent) return prev.filter((k) => !modKeys.includes(k))
      const merged = new Set([...prev, ...modKeys])
      return Array.from(merged)
    })
  }

  const handleSaveMatrix = async () => {
    if (!selectedRole || isProtectedRole) return
    setSavingPerms(true)
    try {
      await userRoleService.updateRolePermissions(selectedRole._id, draftPerms)
      setBanner({ type: 'success', text: `Permissions updated for "${selectedRole.name}".` })
      await loadCatalogAndRoles()
      await refreshAuth()
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to update permissions.' })
    } finally {
      setSavingPerms(false)
    }
  }

  const handleTestAccess = async (e) => {
    e.preventDefault()
    setTestingAccess(true)
    setTestResult(null)
    try {
      const { data } = await userRoleService.validateAccess({
        module: testModule,
        submodule: testSubmodule || undefined,
        action: testAction,
      })
      setTestResult(data?.data || data)
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Access check failed.' })
    } finally {
      setTestingAccess(false)
    }
  }

  const runConfirmAction = async () => {
    if (!confirmModal.action) return
    setConfirmModal((prev) => ({ ...prev, loading: true }))
    try {
      await confirmModal.action()
      setConfirmModal((prev) => ({ ...prev, open: false, loading: false }))
    } catch (err) {
      setConfirmModal((prev) => ({ ...prev, open: false, loading: false }))
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Operation failed.' })
    }
  }

  const selectedModuleObj = catalog.modules.find((m) => m.key === testModule) || catalog.modules[0]

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              User &amp; Role Management
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Manage ERP users, invitations, RBAC roles, granular module permissions &amp; access control
            </p>
          </div>
          {canCreate && activeTab === 'users' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="btn-secondary text-xs sm:text-sm"
              >
                <Mail className="h-4 w-4" />
                Invite User
              </button>
              <button
                type="button"
                onClick={() => setUserFormModal({ open: true, mode: 'create', user: null })}
                className="btn-primary text-xs sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                Add User
              </button>
            </div>
          )}
          {canManage && activeTab === 'roles' && (
            <button
              type="button"
              onClick={() => setRoleFormModal({ open: true, mode: 'create', role: null })}
              className="btn-primary text-xs sm:text-sm self-start sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              Create Custom Role
            </button>
          )}
        </div>

        {banner.text && (
          <Alert
            type={banner.type || 'info'}
            message={banner.text}
            onClose={() => setBanner({ type: '', text: '' })}
          />
        )}

        {/* Navigation Tabs */}
        <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1.5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabChange(id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {/* ==================== TAB 1: USERS ==================== */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Summary KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Total Users</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{usersData.summary.totalUsers || 0}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Active Accounts</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{usersData.summary.activeUsers || 0}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Invited Pending</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{usersData.summary.invitedUsers || 0}</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs font-medium text-slate-500">Inactive / Suspended</p>
                <p className="text-2xl font-bold text-red-600 mt-1">
                  {(usersData.summary.inactiveUsers || 0) + (usersData.summary.suspendedUsers || 0)}
                </p>
              </div>
            </div>

            {/* Filters Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search name, email, employee ID…"
                  className="input-field pl-9"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value)
                  setPage(1)
                }}
                className="input-field"
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setPage(1)
                }}
                className="input-field"
              >
                <option value="">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Invited">Invited</option>
                <option value="Inactive">Inactive</option>
                <option value="Suspended">Suspended</option>
              </select>

              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':')
                  setSortBy(sb)
                  setSortOrder(so)
                }}
                className="input-field"
              >
                <option value="createdAt:desc">Newest First</option>
                <option value="name:asc">Name (A–Z)</option>
                <option value="lastLoginAt:desc">Recent Login</option>
                <option value="status:asc">Status</option>
              </select>
            </div>

            {/* Department Filter Chips (if departments exist) */}
            {departments.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 mr-1">Department:</span>
                <button
                  type="button"
                  onClick={() => setDeptFilter('')}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                    !deptFilter ? 'bg-navy-800 text-white border-navy-800' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  All
                </button>
                {departments.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDeptFilter(d)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                      deptFilter === d ? 'bg-navy-800 text-white border-navy-800' : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            {/* Users Table / Mobile Cards */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {usersLoading ? (
                <div className="py-12">
                  <LoadingSpinner />
                </div>
              ) : usersData.items.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No users found matching current filters.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          <th className="px-4 py-3">User / Emp ID</th>
                          <th className="px-4 py-3">Department &amp; Branch</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Last Login / Created</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {usersData.items.map((u) => {
                          const isSelf = String(u._id) === String(currentUser?._id)
                          return (
                            <tr key={u._id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-slate-900">{u.name}</p>
                                <p className="text-xs text-slate-500">{u.email}</p>
                                {u.employeeId && (
                                  <span className="text-[11px] font-mono text-slate-400">
                                    ID: {u.employeeId}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                <p className="font-medium text-slate-800">{u.department || '—'}</p>
                                <p className="text-slate-400">
                                  {u.designation || '—'} · {u.branch || 'HQ'}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getRoleBadgeColor(
                                    u.role
                                  )}`}
                                >
                                  {getRoleLabel(u.role)}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <StatusPill status={u.status} />
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">
                                <p>{u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never logged in'}</p>
                                <p className="text-[11px] text-slate-400">Joined {formatDate(u.createdAt)}</p>
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    title="View Profile & Activity"
                                    onClick={() => handleOpenUserDetail(u._id)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-navy-800 hover:bg-slate-100"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  {canEdit && (
                                    <button
                                      type="button"
                                      title="Edit User"
                                      onClick={() => setUserFormModal({ open: true, mode: 'edit', user: u })}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-navy-800 hover:bg-slate-100"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </button>
                                  )}
                                  {canManage && u.status === 'Invited' && (
                                    <button
                                      type="button"
                                      title="Resend Invitation"
                                      onClick={() => handleResendInvite(u)}
                                      className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                                    >
                                      <Send className="h-4 w-4" />
                                    </button>
                                  )}
                                  {canManage && !isSelf && u.status !== 'Invited' && (
                                    <>
                                      {u.status !== 'Active' ? (
                                        <button
                                          type="button"
                                          title="Activate User"
                                          onClick={() => handleConfirmUserStatus(u, 'Active')}
                                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                        >
                                          <UserCheck className="h-4 w-4" />
                                        </button>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            title="Deactivate User"
                                            onClick={() => handleConfirmUserStatus(u, 'Inactive')}
                                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                                          >
                                            <UserX className="h-4 w-4" />
                                          </button>
                                          <button
                                            type="button"
                                            title="Suspend User"
                                            onClick={() => handleConfirmUserStatus(u, 'Suspended')}
                                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                          >
                                            <Ban className="h-4 w-4" />
                                          </button>
                                        </>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {usersData.items.map((u) => {
                      const isSelf = String(u._id) === String(currentUser?._id)
                      return (
                        <div key={u._id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{u.name}</p>
                              <p className="text-xs text-slate-500 truncate">{u.email}</p>
                            </div>
                            <StatusPill status={u.status} />
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getRoleBadgeColor(u.role)}`}>
                              {getRoleLabel(u.role)}
                            </span>
                            {u.employeeId && (
                              <span className="text-xs font-mono text-slate-500">{u.employeeId}</span>
                            )}
                            {u.department && (
                              <span className="text-xs text-slate-500">· {u.department}</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-slate-400">
                              Login: {u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenUserDetail(u._id)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                              >
                                View
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => setUserFormModal({ open: true, mode: 'edit', user: u })}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                                >
                                  Edit
                                </button>
                              )}
                              {canManage && u.status === 'Invited' && (
                                <button
                                  type="button"
                                  onClick={() => handleResendInvite(u)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-700"
                                >
                                  Resend
                                </button>
                              )}
                              {canManage && !isSelf && u.status !== 'Invited' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleConfirmUserStatus(u, u.status === 'Active' ? 'Inactive' : 'Active')
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                                >
                                  {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}

              {/* Pagination */}
              {usersData.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
                  <span>
                    Page {usersData.page} of {usersData.totalPages} ({usersData.total} users)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={usersData.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={usersData.page >= usersData.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ROLES ==================== */}
        {activeTab === 'roles' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Search role name, code, or description…"
                  className="input-field pl-9"
                />
              </div>
              <select
                value={roleActiveFilter}
                onChange={(e) => setRoleActiveFilter(e.target.value)}
                className="input-field sm:w-44"
              >
                <option value="">All Statuses</option>
                <option value="active">Active Roles</option>
                <option value="inactive">Inactive Roles</option>
              </select>
            </div>

            {rolesLoading ? (
              <div className="py-12">
                <LoadingSpinner />
              </div>
            ) : filteredRoles.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                No roles match your search filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRoles.map((role) => (
                  <div
                    key={role._id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-900 truncate">{role.name}</h3>
                          <p className="text-xs font-mono text-slate-400">{role.code}</p>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              role.isSystem
                                ? 'bg-navy-50 text-navy-800 border border-navy-200'
                                : 'bg-purple-50 text-purple-700 border border-purple-200'
                            }`}
                          >
                            {role.isSystem ? 'System' : 'Custom'}
                          </span>
                          <StatusPill status={role.isActive ? 'Active' : 'Inactive'} />
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {role.description || 'Custom ERP role.'}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                        <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                          <span className="text-slate-400 block">Assigned Users</span>
                          <span className="font-bold text-slate-900">{role.assignedUsersCount || 0}</span>
                        </div>
                        <div className="bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                          <span className="text-slate-400 block">Permissions</span>
                          <span className="font-bold text-navy-800">
                            {(role.permissionKeys || []).length}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleOpenRoleDetail(role._id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </button>
                      {canManage && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRoleId(role._id)
                              handleTabChange('permissions')
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-navy-50 text-navy-800 text-xs font-semibold hover:bg-navy-100"
                          >
                            Matrix
                          </button>
                          <button
                            type="button"
                            onClick={() => setRoleFormModal({ open: true, mode: 'edit', role })}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-navy-800 hover:bg-slate-100"
                            title="Edit Role"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {!role.isSystem && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleRoleStatus(role)}
                                className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                              >
                                {role.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteRoleModal({ open: true, role })}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                title="Delete Custom Role"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: PERMISSIONS MATRIX ==================== */}
        {activeTab === 'permissions' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
                <div className="sm:w-64">
                  <label className="text-xs font-semibold text-slate-500 block mb-1">
                    Configure Permissions For Role
                  </label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => setSelectedRoleId(e.target.value)}
                    className="input-field"
                  >
                    {roles.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.name} ({r.isSystem ? 'System' : 'Custom'})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedRole && (
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">
                      {selectedRole.name} · {draftPerms.length} permissions enabled
                    </p>
                    <p className="text-slate-500">
                      {isProtectedRole
                        ? 'Super Admin retains unrestricted system-wide access and cannot be restricted.'
                        : 'Select module-level or fine-grained submodule action checkboxes below.'}
                    </p>
                  </div>
                )}
              </div>

              {canManage && !isProtectedRole && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftPerms([...(selectedRole?.permissionKeys || [])])}
                    className="btn-secondary text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                  <button
                    type="button"
                    disabled={savingPerms}
                    onClick={handleSaveMatrix}
                    className="btn-primary text-xs"
                  >
                    {savingPerms && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Permissions
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto max-w-full">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="px-4 py-3 w-56">ERP Module / Submodule</th>
                      {catalog.actions.map((act) => (
                        <th key={act} className="px-2 py-3 text-center">
                          {act}
                        </th>
                      ))}
                      <th className="px-3 py-3 text-right">All</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {catalog.modules.map((mod) => {
                      const isExpanded = Boolean(expandedModules[mod.key])
                      return (
                        <React.Fragment key={mod.key}>
                          <tr className="hover:bg-slate-50/70 bg-white">
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-slate-900">{mod.label}</p>
                                  <p className="text-[11px] text-slate-400">
                                    {mod.submodules.length} submodules
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedModules((p) => ({ ...p, [mod.key]: !p[mod.key] }))
                                  }
                                  className="p-1 rounded hover:bg-slate-100 text-slate-500"
                                  title="Toggle submodules"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="h-4 w-4" />
                                  ) : (
                                    <ChevronDown className="h-4 w-4" />
                                  )}
                                </button>
                              </div>
                            </td>
                            {catalog.actions.map((act) => {
                              const supported = mod.actions.includes(act)
                              const key = `${mod.key}:${act}`
                              const checked = permSet.has(key)
                              return (
                                <td key={act} className="px-2 py-3 text-center">
                                  {supported ? (
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={isProtectedRole || !canManage}
                                      onChange={() => togglePermissionKey(key)}
                                      className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-600 cursor-pointer disabled:opacity-50"
                                    />
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              )
                            })}
                            <td className="px-3 py-3 text-right">
                              <button
                                type="button"
                                disabled={isProtectedRole || !canManage}
                                onClick={() => toggleModuleRow(mod)}
                                className="px-2 py-1 rounded border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                              >
                                Toggle
                              </button>
                            </td>
                          </tr>

                          {isExpanded &&
                            mod.submodules.map((sub) => (
                              <tr key={`${mod.key}.${sub}`} className="bg-slate-50/60">
                                <td className="pl-8 pr-4 py-2 text-xs text-slate-600 font-medium capitalize">
                                  ↳ {sub.replace(/_/g, ' ')}
                                </td>
                                {catalog.actions.map((act) => {
                                  const supported = mod.actions.includes(act)
                                  const key = `${mod.key}.${sub}:${act}`
                                  const checked = permSet.has(key)
                                  return (
                                    <td key={act} className="px-2 py-2 text-center">
                                      {supported ? (
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          disabled={isProtectedRole || !canManage}
                                          onChange={() => togglePermissionKey(key)}
                                          className="h-3.5 w-3.5 rounded border-slate-300 text-navy-700 cursor-pointer disabled:opacity-50"
                                        />
                                      ) : (
                                        <span className="text-slate-300">—</span>
                                      )}
                                    </td>
                                  )
                                })}
                                <td className="px-3 py-2" />
                              </tr>
                            ))}
                        </React.Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: ACCESS CONTROL & AUDIT ==================== */}
        {activeTab === 'access' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Server-Side Permission Validator */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Lock className="h-4 w-4 text-navy-700" />
                    Live Backend Access Validator
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Test real-time server authorization for your active session ({getRoleLabel(currentUser?.role)})
                  </p>
                </div>

                <form onSubmit={handleTestAccess} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Module</label>
                      <select
                        value={testModule}
                        onChange={(e) => {
                          const nextMod = e.target.value
                          setTestModule(nextMod)
                          const def = catalog.modules.find((m) => m.key === nextMod)
                          setTestSubmodule(def?.submodules?.[0] || '')
                        }}
                        className="input-field text-xs"
                      >
                        {catalog.modules.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Submodule</label>
                      <select
                        value={testSubmodule}
                        onChange={(e) => setTestSubmodule(e.target.value)}
                        className="input-field text-xs"
                      >
                        <option value="">(Module Level)</option>
                        {(selectedModuleObj?.submodules || []).map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Action</label>
                      <select
                        value={testAction}
                        onChange={(e) => setTestAction(e.target.value)}
                        className="input-field text-xs"
                      >
                        {catalog.actions.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button type="submit" disabled={testingAccess} className="btn-primary text-xs">
                    {testingAccess && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Verify Server Permission
                  </button>
                </form>

                {testResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center gap-2.5 ${
                      testResult.allowed
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {testResult.allowed ? (
                      <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 flex-shrink-0" />
                    )}
                    <div>
                      <p className="font-semibold">
                        {testResult.allowed ? 'Access Granted' : 'Access Denied'} ({testResult.checkedPermission})
                      </p>
                      <p>Evaluated against server Role &amp; Permission policy for {testResult.role}.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Active Session Summary */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Your Active RBAC Session Policy</h3>
                {myEffective ? (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-400 block">Role</span>
                        <span className="font-semibold text-slate-900">
                          {myEffective.roleName || getRoleLabel(myEffective.role)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Granted Rules</span>
                        <span className="font-semibold text-navy-800">
                          {(myEffective.effectivePermissions || []).length} rules active
                        </span>
                      </div>
                    </div>
                    <p className="text-slate-500">
                      Inactive or suspended accounts have their `tokenVersion` incremented and `refreshTokenHash` cleared immediately by the backend, invalidating stale sessions across all tabs.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Loading active policy…</p>
                )}
              </div>
            </div>

            {/* Security Audit Log Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Security &amp; Access Audit Trail</h3>
                  <p className="text-xs text-slate-500">
                    Tracks logins, invitations, role changes, permission edits &amp; denied access attempts
                  </p>
                </div>
                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  className="input-field sm:w-48 text-xs"
                >
                  <option value="">All Security Events</option>
                  <option value="login">Login</option>
                  <option value="logout">Logout</option>
                  <option value="invite">Invitation Sent</option>
                  <option value="invite_accept">Invitation Accepted</option>
                  <option value="role_change">Role Assigned</option>
                  <option value="permission_change">Permissions Updated</option>
                  <option value="suspend">Suspended / Deactivated</option>
                  <option value="access_denied">Access Denied</option>
                </select>
              </div>

              {auditLoading ? (
                <div className="py-10">
                  <LoadingSpinner />
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No security audit events recorded for this filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <div
                      key={log._id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 font-semibold uppercase text-[10px]">
                            {log.action}
                          </span>
                          <span className="font-semibold text-slate-800">{log.entityType}</span>
                          {log.user?.name && (
                            <span className="text-slate-500">by {log.user.name}</span>
                          )}
                        </div>
                        <p className="text-slate-600 break-words">{log.details || '—'}</p>
                      </div>
                      <span className="text-slate-400 flex-shrink-0">{formatDate(log.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {userFormModal.open && (
        <UserFormModal
          mode={userFormModal.mode}
          initialUser={userFormModal.user}
          roles={roles}
          currentUserId={currentUser?._id}
          onClose={() => setUserFormModal({ open: false, mode: 'create', user: null })}
          onSaved={handleSaveUser}
        />
      )}

      {inviteModalOpen && (
        <InviteUserModal
          roles={roles}
          onClose={() => setInviteModalOpen(false)}
          onInvited={handleInviteUser}
        />
      )}

      {userDetailModal.open && (
        <UserDetailModal
          detail={userDetailModal.data}
          loading={userDetailModal.loading}
          onClose={() => setUserDetailModal({ open: false, loading: false, data: null })}
        />
      )}

      {roleFormModal.open && (
        <RoleFormModal
          mode={roleFormModal.mode}
          initialRole={roleFormModal.role}
          onClose={() => setRoleFormModal({ open: false, mode: 'create', role: null })}
          onSaved={handleSaveRole}
        />
      )}

      {roleDetailModal.open && (
        <RoleDetailModal
          detail={roleDetailModal.data}
          loading={roleDetailModal.loading}
          onClose={() => setRoleDetailModal({ open: false, loading: false, data: null })}
        />
      )}

      {deleteRoleModal.open && (
        <DeleteRoleReassignModal
          role={deleteRoleModal.role}
          allRoles={roles}
          onClose={() => setDeleteRoleModal({ open: false, role: null })}
          onConfirmDelete={handleDeleteRole}
        />
      )}

      {confirmModal.open && (
        <ConfirmActionModal
          title={confirmModal.title}
          message={confirmModal.message}
          confirmLabel={confirmModal.confirmLabel}
          danger={confirmModal.danger}
          loading={confirmModal.loading}
          onClose={() => setConfirmModal((p) => ({ ...p, open: false }))}
          onConfirm={runConfirmAction}
        />
      )}
    </DashboardLayout>
  )
}

export default UsersRolesPage
