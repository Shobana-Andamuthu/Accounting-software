import React, { useMemo, useState } from 'react'
import { X, Printer, Download, CheckCircle2, AlertTriangle } from 'lucide-react'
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

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/* ── 1. Record Supplier Payment Modal (with Confirmation Step) ─────────────── */
export const RecordPaymentModal = ({
  open,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  onConfirmSubmit,
  onValidateBeforeConfirm,
  onClose,
}) => {
  const [confirming, setConfirming] = useState(false)

  const suppliers = lookups.suppliers || []
  const banks = lookups.banks || []
  const openBills = lookups.openBills || []

  const supBills = useMemo(() => {
    if (!form.supplier) return []
    return openBills.filter((b) => String(b.supplier?._id || b.supplier) === String(form.supplier))
  }, [form.supplier, openBills])

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => String(s._id) === String(form.supplier)),
    [suppliers, form.supplier]
  )

  const selectedBank = useMemo(
    () => banks.find((b) => String(b._id) === String(form.bankAccountId)),
    [banks, form.bankAccountId]
  )

  if (!open) return null

  const toggleBill = (bill) => {
    setForm((prev) => {
      const current = prev.allocatedBills || []
      const exists = current.some((a) => String(a.purchase) === String(bill._id))
      const next = exists
        ? current.filter((a) => String(a.purchase) !== String(bill._id))
        : [
            ...current,
            {
              purchase: bill._id,
              billNumber: bill.billNumber,
              amountAllocated: round2(bill.balanceAmount ?? bill.grandTotal),
            },
          ]
      const sum = round2(next.reduce((s, a) => s + Number(a.amountAllocated || 0), 0))
      return {
        ...prev,
        allocatedBills: next,
        amount: sum > 0 ? sum : prev.amount,
      }
    })
  }

  const updateAllocAmt = (billId, val) => {
    setForm((prev) => {
      const next = (prev.allocatedBills || []).map((a) =>
        String(a.purchase) === String(billId) ? { ...a, amountAllocated: val } : a
      )
      const sum = round2(next.reduce((s, a) => s + Number(a.amountAllocated || 0), 0))
      return {
        ...prev,
        allocatedBills: next,
        amount: sum > 0 ? sum : prev.amount,
      }
    })
  }

  const handleRequestConfirm = (e) => {
    e.preventDefault()
    if (onValidateBeforeConfirm()) {
      setConfirming(true)
    }
  }

  const handleClose = () => {
    setConfirming(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Record Supplier Payment</h3>
            <p className="text-xs text-slate-500">
              Updates Purchase Bills, Supplier Balance, Accounting Ledger &amp; Banking automatically
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleRequestConfirm} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            {confirming ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-sm font-bold text-slate-900">Confirm Supplier Payment Posting</h4>
                    <p className="text-xs text-slate-600">
                      This will immediately post a payment voucher, deduct the selected Cash/Bank balance, and post double-entry ledger entries.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-white border border-amber-200/80 rounded-lg p-3">
                  <div>
                    <span className="text-slate-500">Supplier:</span>{' '}
                    <span className="font-semibold text-slate-900">{selectedSupplier?.name || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Amount:</span>{' '}
                    <span className="font-bold text-navy-800">{formatINR(form.amount)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Payment Method:</span>{' '}
                    <span className="font-semibold text-slate-900">{form.paymentMode}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Pay From Account:</span>{' '}
                    <span className="font-semibold text-slate-900">
                      {selectedBank ? selectedBank.accountName : 'Cash in Hand (Default)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Payment Date:</span>{' '}
                    <span className="font-semibold text-slate-900">{formatDate(form.paymentDate)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Bills Settled:</span>{' '}
                    <span className="font-semibold text-slate-900">
                      {(form.allocatedBills || []).length > 0
                        ? form.allocatedBills.map((b) => `${b.billNumber} (${formatINR(b.amountAllocated)})`).join(', ')
                        : 'Account / Opening Balance'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="label text-xs sm:text-sm">Supplier (Masters) *</label>
                    <select
                      value={form.supplier || ''}
                      onChange={(e) => {
                        setConfirming(false)
                        setForm((p) => ({ ...p, supplier: e.target.value, allocatedBills: [] }))
                      }}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.supplier ? 'input-error' : ''}`}
                    >
                      <option value="">Select Supplier...</option>
                      {suppliers.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} {s.supplierCode ? `(${s.supplierCode})` : ''}
                        </option>
                      ))}
                    </select>
                    {errors.supplier && <p className="error-text text-xs">{errors.supplier}</p>}
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Pay From (Bank / Cash Account)</label>
                    <select
                      value={form.bankAccountId || ''}
                      onChange={(e) => setForm((p) => ({ ...p, bankAccountId: e.target.value }))}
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
                    <label className="label text-xs sm:text-sm">Payment Amount (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.amount ?? ''}
                      onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.amount ? 'input-error' : ''}`}
                      placeholder="0.00"
                    />
                    {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Payment Date *</label>
                    <input
                      type="date"
                      value={form.paymentDate || ''}
                      onChange={(e) => setForm((p) => ({ ...p, paymentDate: e.target.value }))}
                      className="input-field py-2 text-xs sm:text-sm"
                    />
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Payment Method</label>
                    <select
                      value={form.paymentMode || 'Bank Transfer (NEFT/RTGS)'}
                      onChange={(e) => setForm((p) => ({ ...p, paymentMode: e.target.value }))}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Card">Corporate Card</option>
                      <option value="Demand Draft">Demand Draft</option>
                    </select>
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Reference / UTR / Cheque No.</label>
                    <input
                      type="text"
                      value={form.reference || ''}
                      onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))}
                      className="input-field py-2 text-xs sm:text-sm"
                      placeholder="e.g. UTR890123"
                    />
                  </div>
                </div>

                {/* Open Bills Allocation */}
                {form.supplier && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Allocate Against Open Supplier Bills ({supBills.length} open)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Supports partial or full settlement per bill
                      </span>
                    </div>
                    {supBills.length === 0 ? (
                      <p className="p-3.5 text-xs text-slate-500">
                        No open purchase bills for this supplier (payment applies against opening/outstanding payable).
                      </p>
                    ) : (
                      <div className="overflow-x-auto max-h-52">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-2 px-3">Pick</th>
                              <th className="py-2 px-3">Bill #</th>
                              <th className="py-2 px-3">Due Date</th>
                              <th className="py-2 px-3 text-right">Pending</th>
                              <th className="py-2 px-3 text-right">Allocate (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {supBills.map((bill) => {
                              const picked = (form.allocatedBills || []).find(
                                (a) => String(a.purchase) === String(bill._id)
                              )
                              return (
                                <tr key={bill._id} className={picked ? 'bg-navy-50/40' : ''}>
                                  <td className="py-2 px-3">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(picked)}
                                      onChange={() => toggleBill(bill)}
                                      className="rounded border-slate-300"
                                    />
                                  </td>
                                  <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                                    {bill.billNumber}
                                    {bill.vendorInvoiceNo ? (
                                      <span className="block text-[10px] font-sans text-slate-400">
                                        Vendor Ref: {bill.vendorInvoiceNo}
                                      </span>
                                    ) : null}
                                  </td>
                                  <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                                    {formatDate(bill.dueDate || bill.billDate)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                                    {formatINR(bill.balanceAmount)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {picked ? (
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        max={bill.balanceAmount}
                                        value={picked.amountAllocated}
                                        onChange={(e) => updateAllocAmt(bill._id, e.target.value)}
                                        className="input-field py-1 px-2 text-xs text-right w-28 ml-auto"
                                      />
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="label text-xs sm:text-sm">Payment Notes / Remarks</label>
                  <input
                    type="text"
                    value={form.notes || ''}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                    placeholder="Supplier payment narration or bank remark..."
                  />
                </div>
              </>
            )}
          </div>

          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2.5">
            {confirming ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={saving}
                  className="btn-secondary text-xs sm:text-sm py-2 px-4"
                >
                  Back to Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onConfirmSubmit()
                    if (ok) setConfirming(false)
                  }}
                  disabled={saving}
                  className="btn-primary text-xs sm:text-sm py-2 px-5 inline-flex items-center gap-1.5"
                >
                  {saving ? <LoadingSpinner size="sm" /> : <CheckCircle2 className="h-4 w-4" />}
                  Confirm &amp; Post Payment
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={handleClose} className="btn-secondary text-xs sm:text-sm py-2 px-4">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary text-xs sm:text-sm py-2 px-5 inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Review &amp; Post
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 2. Payment Voucher Preview, Print & Download Modal ──────────────────────── */
export const PaymentVoucherModal = ({ open, voucher, onClose }) => {
  if (!open || !voucher) return null

  const buildVoucherHtml = () => {
    const billsRows = (voucher.allocatedInvoices || []).length
      ? voucher.allocatedInvoices
          .map(
            (a) =>
              `<tr><td style="padding:8px;border:1px solid #cbd5e1;font-family:monospace">${esc(
                a.billNumber
              )}</td><td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-weight:600">${esc(
                formatINR(a.amountAllocated)
              )}</td></tr>`
          )
          .join('')
      : '<tr><td colspan="2" style="padding:8px;border:1px solid #cbd5e1;color:#64748b">Unallocated / Opening Balance Payment</td></tr>'

    return `<!DOCTYPE html><html><head><title>Payment Voucher ${esc(
      voucher.paymentNumber
    )}</title><style>body{font-family:Arial,sans-serif;color:#0f172a;padding:28px;max-width:780px;margin:auto}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:14px}th{background:#f1f5f9;text-align:left;padding:8px;border:1px solid #cbd5e1;font-size:12px}</style></head><body>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px">
        <div><h1>SUPPLIER PAYMENT VOUCHER</h1><div style="color:#475569;font-size:13px;margin-top:4px">AccuBooks B2B Accounting ERP</div></div>
        <div style="text-align:right;font-size:13px"><div><strong>Voucher #:</strong> ${esc(
          voucher.paymentNumber
        )}</div><div><strong>Date:</strong> ${esc(formatDate(voucher.paymentDate))}</div></div>
      </div>
      <div style="margin-top:16px;display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:13px;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;border-radius:8px">
        <div><strong>Paid To:</strong> ${esc(voucher.supplierName || voucher.supplier?.name)}</div>
        <div><strong>Payment Mode:</strong> ${esc(voucher.paymentMode)}</div>
        <div><strong>Paid From Account:</strong> ${esc(voucher.bankAccount || 'Cash / Bank')}</div>
        <div><strong>Reference / UTR:</strong> ${esc(voucher.reference || '—')}</div>
      </div>
      <table><thead><tr><th>Allocated Supplier Bill</th><th style="text-align:right">Amount Settled</th></tr></thead><tbody>${billsRows}</tbody></table>
      <div style="margin-top:16px;text-align:right;font-size:16px"><strong>Total Paid: ${esc(
        formatINR(voucher.amount)
      )}</strong></div>
      ${
        voucher.notes
          ? `<div style="margin-top:12px;font-size:12px;color:#475569"><strong>Notes:</strong> ${esc(voucher.notes)}</div>`
          : ''
      }
      </body></html>`
  }

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=860,height=680')
    if (!win) return
    win.document.write(buildVoucherHtml())
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([buildVoucherHtml()], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${voucher.paymentNumber || 'payment-voucher'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 font-mono">{voucher.paymentNumber}</h3>
            <p className="text-xs text-slate-500">Supplier Payment Voucher</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div>
              <span className="text-slate-500">Paid To Supplier:</span>{' '}
              <span className="font-semibold text-slate-900">{voucher.supplierName || voucher.supplier?.name}</span>
            </div>
            <div>
              <span className="text-slate-500">Payment Date:</span>{' '}
              <span className="font-semibold text-slate-900">{formatDate(voucher.paymentDate)}</span>
            </div>
            <div>
              <span className="text-slate-500">Payment Mode:</span>{' '}
              <span className="font-semibold text-slate-900">{voucher.paymentMode}</span>
            </div>
            <div>
              <span className="text-slate-500">Bank / Cash Account:</span>{' '}
              <span className="font-semibold text-slate-900">{voucher.bankAccount || 'Cash / Bank'}</span>
            </div>
            <div>
              <span className="text-slate-500">Reference / UTR:</span>{' '}
              <span className="font-mono text-slate-900">{voucher.reference || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500">Voucher Total:</span>{' '}
              <span className="font-bold text-emerald-700 text-sm">{formatINR(voucher.amount)}</span>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Allocated Bills
            </div>
            {(voucher.allocatedInvoices || []).length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Applied against opening / general supplier balance.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-4">Bill #</th>
                      <th className="py-2 px-4 text-right">Amount Settled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {voucher.allocatedInvoices.map((a, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-4 font-mono font-semibold text-slate-800">{a.billNumber}</td>
                        <td className="py-2 px-4 text-right font-semibold text-emerald-700">
                          {formatINR(a.amountAllocated)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {voucher.notes && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="font-semibold text-slate-800">Notes: </span>
              {voucher.notes}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── 3. Payable Payment Follow-up / Reminder Modal ───────────────────────────── */
export const PayableFollowUpModal = ({
  open,
  editing,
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
  const suppliers = lookups.suppliers || []
  const openBills = lookups.openBills || []

  const supBills = useMemo(() => {
    if (!form.supplier) return []
    return openBills.filter((b) => String(b.supplier?._id || b.supplier) === String(form.supplier))
  }, [form.supplier, openBills])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editing ? `Update Follow-up ${editing.followUpNumber}` : 'Schedule Payable Follow-up / Reminder'}
            </h3>
            <p className="text-xs text-slate-500">Track supplier payment schedules, approvals &amp; due reminders</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Supplier *</label>
                <select
                  value={form.supplier || ''}
                  disabled={Boolean(editing)}
                  onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value, purchase: '' }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.supplier ? 'input-error' : ''}`}
                >
                  <option value="">Select Supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {errors.supplier && <p className="error-text text-xs">{errors.supplier}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Linked Bill (Optional)</label>
                <select
                  value={form.purchase || ''}
                  disabled={Boolean(editing)}
                  onChange={(e) => setForm((p) => ({ ...p, purchase: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">General Account Payment</option>
                  {supBills.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.billNumber} (Due: {formatINR(b.balanceAmount)})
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
                  {['Phone Call', 'Email', 'WhatsApp', 'SMS', 'Bank Advice', 'Internal Note'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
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
                    <option key={s} value={s}>
                      {s}
                    </option>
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
                  {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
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
                <label className="label text-xs sm:text-sm">Planned Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.plannedAmount ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, plannedAmount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Planned Release Date</label>
                <input
                  type="date"
                  value={form.plannedPaymentDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, plannedPaymentDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Notes &amp; Payment Plan</label>
              <textarea
                rows="3"
                value={form.notes || ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
                placeholder="Treasury approval note or supplier payment schedule..."
              />
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5">
            <button type="button" onClick={onClose} className="btn-secondary text-xs sm:text-sm py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs sm:text-sm py-2 px-5 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              {editing ? 'Update Follow-up' : 'Save Follow-up'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 4. Supplier Payables History & Detail Modal ─────────────────────────────── */
export const SupplierHistoryModal = ({ open, data, onPayBill, onViewVoucher, onClose }) => {
  if (!open || !data) return null
  const { supplier, bills = [], payments = [], followUps = [] } = data

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{supplier?.name}</h3>
            <p className="text-xs text-slate-500">
              {supplier?.supplierCode ? `${supplier.supplierCode} · ` : ''}
              {supplier?.phone || 'No phone'} · {supplier?.email || 'No email'} ·{' '}
              {supplier?.gstin || 'Unregistered GST'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 shrink-0">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Contact & Terms */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Contact Person</p>
              <p className="font-semibold text-slate-900 mt-0.5 truncate">{supplier?.contactPerson || '—'}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Payment Terms</p>
              <p className="font-semibold text-slate-900 mt-0.5">{supplier?.paymentTermsDays || 30} Days</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Credit Limit</p>
              <p className="font-semibold text-slate-900 mt-0.5">{formatINR(supplier?.creditLimit)}</p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-slate-500">Opening Balance</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {formatINR(supplier?.openingBalance)} ({supplier?.balanceType || 'payable'})
              </p>
            </div>
          </div>

          {/* Supplier Bills History */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Supplier Bills ({bills.length})
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Bill #</th>
                    <th className="py-2.5 px-3">Bill Date</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Billed</th>
                    <th className="py-2.5 px-3 text-right">Pending</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-6 text-center text-slate-400">
                        No purchase bills recorded.
                      </td>
                    </tr>
                  ) : (
                    bills.map((bill) => (
                      <tr key={bill._id}>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {bill.billNumber}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{formatDate(bill.billDate)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={bill.isOverdue ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
                            {formatDate(bill.dueDate || bill.billDate)}
                            {bill.isOverdue ? ` (${bill.overdueDays}d overdue)` : ''}
                            {bill.isDueToday ? ' (Due Today)' : ''}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                          {formatINR(bill.grandTotal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                          {formatINR(bill.balanceAmount)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="badge badge-neutral text-[10px]">{bill.displayStatus}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {bill.balanceAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose()
                                onPayBill(supplier._id, bill)
                              }}
                              className="text-navy-700 hover:text-navy-900 font-semibold text-xs"
                            >
                              Pay →
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payments & Follow-ups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-3.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Payments Paid ({payments.length})
              </h4>
              {payments.length === 0 ? (
                <p className="text-xs text-slate-400">No supplier payments recorded.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {payments.map((p) => (
                    <div key={p._id} className="text-xs p-2 rounded-lg bg-slate-50 flex items-center justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onViewVoucher(p)}
                          className="font-mono font-semibold text-navy-700 hover:underline"
                        >
                          {p.paymentNumber}
                        </button>
                        <p className="text-[11px] text-slate-500">
                          {formatDate(p.paymentDate)} · {p.paymentMode}
                        </p>
                      </div>
                      <span className="font-bold text-emerald-700">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl p-3.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Follow-ups ({followUps.length})
              </h4>
              {followUps.length === 0 ? (
                <p className="text-xs text-slate-400">No follow-ups logged.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {followUps.map((f) => (
                    <div key={f._id} className="text-xs p-2 rounded-lg bg-slate-50">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-800">{f.followUpNumber}</span>
                        <span className="badge badge-neutral text-[10px]">{f.status}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {f.channel} · {formatDate(f.followUpDate)} {f.notes ? `— ${f.notes}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── 5. Printable & Downloadable Payables Report Modal ───────────────────────── */
export const PayablesReportModal = ({ open, reportTitle, rows, viewMode, onClose }) => {
  if (!open) return null

  const buildHtml = () => {
    const tableHeaders =
      viewMode === 'bills'
        ? '<th>Bill #</th><th>Supplier</th><th>Due Date</th><th style="text-align:right">Billed</th><th style="text-align:right">Paid</th><th style="text-align:right">Pending</th><th>Status</th>'
        : '<th>Supplier</th><th>Contact</th><th style="text-align:right">Billed</th><th style="text-align:right">Paid</th><th style="text-align:right">Overdue</th><th style="text-align:right">Net Outstanding</th><th>Status</th>'

    const tableRows = (rows || [])
      .map((r) =>
        viewMode === 'bills'
          ? `<tr>
              <td style="padding:7px;border:1px solid #cbd5e1;font-family:monospace">${esc(r.billNumber)}</td>
              <td style="padding:7px;border:1px solid #cbd5e1">${esc(r.supplierName)}</td>
              <td style="padding:7px;border:1px solid #cbd5e1">${esc(formatDate(r.dueDate || r.billDate))}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(r.grandTotal))}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(r.paidAmount))}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-weight:600">${esc(
                formatINR(r.balanceAmount)
              )}</td>
              <td style="padding:7px;border:1px solid #cbd5e1">${esc(r.displayStatus)}</td>
            </tr>`
          : `<tr>
              <td style="padding:7px;border:1px solid #cbd5e1;font-weight:600">${esc(r.name)}</td>
              <td style="padding:7px;border:1px solid #cbd5e1">${esc(r.phone || r.email || '—')}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(r.totalBilled))}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right">${esc(formatINR(r.totalPaid))}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;color:#b91c1c">${esc(
                formatINR(r.overdueAmount)
              )}</td>
              <td style="padding:7px;border:1px solid #cbd5e1;text-align:right;font-weight:700">${esc(
                formatINR(r.netOutstanding)
              )}</td>
              <td style="padding:7px;border:1px solid #cbd5e1">${esc(r.statusLabel)}</td>
            </tr>`
      )
      .join('')

    return `<!DOCTYPE html><html><head><title>${esc(reportTitle)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:14px}th{background:#f1f5f9;padding:8px;border:1px solid #cbd5e1;text-align:left}</style></head><body>
      <h1 style="font-size:18px;margin:0">${esc(reportTitle)}</h1>
      <p style="font-size:12px;color:#64748b;margin-top:4px">AccuBooks B2B ERP · Generated ${esc(
        formatDate(new Date())
      )}</p>
      <table><thead><tr>${tableHeaders}</tr></thead><tbody>${tableRows}</tbody></table>
    </body></html>`
  }

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=960,height=700')
    if (!win) return
    win.document.write(buildHtml())
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([buildHtml()], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `payables-${viewMode}-report.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{reportTitle}</h3>
            <p className="text-xs text-slate-500">Print or export Payables report ({rows?.length || 0} row(s))</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button type="button" onClick={handleDownload} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> Download
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                {viewMode === 'bills' ? (
                  <tr>
                    <th className="py-2.5 px-3">Bill #</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Billed</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Pending</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                ) : (
                  <tr>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Contact</th>
                    <th className="py-2.5 px-3 text-right">Billed</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Overdue</th>
                    <th className="py-2.5 px-3 text-right">Outstanding</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(rows || []).map((r, idx) =>
                  viewMode === 'bills' ? (
                    <tr key={r._id || idx}>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">{r.billNumber}</td>
                      <td className="py-2 px-3">{r.supplierName}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{formatDate(r.dueDate || r.billDate)}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">{formatINR(r.grandTotal)}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">{formatINR(r.paidAmount)}</td>
                      <td className="py-2 px-3 text-right font-semibold whitespace-nowrap">{formatINR(r.balanceAmount)}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{r.displayStatus}</td>
                    </tr>
                  ) : (
                    <tr key={r._id || idx}>
                      <td className="py-2 px-3 font-semibold text-slate-800">{r.name}</td>
                      <td className="py-2 px-3">{r.phone || r.email || '—'}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">{formatINR(r.totalBilled)}</td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">{formatINR(r.totalPaid)}</td>
                      <td className="py-2 px-3 text-right text-rose-700 whitespace-nowrap">{formatINR(r.overdueAmount)}</td>
                      <td className="py-2 px-3 text-right font-bold whitespace-nowrap">{formatINR(r.netOutstanding)}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{r.statusLabel}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
