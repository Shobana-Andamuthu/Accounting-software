import React, { useMemo } from 'react'
import { X, Printer, Download, CheckCircle2 } from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'

const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

/* ── 1. Record Customer Payment Collection Modal ─────────────────────────────── */
export const CollectPaymentModal = ({
  open,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  onSubmit,
  onClose,
}) => {
  const customers = lookups.customers || []
  const banks = lookups.banks || []
  const openInvoices = lookups.openInvoices || []

  const custInvoices = useMemo(() => {
    if (!form.customer) return []
    return openInvoices.filter((inv) => String(inv.customer?._id || inv.customer) === String(form.customer))
  }, [form.customer, openInvoices])

  if (!open) return null

  const toggleInvoice = (inv) => {
    setForm((prev) => {
      const current = prev.allocatedInvoices || []
      const exists = current.some((a) => String(a.invoice) === String(inv._id))
      const next = exists
        ? current.filter((a) => String(a.invoice) !== String(inv._id))
        : [...current, { invoice: inv._id, invoiceNumber: inv.invoiceNumber, amountAllocated: round2(inv.balanceAmount ?? inv.grandTotal) }]
      const sum = round2(next.reduce((s, a) => s + Number(a.amountAllocated || 0), 0))
      return {
        ...prev,
        allocatedInvoices: next,
        amount: sum > 0 ? sum : prev.amount,
      }
    })
  }

  const updateAllocAmt = (invId, val) => {
    setForm((prev) => ({
      ...prev,
      allocatedInvoices: (prev.allocatedInvoices || []).map((a) =>
        String(a.invoice) === String(invId) ? { ...a, amountAllocated: val } : a
      ),
    }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Record Payment Collection</h3>
            <p className="text-xs text-slate-500">Updates Sales Invoices, Accounting Ledger & Banking automatically</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Customer (Masters) *</label>
                <select
                  value={form.customer || ''}
                  onChange={(e) => setForm((p) => ({ ...p, customer: e.target.value, allocatedInvoices: [] }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.customer ? 'input-error' : ''}`}
                >
                  <option value="">Select Customer...</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>{c.name} {c.phone ? `(${c.phone})` : ''}</option>
                  ))}
                </select>
                {errors.customer && <p className="error-text text-xs">{errors.customer}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Deposit To (Bank / Cash)</label>
                <select
                  value={form.bankAccount || ''}
                  onChange={(e) => setForm((p) => ({ ...p, bankAccount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Cash in Hand (Default Drawer)</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.accountName} ({b.bankName || b.accountKind}) · {formatINR(b.currentBalance)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Collection Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount || ''}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0.00"
                  className={`input-field py-2 text-xs sm:text-sm font-bold tabular-nums ${errors.amount ? 'input-error' : ''}`}
                />
                {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Collection Date</label>
                <input
                  type="date"
                  value={form.paymentDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Payment Mode</label>
                <select
                  value={form.paymentMode || 'Bank Transfer (NEFT/RTGS)'}
                  onChange={(e) => setForm((p) => ({ ...p, paymentMode: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI / QR">UPI / QR</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Reference / UTR #</label>
                <input
                  type="text"
                  value={form.reference || ''}
                  onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))}
                  placeholder="UTR / Cheque #"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>

            {form.customer && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                    Allocate Against Open Invoices (Partial / Full)
                  </h4>
                  <span className="text-[11px] text-slate-500">{custInvoices.length} unpaid/partial invoice(s)</span>
                </div>
                {custInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No open invoices pending for this customer — receipt will be saved as On-Account payment.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {custInvoices.map((inv) => {
                      const sel = (form.allocatedInvoices || []).find((a) => String(a.invoice) === String(inv._id))
                      return (
                        <div key={inv._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg p-2.5">
                          <label className="flex items-center gap-2 text-xs cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={Boolean(sel)}
                              onChange={() => toggleInvoice(inv)}
                              className="rounded border-slate-300 text-navy-800"
                            />
                            <span className="font-semibold text-slate-900">{inv.invoiceNumber}</span>
                            <span className="text-slate-500">
                              Due {formatDate(inv.dueDate || inv.invoiceDate)} · Pending: <strong>{formatINR(inv.balanceAmount)}</strong>
                            </span>
                          </label>
                          {sel && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-slate-500">Pay ₹</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={inv.balanceAmount}
                                value={sel.amountAllocated}
                                onChange={(e) => updateAllocAmt(inv._id, e.target.value)}
                                className="input-field py-1 px-2 text-xs w-28 tabular-nums"
                              />
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="label text-xs sm:text-sm">Collection Notes</label>
              <textarea
                rows={2}
                value={form.notes || ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Payment remarks..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Recording...' : 'Record Collection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 2. Collection Follow-up / Reminder Modal ────────────────────────────────── */
export const FollowUpModal = ({
  open,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  onSubmit,
  onClose,
}) => {
  if (!open) return null
  const customers = lookups.customers || []
  const openInvoices = (lookups.openInvoices || []).filter(
    (inv) => !form.customer || String(inv.customer?._id || inv.customer) === String(form.customer)
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Collection Follow-Up' : 'Schedule Collection Follow-Up / Reminder'}
            </h3>
            <p className="text-xs text-slate-500">Track customer payment promises & follow-up reminders</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Customer *</label>
                <select
                  disabled={isEditing}
                  value={form.customer || ''}
                  onChange={(e) => setForm((p) => ({ ...p, customer: e.target.value, invoice: '' }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.customer ? 'input-error' : ''}`}
                >
                  <option value="">Select Customer...</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
                {errors.customer && <p className="error-text text-xs">{errors.customer}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Linked Overdue Invoice</label>
                <select
                  disabled={isEditing}
                  value={form.invoice || ''}
                  onChange={(e) => setForm((p) => ({ ...p, invoice: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">General Account Follow-up</option>
                  {openInvoices.map((i) => (
                    <option key={i._id} value={i._id}>
                      {i.invoiceNumber} (Due {formatINR(i.balanceAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Channel</label>
                <select
                  value={form.channel || 'Phone Call'}
                  onChange={(e) => setForm((p) => ({ ...p, channel: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {['Phone Call', 'Email', 'WhatsApp', 'SMS', 'In-Person', 'Notice'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Status</label>
                <select
                  value={form.status || 'Scheduled'}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {['Scheduled', 'Reminded', 'Promised', 'Completed', 'Escalated', 'Cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Priority</label>
                <select
                  value={form.priority || 'Medium'}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {['Low', 'Medium', 'High', 'Urgent'].map((pr) => (
                    <option key={pr} value={pr}>{pr}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Promised Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.promisedAmount ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, promisedAmount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Next Reminder Date</label>
                <input
                  type="date"
                  value={form.nextReminderDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, nextReminderDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Promised Pay Date</label>
                <input
                  type="date"
                  value={form.promisedDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, promisedDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Discussion Notes</label>
              <textarea
                rows={2}
                value={form.notes || ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Summary of customer commitment or escalation details..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? 'Saving...' : isEditing ? 'Update Follow-Up' : 'Schedule Follow-Up'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 3. Customer Invoice & Collection History Modal ──────────────────────────── */
export const CustomerHistoryModal = ({ open, data, onClose, onCollect }) => {
  if (!open || !data?.customer) return null
  const { customer, invoices = [], payments = [], followUps = [] } = data

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{customer.name} — Receivable History</h3>
            <p className="text-xs text-slate-500">
              {customer.phone} · Credit Limit: {formatINR(customer.creditLimit)} · Terms: Net {customer.paymentTermsDays || 30} Days
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
              Invoices ({invoices.length})
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2 px-3">Invoice #</th>
                    <th className="py-2 px-3">Due Date</th>
                    <th className="py-2 px-3 text-right">Billed</th>
                    <th className="py-2 px-3 text-right">Paid</th>
                    <th className="py-2 px-3 text-right">Balance</th>
                    <th className="py-2 px-3">Overdue</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv._id}>
                      <td className="py-2 px-3 font-semibold">{inv.invoiceNumber}</td>
                      <td className="py-2 px-3">{formatDate(inv.dueDate || inv.invoiceDate)}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{formatINR(inv.grandTotal)}</td>
                      <td className="py-2 px-3 text-right tabular-nums text-emerald-700">{formatINR(inv.paidAmount)}</td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums text-navy-900">{formatINR(inv.balanceAmount)}</td>
                      <td className="py-2 px-3">{inv.isOverdue ? `${inv.overdueDays}d overdue` : 'On Time'}</td>
                      <td className="py-2 px-3">{inv.displayStatus}</td>
                    </tr>
                  ))}
                  {invoices.length === 0 && (
                    <tr><td colSpan={7} className="py-4 text-center text-slate-500">No invoices issued yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
              Payment Receipts ({payments.length})
            </h4>
            <div className="space-y-1.5">
              {payments.map((p) => (
                <div key={p._id} className="flex flex-wrap items-center justify-between gap-2 text-xs border border-slate-200 rounded-lg px-3 py-2">
                  <span>
                    <strong className="text-slate-900">{p.receiptNumber}</strong> · {formatDate(p.paymentDate)} · {p.paymentMode} ({p.depositAccount})
                  </span>
                  <strong className="text-emerald-700 tabular-nums">{formatINR(p.amount)}</strong>
                </div>
              ))}
              {payments.length === 0 && <p className="text-xs text-slate-500">No collections recorded yet.</p>}
            </div>
          </div>

          {followUps.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
                Follow-Up History ({followUps.length})
              </h4>
              <div className="space-y-1.5">
                {followUps.map((f) => (
                  <div key={f._id} className="flex flex-wrap items-center justify-between gap-2 text-xs border border-slate-200 rounded-lg px-3 py-2 bg-slate-50/50">
                    <span><strong>{f.followUpNumber}</strong> ({f.channel}) — {f.notes || f.status}</span>
                    <span className="text-slate-500">{formatDate(f.followUpDate)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => onCollect(customer._id)}
            className="btn-secondary py-2 px-4 text-xs sm:text-sm"
          >
            + Collect Payment
          </button>
          <button type="button" onClick={onClose} className="btn-primary py-2 px-5 text-xs sm:text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── 4. Printable Receivables / Ageing Report Modal ──────────────────────────── */
export const ReceivablesReportModal = ({ open, report, onClose }) => {
  if (!open || !report) return null

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${report.title}</title>
  <style>
    body { font-family: Arial, sans-serif; color:#0f172a; padding:26px; max-width:960px; margin:auto; }
    .hdr { border-bottom:2px solid #1e3a8a; padding-bottom:10px; margin-bottom:14px; }
    h1 { margin:0; font-size:20px; color:#1e3a8a; }
    .sub { color:#475569; font-size:12px; margin-top:4px; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th, td { border:1px solid #cbd5e1; padding:7px 9px; text-align:left; }
    th { background:#f8fafc; font-size:11px; text-transform:uppercase; color:#475569; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>${report.title}</h1>
    <div class="sub">${report.subtitle}</div>
  </div>
  <table>
    <thead><tr>${report.headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>
      ${report.rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`

  const handlePrint = () => {
    const w = window.open('', '_blank', 'width=940,height=720')
    if (!w) return
    w.document.write(html)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.filename || 'Receivables_Report'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{report.title}</h3>
            <p className="text-xs text-slate-500 truncate">{report.subtitle}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
          <div className="bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto shadow-sm">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  {report.headers.map((h) => (
                    <th key={h} className="py-2 px-2.5 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} className="py-2 px-2.5 whitespace-nowrap">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={handleDownload} className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Download className="h-4 w-4" /> Download
          </button>
          <button type="button" onClick={handlePrint} className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </div>
    </div>
  )
}
