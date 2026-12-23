import React, { useMemo, useState } from 'react'
import { X, Printer, Download, CheckCircle2, AlertTriangle, Calculator } from 'lucide-react'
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
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/* ── 1. Manual GST Adjustment / RCM Entry Modal ──────────────────────────────── */
export const ManualGstModal = ({ open, form, setForm, errors, serverError, onClearError, saving, lookups, onSubmit, onClose }) => {
  if (!open) return null
  const slabs = lookups.taxSlabs || []
  const taxable = Number(form.taxableValue || 0)
  const rate = form.isExempt ? 0 : Number(form.gstRate || 0)
  const totalGst = form.isExempt ? 0 : round2(taxable * (rate / 100))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Record GST / RCM Adjustment</h3>
            <p className="text-xs text-slate-500">Supports Intra/Inter-State CGST, SGST, IGST, Exempt &amp; Reverse Charge</p>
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
                <label className="label text-xs sm:text-sm">Tax Direction *</label>
                <select
                  value={form.direction || 'output'}
                  onChange={(e) => setForm((p) => ({ ...p, direction: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="output">Output GST (Tax Payable)</option>
                  <option value="input">Input GST (Purchase / ITC)</option>
                </select>
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Document / Ref Number</label>
                <input
                  type="text"
                  value={form.documentNumber || ''}
                  onChange={(e) => setForm((p) => ({ ...p, documentNumber: e.target.value }))}
                  placeholder="Auto or enter ref #"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Party Name</label>
                <input
                  type="text"
                  value={form.partyName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, partyName: e.target.value }))}
                  placeholder="Party / Vendor / Customer"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Party GSTIN (Optional)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.partyGstin || ''}
                  onChange={(e) => setForm((p) => ({ ...p, partyGstin: e.target.value.toUpperCase() }))}
                  placeholder="33AAACA1234F1Z5"
                  className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Taxable Value (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.taxableValue ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, taxableValue: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.taxableValue ? 'input-error' : ''}`}
                />
                {errors.taxableValue && <p className="error-text text-xs">{errors.taxableValue}</p>}
              </div>
              <div>
                <label className="label text-xs sm:text-sm">GST Slab Rate (%)</label>
                <select
                  value={form.gstRate ?? 18}
                  disabled={Boolean(form.isExempt)}
                  onChange={(e) => setForm((p) => ({ ...p, gstRate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {[0, 5, 12, 18, 28].map((r) => (
                    <option key={r} value={r}>
                      {r}% GST
                    </option>
                  ))}
                  {slabs
                    .filter((s) => ![0, 5, 12, 18, 28].includes(Number(s.rate)))
                    .map((s) => (
                      <option key={s._id} value={s.rate}>
                        {s.name} ({s.rate}%)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Document Date</label>
                <input
                  type="date"
                  value={form.documentDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, documentDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs sm:text-sm">HSN / SAC Code</label>
                <input
                  type="text"
                  value={form.hsnSacSummary || ''}
                  onChange={(e) => setForm((p) => ({ ...p, hsnSacSummary: e.target.value }))}
                  placeholder="e.g. 998314"
                  className="input-field py-2 text-xs sm:text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-3">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isInterstate)}
                  onChange={(e) => setForm((p) => ({ ...p, isInterstate: e.target.checked }))}
                />
                Inter-State (IGST)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isReverseCharge)}
                  onChange={(e) => setForm((p) => ({ ...p, isReverseCharge: e.target.checked }))}
                />
                Reverse Charge (RCM)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isExempt)}
                  onChange={(e) => setForm((p) => ({ ...p, isExempt: e.target.checked }))}
                />
                Exempt Supply (0%)
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.postToLedger)}
                onChange={(e) => setForm((p) => ({ ...p, postToLedger: e.target.checked }))}
              />
              Automatically post balanced Output/Input GST Journal Entry to Accounting Ledger
            </label>

            <div className="bg-navy-50/50 border border-navy-100 rounded-xl p-3 text-xs flex flex-wrap justify-between gap-2">
              <span>
                Tax Breakdown:{' '}
                {form.isInterstate
                  ? `IGST ${formatINR(totalGst)}`
                  : `CGST ${formatINR(round2(totalGst / 2))} + SGST ${formatINR(round2(totalGst - round2(totalGst / 2)))}`}
              </span>
              <span className="font-bold text-navy-900">Total GST: {formatINR(totalGst)}</span>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Notes</label>
              <input
                type="text"
                value={form.notes || ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
                placeholder="Adjustment narration..."
              />
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              Save GST Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 2. ITC Classification Modal ─────────────────────────────────────────────── */
export const ItcClassifyModal = ({ open, doc, form, setForm, saving, onSubmit, onClose }) => {
  if (!open || !doc) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Classify Input Tax Credit ({doc.documentNumber})</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="label text-xs">ITC Eligibility</label>
            <select
              value={form.itcEligibility || 'eligible'}
              onChange={(e) => setForm((p) => ({ ...p, itcEligibility: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="eligible">Eligible ITC (Claimable)</option>
              <option value="ineligible">Ineligible ITC (Missing GSTIN / Compliance)</option>
              <option value="blocked_17_5">Blocked Credit u/s 17(5)</option>
            </select>
          </div>
          <div>
            <label className="label text-xs">Reason / Compliance Remark</label>
            <input
              type="text"
              value={form.itcReason || ''}
              onChange={(e) => setForm((p) => ({ ...p, itcReason: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
              placeholder="e.g. Verified in GSTR-2B or Blocked credit"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              Update ITC Status
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 3. Prepare E-Invoice Modal & Viewer ─────────────────────────────────────── */
export const PrepareEinvoiceModal = ({ open, form, setForm, saving, err, onClearErr, lookups, onSubmit, onClose }) => {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-base font-bold text-slate-900">Prepare E-Invoice IRP Request</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="p-5 space-y-4">
          {err && <Alert type="error" message={err} onClose={onClearErr} />}
          <div>
            <label className="label text-xs sm:text-sm">Eligible Sales Invoice *</label>
            <select
              value={form.saleId || ''}
              onChange={(e) => setForm((p) => ({ ...p, saleId: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="">Select Sales Invoice...</option>
              {(lookups.salesInvoices || []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.invoiceNumber} — {s.customerName} ({formatINR(s.grandTotal)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label text-xs sm:text-sm">Seller Legal Entity (Company Master)</label>
            <select
              value={form.companyId || ''}
              onChange={(e) => setForm((p) => ({ ...p, companyId: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="">Default Active Company</option>
              {(lookups.companies || []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.gstin || 'No GSTIN'})
                </option>
              ))}
            </select>
          </div>
          <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            Validates Seller/Buyer GSTIN, HSN codes, taxable amounts &amp; prepares NIC IRP v1.1 JSON without creating fake IRN numbers.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving || !form.saleId} className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              Validate &amp; Prepare
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const EinvoiceDetailModal = ({ open, record, onClose }) => {
  if (!open || !record) return null

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(record.irpPayload || {}, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${record.invoiceNumber}-irp-payload.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 font-mono">{record.invoiceNumber} — E-Invoice</h3>
            <p className="text-xs text-slate-500">Status: {record.status}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={downloadJson} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> IRP JSON
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div><span className="text-slate-500">Seller:</span> <strong>{record.sellerName}</strong> ({record.sellerGstin || 'Missing'})</div>
            <div><span className="text-slate-500">Buyer:</span> <strong>{record.buyerName}</strong> ({record.buyerGstin || 'Missing'})</div>
            <div><span className="text-slate-500">IRN:</span> <span className="font-mono break-all">{record.irn || 'Not generated (requires authorized IRP credentials)'}</span></div>
            <div><span className="text-slate-500">Ack No / Date:</span> {record.ackNo || '—'} {record.ackDate ? `(${formatDate(record.ackDate)})` : ''}</div>
            <div><span className="text-slate-500">Taxable:</span> {formatINR(record.taxableValue)}</div>
            <div><span className="text-slate-500">Invoice Total:</span> <strong>{formatINR(record.totalInvoiceValue)}</strong></div>
          </div>
          {record.validationErrors?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 space-y-1">
              <p className="font-semibold">Validation Issues Blocking Submission:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {record.validationErrors.map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}
          {record.lastError && <Alert type="warning" message={record.lastError} />}
          <div>
            <p className="font-semibold text-slate-700 mb-1.5">Prepared IRP v1.1 Payload</p>
            <pre className="bg-slate-900 text-slate-100 rounded-xl p-3 text-[11px] overflow-x-auto max-h-64">
              {JSON.stringify(record.irpPayload, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── 4. Prepare E-Way Bill & Extend Modals ───────────────────────────────────── */
export const PrepareEwayModal = ({ open, form, setForm, saving, err, onClearErr, lookups, onSubmit, onClose }) => {
  if (!open) return null
  const docs = form.sourceType === 'purchase' ? lookups.purchaseBills || [] : lookups.salesInvoices || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">Prepare E-Way Bill Request</h3>
            <p className="text-xs text-slate-500">Sales Invoice, Purchase Bill or Delivery Movement</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
            {err && <Alert type="error" message={err} onClose={onClearErr} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Source Document Type</label>
                <select
                  value={form.sourceType || 'sale'}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      sourceType: e.target.value,
                      sourceId: '',
                      supplyDirection: e.target.value === 'purchase' ? 'Inward' : 'Outward',
                    }))
                  }
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="sale">Sales Invoice (Outward)</option>
                  <option value="purchase">Purchase Bill (Inward)</option>
                  <option value="manual">Delivery / Manual Challan</option>
                </select>
              </div>

              {form.sourceType !== 'manual' ? (
                <div>
                  <label className="label text-xs">Select Document *</label>
                  <select
                    value={form.sourceId || ''}
                    onChange={(e) => setForm((p) => ({ ...p, sourceId: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Select {form.sourceType === 'purchase' ? 'Bill' : 'Invoice'}...</option>
                    {docs.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.invoiceNumber || d.billNumber} — {d.customerName || d.supplierName} ({formatINR(d.grandTotal)})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label text-xs">Delivery Document # *</label>
                  <input
                    type="text"
                    value={form.documentNumber || ''}
                    onChange={(e) => setForm((p) => ({ ...p, documentNumber: e.target.value }))}
                    placeholder="DEL-2627-001"
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label className="label text-xs">Transport Mode</label>
                <select
                  value={form.transportMode || 'Road'}
                  onChange={(e) => setForm((p) => ({ ...p, transportMode: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {['Road', 'Rail', 'Air', 'Ship'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs">Vehicle Number</label>
                <input
                  type="text"
                  value={form.vehicleNumber || ''}
                  onChange={(e) => setForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                  placeholder="TN01AB1234"
                  className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label className="label text-xs">Transporter Name</label>
                <input
                  type="text"
                  value={form.transporterName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, transporterName: e.target.value }))}
                  placeholder="Transport carrier name"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs">Transporter GSTIN / ID</label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.transporterId || ''}
                  onChange={(e) => setForm((p) => ({ ...p, transporterId: e.target.value.toUpperCase() }))}
                  placeholder="Optional 15-digit ID"
                  className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label className="label text-xs">Approx. Distance (km) *</label>
                <input
                  type="number"
                  min="1"
                  value={form.approxDistanceKm ?? 100}
                  onChange={(e) => setForm((p) => ({ ...p, approxDistanceKm: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              Prepare E-Way Bill
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const ExtendEwayModal = ({ open, record, form, setForm, saving, onSubmit, onClose }) => {
  if (!open || !record) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Extend E-Way Bill ({record.documentNumber})</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label className="label text-xs">Remaining Distance (km) *</label>
            <input
              type="number"
              min="1"
              value={form.remainingDistanceKm ?? 150}
              onChange={(e) => setForm((p) => ({ ...p, remainingDistanceKm: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="label text-xs">Vehicle Number (if transhipped)</label>
            <input
              type="text"
              value={form.vehicleNumber || ''}
              onChange={(e) => setForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
              className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
            />
          </div>
          <div>
            <label className="label text-xs">Extension Reason</label>
            <input
              type="text"
              value={form.reason || ''}
              onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="Natural calamity / breakdown / transit delay"
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">Extend Validity</button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 5. Configurable TDS / TCS Section Rule Modal ────────────────────────────── */
export const TaxRuleModal = ({ open, editing, form, setForm, saving, err, onClearErr, onSubmit, onClose }) => {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-base font-bold text-slate-900">
            {editing ? `Edit ${editing.ruleType} Rule (${editing.sectionCode})` : `Configure ${form.ruleType || 'TDS'} Rule`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg"><X className="h-4 w-4" /></button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {err && <Alert type="error" message={err} onClose={onClearErr} />}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Rule Type *</label>
                <select
                  value={form.ruleType || 'TDS'}
                  disabled={Boolean(editing)}
                  onChange={(e) => setForm((p) => ({ ...p, ruleType: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="TDS">TDS</option>
                  <option value="TCS">TCS</option>
                </select>
              </div>
              <div>
                <label className="label text-xs">Section Code *</label>
                <input
                  type="text"
                  value={form.sectionCode || ''}
                  onChange={(e) => setForm((p) => ({ ...p, sectionCode: e.target.value.toUpperCase() }))}
                  placeholder={form.ruleType === 'TCS' ? 'e.g. 206C(1H)' : 'e.g. 194C / 194J'}
                  className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label text-xs">Nature / Rule Name *</label>
                <input
                  type="text"
                  value={form.name || ''}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Contractors / Professional Fees / Sale of Goods..."
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Standard Rate (%) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={form.rate ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, rate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">No-PAN Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={form.noPanRate ?? 20}
                  onChange={(e) => setForm((p) => ({ ...p, noPanRate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Single Txn Threshold (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.singleThreshold ?? 0}
                  onChange={(e) => setForm((p) => ({ ...p, singleThreshold: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Annual Threshold (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.annualThreshold ?? 0}
                  onChange={(e) => setForm((p) => ({ ...p, annualThreshold: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Effective From *</label>
                <input
                  type="date"
                  value={form.effectiveFrom || ''}
                  onChange={(e) => setForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs">Effective To (Optional)</label>
                <input
                  type="date"
                  value={form.effectiveTo || ''}
                  onChange={(e) => setForm((p) => ({ ...p, effectiveTo: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive !== false}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              />
              Rule is Active
            </label>
          </div>
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5">
              {saving && <LoadingSpinner size="sm" />}
              Save Rule
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 6. Record TDS / TCS Deduction/Collection Modal (with live preview & confirm) */
export const RecordTdsTcsModal = ({
  open,
  form,
  setForm,
  preview,
  onRunPreview,
  saving,
  err,
  onClearErr,
  lookups,
  onConfirmPost,
  onClose,
}) => {
  const [confirming, setConfirming] = useState(false)
  if (!open) return null

  const taxCategory = form.taxCategory === 'TCS' ? 'TCS' : 'TDS'
  const rules = (lookups.rules || []).filter((r) => r.ruleType === taxCategory && r.isActive !== false)
  const parties = taxCategory === 'TDS' ? lookups.suppliers || [] : lookups.customers || []
  const docs = taxCategory === 'TDS' ? lookups.purchaseBills || [] : lookups.salesInvoices || []

  const handleClose = () => {
    setConfirming(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Record {taxCategory} {taxCategory === 'TDS' ? 'Deduction' : 'Collection'}
            </h3>
            <p className="text-xs text-slate-500">Evaluates configured rules, thresholds &amp; PAN before posting ledger entry</p>
          </div>
          <button type="button" onClick={handleClose} className="p-1 text-slate-500 hover:bg-slate-200 rounded-lg"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {err && <Alert type="error" message={err} onClose={onClearErr} />}

          {confirming ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Confirm {taxCategory} Ledger Posting
              </div>
              <p className="text-slate-600">
                Posting this {taxCategory} entry will record the tax obligation and create a balanced double-entry Journal Entry in Accounting.
              </p>
              {preview?.calculation && (
                <div className="bg-white border border-amber-200 rounded-lg p-3 grid grid-cols-2 gap-2">
                  <div>Section: <strong>{preview.calculation.sectionCode}</strong></div>
                  <div>Applied Rate: <strong>{preview.calculation.appliedRate}%</strong></div>
                  <div>Taxable Amount: {formatINR(preview.calculation.taxableBase)}</div>
                  <div>{taxCategory} Amount: <strong className="text-navy-800">{formatINR(preview.calculation.tdsAmount ?? preview.calculation.tcsAmount)}</strong></div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Configured {taxCategory} Rule *</label>
                  <select
                    value={form.ruleId || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ruleId: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Select Section Rule...</option>
                    {rules.map((r) => (
                      <option key={r._id} value={r._id}>
                        Sec {r.sectionCode} — {r.name} ({r.rate}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label text-xs">{taxCategory === 'TDS' ? 'Supplier *' : 'Customer *'}</label>
                  <select
                    value={form.partyId || ''}
                    onChange={(e) => {
                      const found = parties.find((x) => String(x._id) === e.target.value)
                      setForm((p) => ({
                        ...p,
                        partyId: e.target.value,
                        partyPan: found?.pan || '',
                        partyGstin: found?.gstin || '',
                      }))
                    }}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Select {taxCategory === 'TDS' ? 'Supplier' : 'Customer'}...</option>
                    {parties.map((pt) => (
                      <option key={pt._id} value={pt._id}>{pt.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Link {taxCategory === 'TDS' ? 'Purchase Bill' : 'Sales Invoice'} (Optional)</label>
                  <select
                    value={form.sourceId || ''}
                    onChange={(e) => {
                      const doc = docs.find((d) => String(d._id) === e.target.value)
                      setForm((p) => ({
                        ...p,
                        sourceId: e.target.value,
                        sourceModel: doc ? (taxCategory === 'TDS' ? 'Purchase' : 'Sale') : 'Manual',
                        sourceNumber: doc ? (doc.billNumber || doc.invoiceNumber) : '',
                        taxableAmount: doc ? doc.subtotal : p.taxableAmount,
                      }))
                    }}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Manual / Direct Payment</option>
                    {docs.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.billNumber || d.invoiceNumber} — Taxable {formatINR(d.subtotal)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Gross / Taxable Amount (₹) *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.taxableAmount ?? ''}
                    onChange={(e) => setForm((p) => ({ ...p, taxableAmount: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="label text-xs">Party PAN (Auto-extracted if GSTIN present)</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.partyPan || ''}
                    onChange={(e) => setForm((p) => ({ ...p, partyPan: e.target.value.toUpperCase() }))}
                    placeholder="ABCDE1234F"
                    className="input-field py-2 text-xs sm:text-sm font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="label text-xs">Deduction / Collection Date *</label>
                  <input
                    type="date"
                    value={form.transactionDate || ''}
                    onChange={(e) => setForm((p) => ({ ...p, transactionDate: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="label text-xs">Payment / Receipt Reference</label>
                  <input
                    type="text"
                    value={form.paymentReference || ''}
                    onChange={(e) => setForm((p) => ({ ...p, paymentReference: e.target.value }))}
                    placeholder="PMT / UTR Ref"
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <button
                    type="button"
                    onClick={onRunPreview}
                    className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5 w-full justify-center"
                  >
                    <Calculator className="h-3.5 w-3.5" /> Calculate Applicability
                  </button>
                </div>
              </div>

              {preview?.calculation && (
                <div className={`rounded-xl border p-3.5 text-xs space-y-1 ${preview.calculation.applicable ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span>
                      {preview.calculation.applicable
                        ? `Applicable — ${taxCategory} ${preview.calculation.sectionCode} @ ${preview.calculation.appliedRate}%`
                        : 'Not Applicable Under Current Rule'}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {formatINR(preview.calculation.tdsAmount ?? preview.calculation.tcsAmount)}
                    </span>
                  </div>
                  <p className="text-slate-600">{preview.calculation.reason}</p>
                </div>
              )}
            </>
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
                Confirm &amp; Post {taxCategory}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={handleClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
              <button
                type="button"
                disabled={!form.ruleId || !form.partyId || !form.taxableAmount}
                onClick={() => setConfirming(true)}
                className="btn-primary text-xs py-2 px-5 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" /> Review &amp; Post
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── 7. GST Summary Reports (GSTR-1, GSTR-3B, ITC, Liability + CSV/HTML Export) */
export const GstReportsModal = ({ open, reportData, onClose }) => {
  const [reportTab, setReportTab] = useState('gstr3b')
  if (!open || !reportData) return null
  const { reports, transactions = [] } = reportData

  const exportCsvExcel = () => {
    const headers = ['Doc Number,Date,Period,Direction,Party,GSTIN,Taxable,CGST,SGST,IGST,Total GST,Grand Total,ITC Status']
    const lines = transactions.map((t) =>
      [
        t.documentNumber,
        formatDate(t.documentDate),
        t.taxPeriod,
        t.direction,
        `"${String(t.partyName || '').replace(/"/g, '""')}"`,
        t.partyGstin || '',
        t.taxableValue,
        t.cgstAmount,
        t.sgstAmount,
        t.igstAmount,
        t.totalGst,
        t.grandTotal,
        t.itcEligibility,
      ].join(',')
    )
    const blob = new Blob([[...headers, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `gst-transactions-summary.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    const html = `<!DOCTYPE html><html><head><title>GST Internal Summary Report</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}th,td{padding:8px;border:1px solid #cbd5e1;text-align:left}</style></head><body>
      <h1 style="margin:0;font-size:18px">GST Management Summary (GSTR-1 &amp; GSTR-3B Prep)</h1>
      <p style="font-size:12px;color:#b45309">${esc(reports?.disclaimer)}</p>
      <table><thead><tr><th>Section / Component</th><th>Taxable Value</th><th>Total GST</th></tr></thead>
      <tbody>
        <tr><td>Output GST (Sales - Credit Notes)</td><td>${esc(formatINR(reports?.outputSummary?.taxableValue))}</td><td>${esc(formatINR(reports?.outputSummary?.totalOutputGst))}</td></tr>
        <tr><td>Eligible Input Tax Credit (Purchases)</td><td>${esc(formatINR(reports?.itcSummary?.taxableValue))}</td><td>${esc(formatINR(reports?.itcSummary?.eligibleItcTotal))}</td></tr>
        <tr><td>Ineligible / Blocked ITC</td><td>—</td><td>${esc(formatINR(reports?.itcSummary?.ineligibleItcTotal))}</td></tr>
        <tr><td><strong>Net GST Payable / (Receivable Credit)</strong></td><td>—</td><td><strong>${esc(
          reports?.liability?.netGstPayable > 0
            ? formatINR(reports.liability.netGstPayable)
            : `(${formatINR(reports?.liability?.netGstReceivable)})`
        )}</strong></td></tr>
      </tbody></table>
    </body></html>`
    const win = window.open('', '_blank', 'width=900,height=680')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">GST Reports (GSTR-1 &amp; GSTR-3B Prep)</h3>
            <p className="text-[11px] text-amber-700 font-medium">{reports?.disclaimer}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Printer className="h-3.5 w-3.5" /> PDF / Print
            </button>
            <button type="button" onClick={exportCsvExcel} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> Export Excel (CSV)
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"><X className="h-4 w-4" /></button>
          </div>
        </div>

        <div className="px-4 sm:px-6 pt-3 border-b border-slate-200 flex gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'gstr3b', label: 'GSTR-3B Summary & Liability' },
            { id: 'gstr1', label: 'GSTR-1 Outward Breakdown' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-xl border-b-2 whitespace-nowrap ${
                reportTab === t.id ? 'border-navy-800 text-navy-800 bg-navy-50/40' : 'border-transparent text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
          {reportTab === 'gstr3b' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900">3.1 Outward Supplies (Output GST)</h4>
                <div className="flex justify-between"><span>Taxable Value:</span><strong>{formatINR(reports?.outputSummary?.taxableValue)}</strong></div>
                <div className="flex justify-between"><span>CGST:</span><span>{formatINR(reports?.outputSummary?.cgst)}</span></div>
                <div className="flex justify-between"><span>SGST:</span><span>{formatINR(reports?.outputSummary?.sgst)}</span></div>
                <div className="flex justify-between"><span>IGST:</span><span>{formatINR(reports?.outputSummary?.igst)}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-slate-900">
                  <span>Total Output Tax:</span><span>{formatINR(reports?.outputSummary?.totalOutputGst)}</span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="font-bold text-slate-900">4 &amp; 6.1 ITC &amp; Net Liability</h4>
                <div className="flex justify-between"><span>Eligible ITC (CGST+SGST+IGST):</span><strong className="text-emerald-700">{formatINR(reports?.itcSummary?.eligibleItcTotal)}</strong></div>
                <div className="flex justify-between"><span>Ineligible / Blocked 17(5):</span><span className="text-rose-700">{formatINR(reports?.itcSummary?.ineligibleItcTotal)}</span></div>
                <div className="flex justify-between"><span>RCM GST Addition:</span><span>{formatINR(reports?.liability?.rcmGstTotal)}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-navy-900">
                  <span>Net GST Payable:</span><span>{formatINR(reports?.liability?.netGstPayable)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Excess ITC Credit Receivable:</span><span>{formatINR(reports?.liability?.netGstReceivable)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">GSTR-1 Table</th>
                      <th className="py-2.5 px-3 text-right">Docs</th>
                      <th className="py-2.5 px-3 text-right">Taxable</th>
                      <th className="py-2.5 px-3 text-right">CGST</th>
                      <th className="py-2.5 px-3 text-right">SGST</th>
                      <th className="py-2.5 px-3 text-right">IGST</th>
                      <th className="py-2.5 px-3 text-right">Total GST</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      { label: 'B2B Registered Supplies', d: reports?.gstr1?.b2b },
                      { label: 'B2C Unregistered Supplies', d: reports?.gstr1?.b2c },
                      { label: 'Credit / Debit Notes', d: reports?.gstr1?.creditDebitNotes },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 px-3 font-medium">{row.label}</td>
                        <td className="py-2 px-3 text-right">{row.d?.count || 0}</td>
                        <td className="py-2 px-3 text-right">{formatINR(row.d?.taxableValue)}</td>
                        <td className="py-2 px-3 text-right">{formatINR(row.d?.cgst)}</td>
                        <td className="py-2 px-3 text-right">{formatINR(row.d?.sgst)}</td>
                        <td className="py-2 px-3 text-right">{formatINR(row.d?.igst)}</td>
                        <td className="py-2 px-3 text-right font-semibold">{formatINR(row.d?.totalGst)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(reports?.gstr1?.hsnSummary || []).length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3">HSN / SAC Code</th>
                        <th className="py-2 px-3 text-right">Supply Count</th>
                        <th className="py-2 px-3 text-right">Taxable Value</th>
                        <th className="py-2 px-3 text-right">Total Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reports.gstr1.hsnSummary.map((h) => (
                        <tr key={h.hsnSac}>
                          <td className="py-2 px-3 font-mono font-semibold">{h.hsnSac}</td>
                          <td className="py-2 px-3 text-right">{h.count}</td>
                          <td className="py-2 px-3 text-right">{formatINR(h.taxableValue)}</td>
                          <td className="py-2 px-3 text-right font-semibold">{formatINR(h.totalGst)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
