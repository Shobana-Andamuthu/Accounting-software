import React from 'react'
import { X, Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react'
import Alert from '../common/Alert'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

// ── 1. Budget Create / Edit Draft Modal ──────────────────────────────────────
export const BudgetFormModal = ({
  open,
  editing,
  form,
  setForm,
  errors,
  errMsg,
  saving,
  lookups,
  onClose,
  onSubmit,
}) => {
  if (!open) return null

  const lines = form.lines || []
  const costCentres = lookups.costCentres || []
  const accounts = lookups.accounts || []
  const companies = lookups.companies || []

  const totalAllocated = lines.reduce((s, l) => s + (Number(l.plannedAmount) || 0), 0)

  const updateLine = (idx, patch) => {
    setForm((f) => ({
      ...f,
      lines: (f.lines || []).map((l, i) => (i === idx ? { ...l, ...patch } : l)),
    }))
  }

  const addLine = () => {
    setForm((f) => ({
      ...f,
      lines: [
        ...(f.lines || []),
        {
          lineType: 'expense',
          costCentre: f.costCentre || costCentres[0]?._id || '',
          account: '',
          plannedAmount: '',
          notes: '',
        },
      ],
    }))
  }

  const removeLine = (idx) => {
    setForm((f) => ({
      ...f,
      lines: (f.lines || []).filter((_, i) => i !== idx),
    }))
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editing ? `Edit Budget — ${editing.budgetCode}` : 'Create New Budget'}
            </h3>
            <p className="text-xs text-slate-500">
              Assign financial year, period, cost centre &amp; line-item budget allocations
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          {errMsg && <Alert type="error" message={errMsg} />}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Budget Name *</label>
              <input
                type="text"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g., FY 2026-27 Operations & Production Budget"
                className="input-field py-2 text-xs sm:text-sm"
              />
              {errors.name && <p className="text-[11px] text-rose-600 mt-0.5">{errors.name}</p>}
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Budget Code (Optional)</label>
                <input
                  type="text"
                  value={form.budgetCode || ''}
                  onChange={(e) => setForm((f) => ({ ...f, budgetCode: e.target.value.toUpperCase() }))}
                  placeholder="Auto (BUD-2627-001)"
                  className="input-field py-2 text-xs sm:text-sm uppercase"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Budget Period *</label>
              <select
                value={form.periodType || 'yearly'}
                onChange={(e) => setForm((f) => ({ ...f, periodType: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly (Financial Year)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Financial Year *</label>
              <input
                type="text"
                value={form.financialYear || ''}
                onChange={(e) => setForm((f) => ({ ...f, financialYear: e.target.value }))}
                placeholder="2026-27"
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            {form.periodType === 'monthly' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Month *</label>
                <input
                  type="month"
                  value={form.month || new Date().toISOString().slice(0, 7)}
                  onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            )}

            {form.periodType === 'quarterly' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quarter *</label>
                <select
                  value={form.quarter || 'Q1'}
                  onChange={(e) => setForm((f) => ({ ...f, quarter: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="Q1">Q1 (Apr – Jun)</option>
                  <option value="Q2">Q2 (Jul – Sep)</option>
                  <option value="Q3">Q3 (Oct – Dec)</option>
                  <option value="Q4">Q4 (Jan – Mar)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Cost Centre</label>
              <select
                value={form.costCentre || ''}
                onChange={(e) => setForm((f) => ({ ...f, costCentre: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Select Primary Cost Centre</option>
                {costCentres.map((cc) => (
                  <option key={cc._id} value={cc._id}>{cc.code} — {cc.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company</label>
              <select
                value={form.company || ''}
                onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Default Company</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Scope</label>
              <input
                type="text"
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Assumptions or operational plan..."
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase text-slate-600">Budget Allocation Lines *</h4>
                <p className="text-[11px] text-slate-500">Total Allocated: <strong>{formatINR(totalAllocated)}</strong></p>
              </div>
              <button type="button" onClick={addLine} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
                <Plus className="h-3.5 w-3.5" /> Add Line
              </button>
            </div>

            {errors.lines && <p className="text-xs text-rose-600">{errors.lines}</p>}

            <div className="space-y-2.5">
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <select
                    value={line.lineType || 'expense'}
                    onChange={(e) => updateLine(idx, { lineType: e.target.value })}
                    className="input-field py-1.5 text-xs sm:col-span-2"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>

                  <select
                    value={line.costCentre || ''}
                    onChange={(e) => updateLine(idx, { costCentre: e.target.value })}
                    className="input-field py-1.5 text-xs sm:col-span-3"
                  >
                    <option value="">Cost Centre *</option>
                    {costCentres.map((cc) => (
                      <option key={cc._id} value={cc._id}>{cc.code} — {cc.name}</option>
                    ))}
                  </select>

                  <select
                    value={line.account || ''}
                    onChange={(e) => {
                      const acc = accounts.find((a) => a._id === e.target.value)
                      const autoType = acc && ['Income', 'Revenue'].includes(acc.accountType) ? 'income' : 'expense'
                      updateLine(idx, { account: e.target.value, lineType: autoType })
                    }}
                    className="input-field py-1.5 text-xs sm:col-span-4"
                  >
                    <option value="">Ledger Account *</option>
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>{a.code} — {a.name} ({a.accountType})</option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Amount (₹)"
                    value={line.plannedAmount ?? ''}
                    onChange={(e) => updateLine(idx, { plannedAmount: e.target.value })}
                    className="input-field py-1.5 text-xs sm:col-span-2"
                  />

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={lines.length <= 1}
                      onClick={() => removeLine(idx)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Saving...' : editing ? 'Save Draft Updates' : 'Create Draft Budget'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 2. Budget Detail & Revision History Modal ────────────────────────────────
export const BudgetDetailModal = ({ open, budget, canApprove, onClose, onOpenRevise }) => {
  if (!open || !budget) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {budget.budgetCode} — {budget.name} (v{budget.version || 1})
            </h3>
            <p className="text-xs text-slate-500">
              {budget.periodKey} · {formatDate(budget.periodStart)} to {formatDate(budget.periodEnd)} · Status: <strong>{budget.status}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canApprove && ['Approved', 'Active'].includes(budget.status) && (
              <button type="button" onClick={() => onOpenRevise(budget)} className="btn-secondary text-xs py-1.5 px-3">
                Revise Budget
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Allocated Budget</p>
              <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">{formatINR(budget.totalAllocatedBudget)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Actual Cost</p>
              <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5">{formatINR(budget.actualExpense)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Remaining</p>
              <p className={`text-sm sm:text-base font-bold mt-0.5 ${(budget.remainingBudget || 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {formatINR(budget.remainingBudget)}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Utilization</p>
              <p className="text-sm sm:text-base font-bold text-navy-800 mt-0.5">{budget.utilizationPct}%</p>
            </div>
          </div>

          {budget.rejectionReason && budget.status === 'Rejected' && (
            <Alert type="error" message={`Rejected by ${budget.rejectedByName || 'Admin'}: ${budget.rejectionReason}`} />
          )}

          <div>
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Line-Item Budget vs Actual Breakdown</h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Cost Centre</th>
                    <th className="p-2.5">Account</th>
                    <th className="p-2.5 text-right">Planned</th>
                    <th className="p-2.5 text-right">Actual</th>
                    <th className="p-2.5 text-right">Variance</th>
                    <th className="p-2.5 text-right">Util %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(budget.lines || []).map((l) => (
                    <tr key={l._id}>
                      <td className="p-2.5 uppercase font-semibold text-[11px]">{l.lineType}</td>
                      <td className="p-2.5">{l.costCentreCode} {l.costCentreName}</td>
                      <td className="p-2.5">{l.accountCode} {l.accountName}</td>
                      <td className="p-2.5 text-right font-medium">{formatINR(l.plannedAmount)}</td>
                      <td className="p-2.5 text-right">{formatINR(l.actualAmount)}</td>
                      <td className={`p-2.5 text-right font-semibold ${l.variance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {formatINR(l.variance)} ({l.variancePct}%)
                      </td>
                      <td className="p-2.5 text-right font-bold">{l.utilizationPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Revision History</h4>
            <div className="space-y-2">
              {[...(budget.revisions || [])].reverse().map((rev, idx) => (
                <div key={rev._id || idx} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>v{rev.version}</strong> — {rev.summary} (By {rev.editedByName || 'User'})
                  </span>
                  <span className="text-slate-600">
                    {formatINR(rev.previousTotal)} → <strong>{formatINR(rev.newTotal)}</strong> · {formatDate(rev.editedAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 3. Approve / Reject / Revise Budget Action Modal ─────────────────────────
export const BudgetActionModal = ({ open, mode, budget, form, setForm, saving, errMsg, onClose, onSubmit }) => {
  if (!open || !budget) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {mode === 'approve'
              ? `Approve Budget ${budget.budgetCode}`
              : mode === 'reject'
                ? `Reject Budget ${budget.budgetCode}`
                : `Revise Approved Budget ${budget.budgetCode}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        {errMsg && <Alert type="error" message={errMsg} />}
        <form onSubmit={onSubmit} className="space-y-3.5">
          {mode === 'approve' && (
            <>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.activateImmediately !== false}
                  onChange={(e) => setForm((f) => ({ ...f, activateImmediately: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                Activate Budget immediately upon approval (used in Cost Analysis)
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Approval Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={form.approvalNotes || ''}
                  onChange={(e) => setForm((f) => ({ ...f, approvalNotes: e.target.value }))}
                  className="input-field py-2 text-xs"
                />
              </div>
            </>
          )}

          {mode === 'reject' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rejection Reason *</label>
              <textarea
                rows={3}
                value={form.rejectionReason || ''}
                onChange={(e) => setForm((f) => ({ ...f, rejectionReason: e.target.value }))}
                placeholder="Explain why the budget needs revision..."
                className="input-field py-2 text-xs"
              />
            </div>
          )}

          {mode === 'revise' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Revision Summary / Justification *</label>
                <input
                  type="text"
                  value={form.revisionSummary || ''}
                  onChange={(e) => setForm((f) => ({ ...f, revisionSummary: e.target.value }))}
                  placeholder="e.g., Q3 emergency capacity increase"
                  className="input-field py-2 text-xs"
                />
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(form.lines || []).map((l, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs">
                    <span className="truncate flex-1">{l.costCentreCode} · {l.accountName}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={l.plannedAmount}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          lines: f.lines.map((ln, i) => (i === idx ? { ...ln, plannedAmount: e.target.value } : ln)),
                        }))
                      }
                      className="input-field py-1 px-2 text-xs w-28"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Processing...' : mode === 'approve' ? 'Confirm Approval' : mode === 'reject' ? 'Reject Budget' : 'Save New Revision'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 4. Cost Centre Create / Edit Modal ───────────────────────────────────────
export const CostCentreFormModal = ({ open, editing, form, setForm, errMsg, saving, lookups, onClose, onSubmit }) => {
  if (!open) return null

  const accounts = lookups.accounts || []
  const employees = lookups.employees || []
  const existingCentres = (lookups.costCentres || []).filter((c) => !editing || c._id !== editing._id)
  const selectedAccIds = form.mappedAccounts || []

  const toggleAccount = (id) => {
    setForm((f) => {
      const cur = f.mappedAccounts || []
      return {
        ...f,
        mappedAccounts: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editing ? `Edit Cost Centre — ${editing.code}` : 'Create Cost Centre'}
            </h3>
            <p className="text-xs text-slate-500">Define department/branch scope, hierarchy &amp; mapped Chart of Accounts</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          {errMsg && <Alert type="error" message={errMsg} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cost Centre Name *</label>
              <input
                type="text"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g., Chennai Manufacturing Plant"
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code (Optional, Auto if empty)</label>
              <input
                type="text"
                value={form.code || ''}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="CC-001"
                className="input-field py-2 text-xs sm:text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={form.department || ''}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="e.g., Production / Sales / IT"
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch / Location</label>
              <input
                type="text"
                value={form.branch || ''}
                onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
                placeholder="e.g., Chennai HQ"
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Responsible Manager</label>
              <select
                value={form.manager || ''}
                onChange={(e) => setForm((f) => ({ ...f, manager: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Select Manager</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>{e.name} ({e.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Parent Cost Centre</label>
              <select
                value={form.parentCostCentre || ''}
                onChange={(e) => setForm((f) => ({ ...f, parentCostCentre: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">None (Top-Level Cost Centre)</option>
                {existingCentres.map((c) => (
                  <option key={c._id} value={c._id}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <input
                type="text"
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Map Ledger Accounts (Actual expenses/income in these accounts roll into this Cost Centre)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5 bg-slate-50">
              {accounts.map((acc) => (
                <label key={acc._id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer truncate">
                  <input
                    type="checkbox"
                    checked={selectedAccIds.includes(acc._id)}
                    onChange={() => toggleAccount(acc._id)}
                    className="rounded border-slate-300"
                  />
                  <span className="truncate">{acc.code} — {acc.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Saving...' : editing ? 'Update Cost Centre' : 'Create Cost Centre'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 5. Cost Centre Details Modal ─────────────────────────────────────────────
export const CostCentreDetailModal = ({ open, detail, onClose }) => {
  if (!open || !detail?.record) return null
  const cc = detail.record
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">{cc.code} — {cc.name}</h3>
            <p className="text-xs text-slate-500">
              {cc.department || 'General'} · {cc.branch || 'All Branches'} · Manager: {cc.managerName || 'Unassigned'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Allocated Budget</p>
              <p className="text-sm sm:text-base font-bold mt-0.5">{formatINR(cc.allocatedBudget)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Actual Spending</p>
              <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5">{formatINR(cc.actualSpending)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Remaining</p>
              <p className={`text-sm sm:text-base font-bold mt-0.5 ${(cc.remainingBudget || 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {formatINR(cc.remainingBudget)}
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Utilization</p>
              <p className="text-sm sm:text-base font-bold text-navy-800 mt-0.5">{cc.utilizationPct || 0}%</p>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Mapped Account Actuals</h4>
            {(detail.accountBreakdown || []).length === 0 ? (
              <p className="text-xs text-slate-500">No ledger accounts mapped to this cost centre yet.</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2.5">Code</th>
                      <th className="p-2.5">Account</th>
                      <th className="p-2.5 text-right">Actual Expense</th>
                      <th className="p-2.5 text-right">Actual Income</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.accountBreakdown.map((a) => (
                      <tr key={a.accountId}>
                        <td className="p-2.5 font-mono">{a.code}</td>
                        <td className="p-2.5 font-medium">{a.name}</td>
                        <td className="p-2.5 text-right">{formatINR(a.actualExpense)}</td>
                        <td className="p-2.5 text-right text-emerald-700">{formatINR(a.actualIncome)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
