import React, { useEffect, useState } from 'react'
import { X, Plus, Trash2, Upload, Eye, Download, Printer, CheckCircle2, XCircle, AlertTriangle, FileText } from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'
import expenseService from '../../services/expenseService'

const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/* ── 1. Create / Edit Expense or Multi-Line Reimbursement Modal ──────────────── */
export const ExpenseFormModal = ({
  open,
  editing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  canManageOthers,
  onSave,
  onClose,
}) => {
  if (!open) return null
  const isReimbursement = form.recordType === 'reimbursement'
  const categories = lookups.categories || []
  const expenseAccounts = lookups.expenseAccounts?.length ? lookups.expenseAccounts : lookups.accounts || []
  const banks = lookups.banks || []
  const employees = lookups.employees || []
  const items = form.items || []

  const totalLineAmount = items.length
    ? round2(items.reduce((s, i) => s + Number(i.amount || 0), 0))
    : Number(form.amount || 0)

  const addLineItem = () => {
    setForm((p) => ({
      ...p,
      items: [
        ...(p.items || []),
        { title: '', category: p.category || 'Travel', description: '', amount: '' },
      ],
    }))
  }

  const updateLine = (idx, field, val) => {
    setForm((p) => ({
      ...p,
      items: (p.items || []).map((it, i) => (i === idx ? { ...it, [field]: val } : it)),
    }))
  }

  const removeLine = (idx) => {
    setForm((p) => ({
      ...p,
      items: (p.items || []).filter((_, i) => i !== idx),
    }))
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setForm((p) => ({
        ...p,
        pendingReceipt: {
          originalName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: reader.result,
          sizeBytes: file.size,
        },
      }))
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editing
                ? `Edit ${editing.expenseNumber}`
                : isReimbursement
                  ? 'New Employee Reimbursement Claim'
                  : 'New Expense Record'}
            </h3>
            <p className="text-xs text-slate-500">
              Includes receipt attachment, ledger account mapping &amp; approval submission
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="label text-xs sm:text-sm">Title *</label>
              <input
                type="text"
                value={form.title || ''}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder={isReimbursement ? 'Client Travel Claim' : 'Monthly Office Rent'}
                className={`input-field py-2 text-xs sm:text-sm ${errors.title ? 'input-error' : ''}`}
              />
              {errors.title && <p className="error-text text-xs">{errors.title}</p>}
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Category *</label>
              <select
                value={form.category || ''}
                onChange={(e) => {
                  const found = categories.find((c) => c.name === e.target.value)
                  setForm((p) => ({
                    ...p,
                    category: e.target.value,
                    categoryId: found?._id || '',
                    expenseAccount: found?.defaultLedgerAccount?._id || p.expenseAccount || '',
                  }))
                }}
                className={`input-field py-2 text-xs sm:text-sm ${errors.category ? 'input-error' : ''}`}
              >
                <option value="">Select Category...</option>
                {categories.map((c) => (
                  <option key={c._id} value={c.name}>{c.name}</option>
                ))}
              </select>
              {errors.category && <p className="error-text text-xs">{errors.category}</p>}
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Expense Date *</label>
              <input
                type="date"
                value={form.expenseDate || ''}
                onChange={(e) => setForm((p) => ({ ...p, expenseDate: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            {items.length === 0 && (
              <div>
                <label className="label text-xs sm:text-sm">Amount (₹) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.amount ? 'input-error' : ''}`}
                  placeholder="0.00"
                />
                {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
              </div>
            )}

            <div>
              <label className="label text-xs sm:text-sm">Expense Ledger Account</label>
              <select
                value={form.expenseAccount || ''}
                onChange={(e) => setForm((p) => ({ ...p, expenseAccount: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Default General Operating Expenses</option>
                {expenseAccounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Preferred Payment Method</label>
              <select
                value={form.preferredPaymentMode || 'Bank Transfer (NEFT/RTGS)'}
                onChange={(e) => setForm((p) => ({ ...p, preferredPaymentMode: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                {['Bank Transfer (NEFT/RTGS)', 'Cash', 'UPI', 'Cheque', 'Corporate Card', 'Other'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Preferred Bank / Cash Account</label>
              <select
                value={form.preferredBankAccountId || ''}
                onChange={(e) => setForm((p) => ({ ...p, preferredBankAccountId: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Select at Payment Stage / Cash</option>
                {banks.map((b) => (
                  <option key={b._id} value={b._id}>{b.accountName} ({formatINR(b.currentBalance)})</option>
                ))}
              </select>
            </div>

            {canManageOthers && (
              <div>
                <label className="label text-xs sm:text-sm">Employee / Submitter</label>
                <select
                  value={form.employee || ''}
                  onChange={(e) => setForm((p) => ({ ...p, employee: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Current Logged-in User</option>
                  {employees.map((emp) => (
                    <option key={emp._id} value={emp._id}>{emp.name} ({emp.role})</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Multi-Line Items for Reimbursements / Split Expenses */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Itemized Breakdown (Optional multi-line reimbursement entries)
              </span>
              <button
                type="button"
                onClick={addLineItem}
                className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Add Line
              </button>
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                <input
                  type="text"
                  value={it.title}
                  onChange={(e) => updateLine(idx, 'title', e.target.value)}
                  placeholder="Line description"
                  className="input-field py-1.5 text-xs sm:col-span-5"
                />
                <select
                  value={it.category}
                  onChange={(e) => updateLine(idx, 'category', e.target.value)}
                  className="input-field py-1.5 text-xs sm:col-span-4"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c.name}>{c.name}</option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 sm:col-span-3">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={it.amount}
                    onChange={(e) => updateLine(idx, 'amount', e.target.value)}
                    placeholder="₹ Amount"
                    className="input-field py-1.5 text-xs flex-1"
                  />
                  <button type="button" onClick={() => removeLine(idx)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {items.length > 0 && (
              <div className="text-right text-xs font-bold text-slate-900">
                Claim Total: {formatINR(totalLineAmount)}
              </div>
            )}
          </div>

          <div>
            <label className="label text-xs sm:text-sm">Description / Business Justification</label>
            <textarea
              rows="2"
              value={form.description || ''}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Expense notes, vendor or client purpose..."
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>

          {/* Receipt File Upload */}
          <div className="rounded-xl border border-dashed border-slate-300 p-3.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">Upload Bill / Receipt (PNG, JPEG, WEBP, PDF · Max 3 MB)</p>
              <p className="text-[11px] text-slate-500 truncate">
                {form.pendingReceipt ? `Selected: ${form.pendingReceipt.originalName}` : 'Optional supporting voucher document'}
              </p>
            </div>
            <label className="btn-secondary text-xs py-1.5 px-3 cursor-pointer inline-flex items-center gap-1.5 shrink-0">
              <Upload className="h-3.5 w-3.5" /> Choose File
              <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleFileSelect} className="hidden" />
            </label>
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary text-xs sm:text-sm py-2 px-4">Cancel</button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(false)}
            className="btn-secondary text-xs sm:text-sm py-2 px-4"
          >
            Save as Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(true)}
            className="btn-primary text-xs sm:text-sm py-2 px-5 inline-flex items-center gap-1.5"
          >
            {saving && <LoadingSpinner size="sm" />}
            Submit for Approval
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── 2. Expense Detail & Receipt Preview Modal ───────────────────────────────── */
export const ExpenseDetailModal = ({ open, record, canApprove, onUploadReceipt, onReversePayment, onClose }) => {
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewMime, setPreviewMime] = useState('')
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  if (!open || !record) return null

  const handleViewAttachment = async (att) => {
    try {
      const res = await expenseService.fetchReceiptBlob(record._id, att._id)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      const url = URL.createObjectURL(res.data)
      setPreviewMime(att.mimeType)
      setPreviewUrl(url)
    } catch {
      // ignore cleanly
    }
  }

  const handleQuickUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      setUploading(true)
      try {
        await onUploadReceipt(record._id, {
          originalName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: reader.result,
        })
      } finally {
        setUploading(false)
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 font-mono">
              {record.expenseNumber} — {record.title}
            </h3>
            <p className="text-xs text-slate-500">
              {record.category} · {record.employeeName} · Status: <strong>{record.status}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div><span className="text-slate-500 block">Amount</span><strong>{formatINR(record.amount)}</strong></div>
            <div><span className="text-slate-500 block">Paid</span><strong className="text-emerald-700">{formatINR(record.paidAmount)}</strong></div>
            <div><span className="text-slate-500 block">Balance</span><strong className="text-amber-700">{formatINR(record.balanceAmount)}</strong></div>
            <div><span className="text-slate-500 block">Expense Date</span><strong>{formatDate(record.expenseDate)}</strong></div>
          </div>

          {record.rejectionReason && (
            <Alert type="error" message={`Rejected by ${record.rejectedByName || 'Approver'}: ${record.rejectionReason}`} />
          )}
          {record.approvedByName && record.status === 'Approved' && (
            <Alert type="success" message={`Approved by ${record.approvedByName} on ${formatDate(record.approvedAt)}`} />
          )}

          {record.description && (
            <div className="border border-slate-200 rounded-xl p-3 text-slate-700">
              <strong>Notes: </strong>{record.description}
            </div>
          )}

          {/* Receipts */}
          <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">Attached Receipts ({record.attachments?.length || 0})</span>
              <label className="btn-secondary text-xs py-1 px-2.5 cursor-pointer inline-flex items-center gap-1">
                <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Add Receipt'}
                <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleQuickUpload} className="hidden" />
              </label>
            </div>
            {(record.attachments || []).length === 0 ? (
              <p className="text-slate-400">No receipts uploaded yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {record.attachments.map((att) => (
                  <button
                    key={att._id}
                    type="button"
                    onClick={() => handleViewAttachment(att)}
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <FileText className="h-3.5 w-3.5" /> {att.originalName} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                  </button>
                ))}
              </div>
            )}
            {previewUrl && (
              <div className="mt-2 border border-slate-200 rounded-xl p-2 bg-slate-50">
                {previewMime === 'application/pdf' ? (
                  <iframe title="Receipt Preview" src={previewUrl} className="w-full h-72 rounded-lg" />
                ) : (
                  <img src={previewUrl} alt="Receipt" className="max-h-72 mx-auto rounded-lg object-contain" />
                )}
              </div>
            )}
          </div>

          {/* Payment History */}
          {(record.payments || []).length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-800">
                Payment History
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3">Payment #</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Method &amp; Account</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {record.payments.map((p) => (
                      <tr key={p._id} className={p.isReversed ? 'opacity-50 line-through' : ''}>
                        <td className="py-2 px-3 font-mono font-semibold">{p.paymentNumber}</td>
                        <td className="py-2 px-3">{formatDate(p.paymentDate)}</td>
                        <td className="py-2 px-3">{p.paymentMode} · {p.bankAccountName}</td>
                        <td className="py-2 px-3 text-right font-semibold">{formatINR(p.amount)}</td>
                        <td className="py-2 px-3 text-right">
                          {canApprove && !p.isReversed && (
                            <button
                              type="button"
                              onClick={() => onReversePayment(record._id, p)}
                              className="text-rose-600 hover:underline font-semibold"
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── 3. Approve / Reject Modal ───────────────────────────────────────────────── */
export const ApprovalActionModal = ({ open, record, mode, form, setForm, saving, err, onClearErr, onSubmit, onClose }) => {
  if (!open || !record) return null
  const isReject = mode === 'reject'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {isReject ? `Reject ${record.expenseNumber}` : `Approve ${record.expenseNumber}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>

        {err && <Alert type="error" message={err} onClose={onClearErr} />}

        <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
          <div><strong>{record.title}</strong> ({record.category})</div>
          <div>Submitted by: {record.employeeName} · Amount: <strong>{formatINR(record.amount)}</strong></div>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          {isReject ? (
            <div>
              <label className="label text-xs">Rejection Reason *</label>
              <textarea
                rows="3"
                required
                value={form.rejectionReason || ''}
                onChange={(e) => setForm((p) => ({ ...p, rejectionReason: e.target.value }))}
                placeholder="Provide clear reason for rejection..."
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="label text-xs">Approval Notes (Optional)</label>
                <input
                  type="text"
                  value={form.approvalNotes || ''}
                  onChange={(e) => setForm((p) => ({ ...p, approvalNotes: e.target.value }))}
                  placeholder="Verified bills & business purpose"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.postAccrual)}
                  onChange={(e) => setForm((p) => ({ ...p, postAccrual: e.target.checked }))}
                />
                Accrue unpaid expense liability into Accounting Ledger now
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button
              type="submit"
              disabled={saving}
              className={`rounded-xl text-xs font-semibold py-2 px-4 inline-flex items-center gap-1.5 text-white ${
                isReject ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {saving && <LoadingSpinner size="sm" />}
              {isReject ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {isReject ? 'Confirm Rejection' : 'Approve Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 4. Process Expense / Reimbursement Payment Modal (with Confirmation) ──── */
export const PayExpenseModal = ({ open, record, form, setForm, saving, err, onClearErr, lookups, onConfirmPost, onClose }) => {
  const [confirming, setConfirming] = useState(false)
  if (!open || !record) return null

  const banks = lookups.banks || []
  const selectedBank = banks.find((b) => String(b._id) === String(form.bankAccountId))

  const handleClose = () => {
    setConfirming(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">Process Payment — {record.expenseNumber}</h3>
            <p className="text-xs text-slate-500">Posts synced Accounting Ledger &amp; Banking transaction</p>
          </div>
          <button type="button" onClick={handleClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
          {err && <Alert type="error" message={err} onClose={onClearErr} />}

          {confirming ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Confirm Payment Posting
              </div>
              <p className="text-slate-600">
                Pay <strong>{formatINR(form.amount)}</strong> for {record.expenseNumber} ({record.title}) from{' '}
                <strong>{selectedBank ? selectedBank.accountName : 'Cash in Hand'}</strong>?
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Payment Amount (₹) * (Max {formatINR(record.balanceAmount)})</label>
                <input
                  type="number"
                  min="0.01"
                  max={record.balanceAmount}
                  step="0.01"
                  value={form.amount ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Payment Date *</label>
                <input
                  type="date"
                  value={form.paymentDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Payment Mode</label>
                <select
                  value={form.paymentMode || 'Bank Transfer (NEFT/RTGS)'}
                  onChange={(e) => setForm((p) => ({ ...p, paymentMode: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {['Bank Transfer (NEFT/RTGS)', 'Cash', 'UPI', 'Cheque', 'Corporate Card', 'Other'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label text-xs">Pay From Bank / Cash Account</label>
                <select
                  value={form.bankAccountId || ''}
                  onChange={(e) => setForm((p) => ({ ...p, bankAccountId: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Cash in Hand (Default Drawer)</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>{b.accountName} ({formatINR(b.currentBalance)})</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label text-xs">Reference / UTR / Cheque No.</label>
                <input
                  type="text"
                  value={form.reference || ''}
                  onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))}
                  placeholder="Optional payment reference"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label text-xs">Notes</label>
                <input
                  type="text"
                  value={form.notes || ''}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          {confirming ? (
            <>
              <button type="button" onClick={() => setConfirming(false)} disabled={saving} className="btn-secondary text-xs py-2 px-4">Back</button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await onConfirmPost()
                  if (ok) setConfirming(false)
                }}
                className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5"
              >
                {saving && <LoadingSpinner size="sm" />}
                Confirm &amp; Pay
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={handleClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
              <button
                type="button"
                disabled={!form.amount || Number(form.amount) <= 0}
                onClick={() => setConfirming(true)}
                className="btn-primary text-xs py-2 px-5"
              >
                Review &amp; Pay
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── 5. Configurable Expense Categories Modal ────────────────────────────────── */
export const CategoryConfigModal = ({ open, form, setForm, categories, expenseAccounts, saving, err, onClearErr, onCreate, onClose }) => {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-base font-bold text-slate-900">Expense Categories &amp; Ledger Mapping</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {err && <Alert type="error" message={err} onClose={onClearErr} />}

          <form onSubmit={onCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <input
              type="text"
              required
              value={form.code || ''}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="Code (e.g. CLOUD)"
              className="input-field py-2 text-xs font-mono uppercase"
            />
            <input
              type="text"
              required
              value={form.name || ''}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Category Name"
              className="input-field py-2 text-xs"
            />
            <select
              value={form.defaultLedgerAccount || ''}
              onChange={(e) => setForm((p) => ({ ...p, defaultLedgerAccount: e.target.value }))}
              className="input-field py-2 text-xs"
            >
              <option value="">Default Ledger Account</option>
              {expenseAccounts.map((a) => (
                <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
              ))}
            </select>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-3 inline-flex items-center justify-center gap-1">
              <Plus className="h-3.5 w-3.5" /> Add Category
            </button>
          </form>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="py-2 px-3">Code</th>
                  <th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Default Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(categories || []).map((c) => (
                  <tr key={c._id}>
                    <td className="py-2 px-3 font-mono font-semibold">{c.code}</td>
                    <td className="py-2 px-3 font-medium">{c.name}</td>
                    <td className="py-2 px-3 text-slate-500">
                      {c.defaultLedgerAccount ? `${c.defaultLedgerAccount.code} - ${c.defaultLedgerAccount.name}` : 'General Operating Expenses'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── 6. Expense Summary Reports Modal (Excel CSV & PDF/Print) ────────────────── */
export const ExpenseReportsModal = ({ open, reportData, onClose }) => {
  if (!open || !reportData) return null
  const { reports, transactions = [] } = reportData

  const exportCsv = () => {
    const headers = ['Number,Type,Date,Title,Category,Employee,Amount,Paid,Balance,Status']
    const rows = transactions.map((t) =>
      [
        t.expenseNumber,
        t.recordType,
        formatDate(t.expenseDate),
        `"${String(t.title || '').replace(/"/g, '""')}"`,
        t.category,
        `"${String(t.employeeName || '').replace(/"/g, '""')}"`,
        t.amount,
        t.paidAmount,
        t.balanceAmount,
        t.status,
      ].join(',')
    )
    const blob = new Blob([[...headers, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'expenses-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    const catRows = (reports?.byCategory || [])
      .map((c) => `<tr><td style="padding:7px;border:1px solid #cbd5e1">${esc(c.category)}</td><td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${c.count}</td><td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(c.totalAmount))}</td><td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(c.paidAmount))}</td></tr>`)
      .join('')
    const win = window.open('', '_blank', 'width=860,height=680')
    if (!win) return
    win.document.write(`<!DOCTYPE html><html><head><title>Expense Summary Report</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}th{background:#f1f5f9;padding:8px;border:1px solid #cbd5e1;text-align:left}</style></head><body><h1 style="margin:0;font-size:18px">Expense Summary Report</h1><table><thead><tr><th>Category</th><th style="text-align:right">Count</th><th style="text-align:right">Approved / Total</th><th style="text-align:right">Paid</th></tr></thead><tbody>${catRows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">Category, Employee &amp; Period Expense Reports</h3>
            <p className="text-xs text-slate-500">Approved &amp; Paid operational expenses and reimbursements</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"><Printer className="h-3.5 w-3.5" /> PDF / Print</button>
            <button type="button" onClick={exportCsv} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1"><Download className="h-3.5 w-3.5" /> Export Excel (CSV)</button>
            <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"><X className="h-4 w-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold">By Category</div>
            <table className="w-full text-left">
              <tbody className="divide-y divide-slate-100">
                {(reports?.byCategory || []).map((c) => (
                  <tr key={c.category}>
                    <td className="py-2 px-3">{c.category} ({c.count})</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatINR(c.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold">By Employee &amp; Month</div>
            <table className="w-full text-left">
              <tbody className="divide-y divide-slate-100">
                {(reports?.byEmployee || []).map((e) => (
                  <tr key={e.employeeName}>
                    <td className="py-2 px-3">{e.employeeName} ({e.count})</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatINR(e.totalAmount)}</td>
                  </tr>
                ))}
                {(reports?.byMonth || []).map((m) => (
                  <tr key={m.period} className="bg-slate-50/50">
                    <td className="py-2 px-3 font-mono">{m.period}</td>
                    <td className="py-2 px-3 text-right font-semibold text-navy-800">{formatINR(m.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
