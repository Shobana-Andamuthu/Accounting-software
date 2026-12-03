import React, { useState, useEffect, useCallback } from 'react'
import {
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  Sparkles,
} from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'
import MasterFormModal from './MasterFormModal'
import MasterViewModal from './MasterViewModal'

const setNestedField = (obj, path, val) => {
  const parts = path.split('.')
  if (parts.length === 1) {
    return { ...obj, [path]: val }
  }
  const [head, tail] = parts
  return {
    ...obj,
    [head]: {
      ...(obj[head] || {}),
      [tail]: val,
    },
  }
}

const MasterCrudManager = ({ config, user, lookups, onLookupsRefresh }) => {
  const role = user?.role || 'staff'
  const canWrite = config.writeRoles.includes(role)
  const canDelete = config.deleteRoles.includes(role)

  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [extraFilterVal, setExtraFilterVal] = useState('all')

  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Form Modal State
  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [form, setForm] = useState(config.defaultForm)
  const [formErrors, setFormErrors] = useState({})
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)

  // View Modal State
  const [viewingRecord, setViewingRecord] = useState(null)

  // Auto-dismiss success banner after 3 seconds
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(timer)
  }, [success])

  // Reset filters when switching submodule tab
  useEffect(() => {
    setSearch('')
    setStatusFilter('all')
    setExtraFilterVal('all')
    setError('')
    setSuccess('')
    setFormModalOpen(false)
    setViewingRecord(null)
  }, [config.id])

  const fetchRecords = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const params = { page, limit: 15 }
        if (search.trim()) params.search = search.trim()
        if (statusFilter !== 'all') params.status = statusFilter
        if (config.extraFilter && extraFilterVal !== 'all') {
          params[config.extraFilter.paramName] = extraFilterVal
        }

        const res = await config.api.list(params)
        const data = res.data?.data || {}
        setRecords(config.extractList(res))
        setPagination(data.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 })
        setSummary(data.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || `Failed to load ${config.label.toLowerCase()}.`)
      } finally {
        setLoading(false)
      }
    },
    [config, search, statusFilter, extraFilterVal]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords(1)
    }, 220)
    return () => clearTimeout(timer)
  }, [fetchRecords])

  const openCreateModal = () => {
    setEditingRecord(null)
    setForm(config.defaultForm)
    setFormErrors({})
    setModalError('')
    setFormModalOpen(true)
  }

  const openEditModal = (record) => {
    setEditingRecord(record)
    setForm(config.mapRecordToForm(record))
    setFormErrors({})
    setModalError('')
    setFormModalOpen(true)
  }

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target
    const nextVal = type === 'checkbox' ? checked : value

    setForm((prev) => {
      if (typeof config.onFormFieldChange === 'function') {
        const custom = config.onFormFieldChange(name, nextVal, prev, lookups)
        if (custom) return custom
      }
      return setNestedField(prev, name, nextVal)
    })

    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: '' }))
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = config.validate(form)
    setFormErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSaving(true)
    setModalError('')
    try {
      const payload = config.buildPayload(form)
      if (editingRecord) {
        await config.api.update(editingRecord._id, payload)
        setSuccess(`${config.singular} updated successfully.`)
      } else {
        await config.api.create(payload)
        setSuccess(`${config.singular} created successfully.`)
      }
      setFormModalOpen(false)
      fetchRecords(editingRecord ? pagination.page : 1)
      if (onLookupsRefresh) onLookupsRefresh()
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        const mapped = {}
        apiErrors.forEach((item) => {
          mapped[item.field] = item.message
        })
        setFormErrors(mapped)
      }
      setModalError(err?.response?.data?.message || `Failed to save ${config.singular.toLowerCase()}.`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (record) => {
    const label = config.getTitle(record)
    if (!window.confirm(`Delete "${label}"? This action cannot be undone.`)) return
    setError('')
    try {
      await config.api.remove(record._id)
      setSuccess(`${config.singular} "${label}" deleted.`)
      fetchRecords(pagination.page)
      if (onLookupsRefresh) onLookupsRefresh()
    } catch (err) {
      setError(err?.response?.data?.message || `Failed to delete ${config.singular.toLowerCase()}.`)
    }
  }

  const handleSeed = async () => {
    if (!config.seedAction) return
    setSeeding(true)
    setError('')
    try {
      const res = await config.seedAction.handler()
      setSuccess(res?.data?.message || 'Standard records added.')
      fetchRecords(1)
      if (onLookupsRefresh) onLookupsRefresh()
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to seed standard records.')
    } finally {
      setSeeding(false)
    }
  }

  const kpis = config.summaryCards ? config.summaryCards(summary) : []

  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      {/* Submodule Header + Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
            {config.label}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 break-words">
            {config.description}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap flex-shrink-0">
          {canWrite && config.seedAction && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="btn-secondary py-2 px-3.5 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-navy-800" />}
              {config.seedAction.label}
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add {config.singular}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Alerts */}
      {error && <Alert type="error" message={error} onClose={() => setError('')} />}
      {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

      {/* KPI Strip */}
      {kpis.length > 0 && (
        <div className="grid grid-cols-1 min-[410px]:grid-cols-3 gap-2.5 sm:gap-4">
          {kpis.map((item) => (
            <div key={item.label} className="card p-3 sm:p-4 min-w-0">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">
                {item.label}
              </p>
              <p className="text-base sm:text-xl font-bold text-navy-900 mt-1 tabular-nums truncate">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="card p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-2.5 sm:gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={config.searchPlaceholder}
            className="input-field pl-9 py-2 text-xs sm:text-sm"
          />
        </div>

        <div className="flex flex-col min-[380px]:flex-row items-stretch min-[380px]:items-center gap-2 flex-shrink-0">
          {config.extraFilter && (
            <select
              value={extraFilterVal}
              onChange={(e) => setExtraFilterVal(e.target.value)}
              aria-label={config.extraFilter.allLabel}
              className="input-field py-2 px-3 text-xs sm:text-sm min-[380px]:w-auto"
            >
              <option value="all">{config.extraFilter.allLabel}</option>
              {config.extraFilter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="input-field py-2 px-3 text-xs sm:text-sm min-[380px]:w-auto"
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Data Display: Loading / Empty / Mobile Cards + Desktop Table */}
      <div className="card p-0 overflow-hidden min-w-0">
        {loading ? (
          <div className="py-12 flex items-center justify-center">
            <LoadingSpinner text={`Loading ${config.label.toLowerCase()}...`} />
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2.5">
            <Database className="h-9 w-9 text-slate-300 mx-auto" />
            <p className="text-sm sm:text-base font-semibold text-slate-800">
              No {config.label.toLowerCase()} found
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              {search || statusFilter !== 'all' || extraFilterVal !== 'all'
                ? 'Try clearing your search or changing filters.'
                : `Create your first ${config.singular.toLowerCase()} record to get started.`}
            </p>
            {canWrite && !search && statusFilter === 'all' && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="btn-primary py-2 px-4 text-xs sm:text-sm mx-auto"
                >
                  <Plus className="h-4 w-4" />
                  Add {config.singular}
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (< 768px) */}
            <div className="md:hidden divide-y divide-slate-200">
              {records.map((r) => {
                const meta = config.mobileMeta(r)
                return (
                  <div key={r._id} className="p-3.5 space-y-2.5 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {config.getTitle(r)}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {config.getSubtitle(r)}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                          r.isActive
                            ? 'bg-navy-50 text-navy-800 border-navy-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {r.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      {meta.map((m) => (
                        <div key={m.label} className="min-w-0">
                          <span className="text-[11px] text-slate-400 block truncate">{m.label}</span>
                          <span className="font-semibold text-slate-800 truncate block">{m.value}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setViewingRecord(r)}
                        className="flex-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          className="flex-1 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center justify-center gap-1 transition-colors"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          aria-label={`Delete ${config.getTitle(r)}`}
                          className="rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-medium py-1.5 px-2.5 text-xs inline-flex items-center justify-center gap-1 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Desktop / Tablet Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[660px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    {config.columns.map((col) => (
                      <th
                        key={col.header}
                        className={`py-3 px-4 ${col.alignRight ? 'text-right' : ''}`}
                      >
                        {col.header}
                      </th>
                    ))}
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/80 transition-colors">
                      {config.columns.map((col) => {
                        const cell = col.render(r)
                        return (
                          <td
                            key={col.header}
                            className={`py-3 px-4 ${col.alignRight ? 'text-right tabular-nums' : ''}`}
                          >
                            {cell.badge !== undefined ? (
                              <span
                                className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                                  cell.badgeDark
                                    ? 'bg-navy-800 text-white border-navy-800'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {cell.badge}
                              </span>
                            ) : (
                              <div>
                                <p className={`font-medium text-slate-900 ${cell.mono ? 'font-mono text-xs' : ''}`}>
                                  {cell.primary}
                                </p>
                                {cell.secondary && (
                                  <p className="text-xs text-slate-500 mt-0.5">{cell.secondary}</p>
                                )}
                              </div>
                            )}
                          </td>
                        )
                      })}

                      <td className="py-3 px-4">
                        <span
                          className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            r.isActive
                              ? 'bg-navy-50 text-navy-800 border-navy-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {r.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(r)}
                            title="View Details"
                            className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              title="Edit"
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100 transition-colors"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(r)}
                              title="Delete"
                              className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-600">
              <span>
                Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ·{' '}
                {pagination.total} record(s)
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchRecords(pagination.page - 1)}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchRecords(pagination.page + 1)}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Form Modal */}
      <MasterFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        onSubmit={handleSubmit}
        title={editingRecord ? `Edit ${config.singular}` : `Add New ${config.singular}`}
        subtitle={editingRecord ? config.getTitle(editingRecord) : config.description}
        fields={config.fields}
        form={form}
        onChange={handleFieldChange}
        errors={formErrors}
        serverError={modalError}
        onClearServerError={() => setModalError('')}
        saving={saving}
        isEditing={Boolean(editingRecord)}
        lookups={lookups}
      />

      {/* View Detail Modal */}
      <MasterViewModal
        open={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        canEdit={canWrite}
        onEdit={viewingRecord ? () => openEditModal(viewingRecord) : undefined}
        title={viewingRecord ? config.getTitle(viewingRecord) : ''}
        subtitle={viewingRecord ? config.getSubtitle(viewingRecord) : ''}
        sections={viewingRecord ? config.buildViewSections(viewingRecord) : []}
      />
    </div>
  )
}

export default MasterCrudManager
