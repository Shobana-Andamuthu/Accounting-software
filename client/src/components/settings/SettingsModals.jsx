import React, { useState, useEffect } from 'react'
import {
  X,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Lock,
  RotateCcw,
  Calendar,
} from 'lucide-react'
import Alert from '../common/Alert'
import { formatDate } from '../../utils/helpers'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const ModalShell = ({ title, subtitle, onClose, maxWidth = 'max-w-lg', children }) => (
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
 * 1. Create / Edit Financial Year Modal
 * ==========================================================================*/
export const FinancialYearFormModal = ({ mode = 'create', initialFy, onClose, onSaved }) => {
  const isEdit = mode === 'edit' && Boolean(initialFy?._id)
  const [form, setForm] = useState({
    name: initialFy?.name || '',
    code: initialFy?.code || '',
    startDate: initialFy?.startDate ? String(initialFy.startDate).slice(0, 10) : '',
    endDate: initialFy?.endDate ? String(initialFy.endDate).slice(0, 10) : '',
    isCurrent: Boolean(initialFy?.isCurrent),
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setForm((p) => ({ ...p, [name]: type === 'checkbox' ? checked : value }))
    if (errors[name]) setErrors((p) => ({ ...p, [name]: '' }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    const next = {}
    if (!form.name.trim()) next.name = 'Financial year name is required'
    if (!form.code.trim()) next.code = 'Financial year code is required'
    if (!form.startDate) next.startDate = 'Start date is required'
    if (!form.endDate) next.endDate = 'End date is required'
    if (form.startDate && form.endDate && new Date(form.endDate) <= new Date(form.startDate)) {
      next.endDate = 'End date must be after start date'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await onSaved(form, initialFy?._id)
    } catch (err) {
      setServerError(err?.response?.data?.message || err?.message || 'Failed to save financial year.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell
      title={isEdit ? `Edit Financial Year — ${initialFy?.code}` : 'Create Financial Year'}
      subtitle="Configure custom accounting start and end dates (no fixed April–March lock)"
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      {serverError && (
        <div className="mb-4">
          <Alert type="error" message={serverError} onClose={() => setServerError('')} />
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Financial Year Name <span className="text-red-500">*</span></label>
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g., Financial Year 2027-28"
              className={`input-field ${errors.name ? 'border-red-400' : ''}`}
            />
            {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="label">FY Code <span className="text-red-500">*</span></label>
            <input
              name="code"
              value={form.code}
              onChange={handleChange}
              placeholder="e.g., FY-2027-28"
              className={`input-field uppercase font-mono ${errors.code ? 'border-red-400' : ''}`}
            />
            {errors.code && <p className="text-xs text-red-600 mt-1">{errors.code}</p>}
          </div>

          <div>
            <label className="label">Start Date <span className="text-red-500">*</span></label>
            <input
              name="startDate"
              type="date"
              value={form.startDate}
              onChange={handleChange}
              className={`input-field ${errors.startDate ? 'border-red-400' : ''}`}
            />
            {errors.startDate && <p className="text-xs text-red-600 mt-1">{errors.startDate}</p>}
          </div>

          <div>
            <label className="label">End Date <span className="text-red-500">*</span></label>
            <input
              name="endDate"
              type="date"
              value={form.endDate}
              onChange={handleChange}
              className={`input-field ${errors.endDate ? 'border-red-400' : ''}`}
            />
            {errors.endDate && <p className="text-xs text-red-600 mt-1">{errors.endDate}</p>}
          </div>
        </div>

        {!isEdit && (
          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              name="isCurrent"
              checked={form.isCurrent}
              onChange={handleChange}
              className="h-4 w-4 rounded border-slate-300 text-navy-800"
            />
            <span>Set as current active financial year immediately</span>
          </label>
        )}

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Save Changes' : 'Create Financial Year'}
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

/* ============================================================================
 * 2. Financial Year Closing Modal (Checklist + Trial Balance/P&L + Confirm)
 * ==========================================================================*/
export const FinancialYearCloseModal = ({ fy, preview, loading, onClose, onConfirmClose }) => {
  const [nextFinancialYearId, setNextFinancialYearId] = useState('')
  const [carryForwardBalances, setCarryForwardBalances] = useState(true)
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (preview?.eligibleNextYears?.length > 0) {
      setNextFinancialYearId(preview.eligibleNextYears[0]._id)
    }
  }, [preview])

  const handleCloseFy = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await onConfirmClose(fy._id, { nextFinancialYearId: nextFinancialYearId || null, carryForwardBalances, notes })
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to close financial year.')
    } finally {
      setSubmitting(false)
    }
  }

  const chk = preview?.checklist || {}
  const blockers = preview?.blockers || []
  const warnings = preview?.warnings || []

  return (
    <ModalShell
      title={`Close Financial Year — ${fy?.code}`}
      subtitle="Verify Trial Balance, P&L, Balance Sheet and carry forward closing balances"
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      {loading ? (
        <div className="py-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-navy-700 mx-auto" />
          <p className="text-xs text-slate-500 mt-2">Running Trial Balance, P&amp;L &amp; Balance Sheet verification…</p>
        </div>
      ) : (
        <form onSubmit={handleCloseFy} className="space-y-4">
          {error && <Alert type="error" message={error} onClose={() => setError('')} />}

          {blockers.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Closing Blocked Until Resolved:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {blockers.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Audit Notice:
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Checklist & Financial Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Period Trial Balance Turnover</span>
              <p className="font-bold text-slate-900 mt-1">
                Dr {formatINR(chk.periodTotals?.totalDebit)} / Cr {formatINR(chk.periodTotals?.totalCredit)}
              </p>
              <span className={`inline-flex items-center gap-1 mt-1 font-semibold ${chk.periodBalanced ? 'text-emerald-700' : 'text-red-600'}`}>
                {chk.periodBalanced ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                {chk.periodBalanced ? 'Period Debit & Credit Balanced' : 'Period Out of Balance'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Draft Journals Check</span>
              <p className="font-bold text-slate-900 mt-1">{chk.draftJournalsCount || 0} draft entry(ies) in period</p>
              <span className={`text-[11px] font-medium ${chk.draftJournalsCount === 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {chk.draftJournalsCount === 0 ? 'All journal vouchers finalized' : 'Post or clean drafts before closing'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Net Profit / Loss</span>
              <p className={`text-base font-bold mt-1 ${(chk.netProfitLoss || 0) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {formatINR(chk.netProfitLoss)}
              </p>
              <span className="text-slate-500">Transfers to Retained Earnings on close</span>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-500 block">Balance Sheet Snapshot</span>
              <p className="font-bold text-slate-900 mt-1">Assets: {formatINR(chk.totalAssets)}</p>
              <span className="text-slate-500">{chk.carryForwardAccountsCount || 0} Balance Sheet account(s) eligible</span>
            </div>
          </div>

          {/* Carry forward options */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={carryForwardBalances}
                onChange={(e) => setCarryForwardBalances(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-navy-800"
              />
              <span>Carry forward eligible Balance Sheet closing balances to next Financial Year</span>
            </label>

            {carryForwardBalances && (
              <div>
                <label className="label">Target Next Financial Year</label>
                <select
                  value={nextFinancialYearId}
                  onChange={(e) => setNextFinancialYearId(e.target.value)}
                  className="input-field text-xs sm:text-sm"
                >
                  <option value="">None selected (verify carry-forward summary only)</option>
                  {(preview?.eligibleNextYears || []).map((ny) => (
                    <option key={ny._id} value={ny._id}>
                      {ny.name} ({ny.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="label">Closing Notes (Optional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Year-end audit sign-off remarks…"
                className="input-field text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!preview?.eligibleToClose || submitting}
              className="btn-primary disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Confirm &amp; Close Financial Year
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  )
}

/* ============================================================================
 * 3. Reopen Closed Financial Year Modal (Mandatory Audit Reason)
 * ==========================================================================*/
export const FinancialYearReopenModal = ({ fy, onClose, onConfirmReopen }) => {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (reason.trim().length < 5) {
      setError('Please enter a detailed audit reason (minimum 5 characters).')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await onConfirmReopen(fy._id, reason.trim())
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to reopen financial year.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalShell
      title={`Reopen Closed Financial Year — ${fy?.code}`}
      subtitle="Requires Admin authorization and records an immutable audit trail"
      onClose={onClose}
      maxWidth="max-w-md"
    >
      {error && (
        <div className="mb-4">
          <Alert type="error" message={error} onClose={() => setError('')} />
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Reopening allows adjustments to <strong>{fy?.name}</strong>. Historical posted vouchers remain preserved; all reopening activity is logged under Settings Audit History.
        </div>
        <div>
          <label className="label">Mandatory Reopening Reason <span className="text-red-500">*</span></label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Statutory audit adjustment requested for depreciation correction"
            className="input-field"
          />
        </div>
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            Authorize Reopen
          </button>
        </div>
      </form>
    </ModalShell>
  )
}

/* ============================================================================
 * 4. Financial Year History Drawer/Modal
 * ==========================================================================*/
export const FinancialYearHistoryModal = ({ years = [], auditLogs = [], onClose }) => (
  <ModalShell
    title="Financial Year Closing & Audit History"
    subtitle="Chronological record of FY creation, closing snapshots & authorized reopenings"
    onClose={onClose}
    maxWidth="max-w-2xl"
  >
    <div className="space-y-5">
      {years.map((y) => (
        <div key={y._id} className="border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-navy-700" />
              <span className="font-bold text-slate-900">{y.name}</span>
              <span className="font-mono text-slate-500">({y.code})</span>
            </div>
            <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-100 text-slate-700">
              {y.status}
            </span>
          </div>
          {y.history?.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-slate-100">
              {y.history.map((ev, idx) => (
                <div key={idx} className="flex items-start justify-between gap-2 text-slate-600">
                  <div>
                    <span className="font-semibold uppercase text-navy-800">{ev.action}</span>: {ev.details}
                    {ev.reason && <p className="text-amber-700 italic">Reason: {ev.reason}</p>}
                  </div>
                  <span className="text-slate-400 flex-shrink-0">{formatDate(ev.performedAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {auditLogs.length > 0 && (
        <div>
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
            Audit Log Trail ({auditLogs.length})
          </h4>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div key={log._id} className="flex justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                <span className="text-slate-700">
                  <strong className="uppercase">{log.action}</strong> — {log.details}
                </span>
                <span className="text-slate-400 flex-shrink-0">{formatDate(log.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  </ModalShell>
)

export const ConfirmDialog = ({ title, message, confirmLabel = 'Confirm Change', loading = false, onClose, onConfirm }) => (
  <ModalShell title={title} onClose={onClose} maxWidth="max-w-md">
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-full bg-amber-100 text-amber-600 flex-shrink-0">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-slate-600">{message}</p>
      </div>
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
        <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
        <button type="button" disabled={loading} onClick={onConfirm} className="btn-primary">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </div>
  </ModalShell>
)
