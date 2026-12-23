import React, { useState, useEffect } from 'react'
import {
  X,
  Upload,
  FileText,
  Eye,
  Trash2,
  ArrowRightLeft,
  Wrench,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  Plus,
} from 'lucide-react'
import Alert from '../common/Alert'
import fixedAssetService from '../../services/fixedAssetService'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const MAX_FILE_BYTES = 3 * 1024 * 1024

const readFileAsBase64 = (file) =>
  new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file selected'))
    if (file.size > MAX_FILE_BYTES) return reject(new Error('File size exceeds 3 MB limit.'))
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'application/pdf']
    if (!allowed.includes(file.type)) {
      return reject(new Error('Unsupported file type. Allowed: PNG, JPEG, WEBP, or PDF.'))
    }
    const reader = new FileReader()
    reader.onload = () => {
      resolve({
        originalName: file.name,
        mimeType: file.type,
        size: file.size,
        base64Data: reader.result,
      })
    }
    reader.onerror = () => reject(new Error('Unable to read selected file.'))
    reader.readAsDataURL(file)
  })

// ── 1. Asset Register Form Modal ─────────────────────────────────────────────
export const AssetFormModal = ({
  open,
  editing,
  form,
  setForm,
  errors,
  errMsg,
  saving,
  lookups,
  pendingDocs,
  setPendingDocs,
  onClose,
  onSubmit,
}) => {
  const [uploadErr, setUploadErr] = useState('')
  const [docType, setDocType] = useState('invoice')

  if (!open) return null

  const categories = lookups.categories || []
  const selectedCat = categories.find((c) => c._id === form.category)
  const bills = lookups.eligiblePurchaseBills || []

  const handleCategoryChange = (catId) => {
    const cat = categories.find((c) => c._id === catId)
    if (!cat) {
      setForm((f) => ({ ...f, category: catId }))
      return
    }
    const cost = Number(form.purchaseCost || 0)
    const suggestedResidual = cat.isDepreciable
      ? Math.round(((cost * Number(cat.defaultResidualPct || 5)) / 100) * 100) / 100
      : cost
    setForm((f) => ({
      ...f,
      category: catId,
      isDepreciable: cat.isDepreciable,
      depreciationMethod: cat.defaultDepreciationMethod || 'SLM',
      usefulLifeYears: cat.defaultUsefulLifeYears ?? 5,
      depreciationRatePct: cat.defaultDepreciationRatePct ?? 15,
      residualValue: cost > 0 ? suggestedResidual : f.residualValue,
      assetAccount: cat.assetAccount?._id || cat.assetAccount || f.assetAccount,
      accumulatedDepAccount: cat.accumulatedDepAccount?._id || cat.accumulatedDepAccount || f.accumulatedDepAccount,
      depExpenseAccount: cat.depExpenseAccount?._id || cat.depExpenseAccount || f.depExpenseAccount,
      disposalGainLossAccount: cat.disposalGainLossAccount?._id || cat.disposalGainLossAccount || f.disposalGainLossAccount,
    }))
  }

  const handleSelectPurchaseBill = (val) => {
    if (!val) {
      setForm((f) => ({ ...f, linkedPurchaseId: '', linkedPurchaseLineId: '' }))
      return
    }
    const [billId, lineId = ''] = val.split('::')
    const bill = bills.find((b) => b._id === billId)
    if (!bill) return
    const item = lineId ? (bill.items || []).find((it) => String(it._id) === lineId) : null
    const cost = item ? Number(item.taxableAmount || item.total || 0) : Number(bill.grandTotal || 0)
    setForm((f) => ({
      ...f,
      linkedPurchaseId: bill._id,
      linkedPurchaseLineId: lineId,
      name: f.name || (item ? item.name : ''),
      purchaseDate: bill.billDate ? String(bill.billDate).slice(0, 10) : f.purchaseDate,
      putToUseDate: bill.billDate ? String(bill.billDate).slice(0, 10) : f.putToUseDate,
      purchaseCost: cost || f.purchaseCost,
      supplier: bill.supplier || '',
      supplierName: bill.supplierName || '',
      vendorInvoiceNo: bill.vendorInvoiceNo || '',
      purchaseReference: bill.billNumber || '',
    }))
  }

  const handleDocSelect = async (e) => {
    setUploadErr('')
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const parsed = await readFileAsBase64(file)
      setPendingDocs((prev) => [...prev, { ...parsed, docType }])
    } catch (err) {
      setUploadErr(err.message)
    }
  }

  const billSelectionValue = form.linkedPurchaseId
    ? `${form.linkedPurchaseId}::${form.linkedPurchaseLineId || ''}`
    : ''

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editing ? `Edit Fixed Asset — ${editing.assetCode}` : 'Register Fixed Asset'}
            </h3>
            <p className="text-xs text-slate-500">
              Asset details, supplier/purchase bill link, depreciation policy &amp; ledger mapping
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-4 sm:p-6 space-y-5">
          {errMsg && <Alert type="error" message={errMsg} />}

          {/* Optional Purchase Bill Link (when creating) */}
          {!editing && bills.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Link Existing Purchase Bill (Optional — prevents duplicate capitalization)
              </label>
              <select
                value={billSelectionValue}
                onChange={(e) => handleSelectPurchaseBill(e.target.value)}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Manual Registration (No Purchase Bill link)</option>
                {bills.map((b) => (
                  <optgroup key={b._id} label={`${b.billNumber} — ${b.supplierName} (${formatINR(b.grandTotal)})`}>
                    <option value={`${b._id}::`} disabled={Boolean(b.registeredAssetCode)}>
                      Full Bill {b.billNumber} — {formatINR(b.grandTotal)}
                      {b.registeredAssetCode ? ` [Already linked: ${b.registeredAssetCode}]` : ''}
                    </option>
                    {(b.items || []).map((it) => (
                      <option key={it._id} value={`${b._id}::${it._id}`} disabled={Boolean(it.registeredAssetCode)}>
                        ↳ Item: {it.name} ({formatINR(it.taxableAmount || it.total)})
                        {it.registeredAssetCode ? ` [Registered: ${it.registeredAssetCode}]` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          {/* Core Identity & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Asset Name *</label>
              <input
                type="text"
                value={form.name || ''}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g., CNC Milling Machine / Dell Precision"
                className="input-field py-2 text-xs sm:text-sm"
              />
              {errors.name && <p className="text-[11px] text-rose-600 mt-0.5">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Asset Category *</label>
              <select
                value={form.category || ''}
                onChange={(e) => handleCategoryChange(e.target.value)}
                disabled={Boolean(editing)}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.defaultDepreciationMethod})
                  </option>
                ))}
              </select>
              {errors.category && <p className="text-[11px] text-rose-600 mt-0.5">{errors.category}</p>}
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Asset Code (Optional)</label>
                <input
                  type="text"
                  value={form.assetCode || ''}
                  onChange={(e) => setForm((f) => ({ ...f, assetCode: e.target.value.toUpperCase() }))}
                  placeholder="Auto-generated (e.g., FA-2627-001)"
                  className="input-field py-2 text-xs sm:text-sm uppercase"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Serial / Asset Tag Number</label>
              <input
                type="text"
                value={form.serialNumber || ''}
                onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value }))}
                placeholder="Manufacturer Serial #"
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Specifications</label>
              <textarea
                rows={2}
                value={form.description || ''}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Model specs, capacity, installation notes..."
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          {/* Purchase, Cost & Depreciation Config */}
          <div className="border-t border-slate-200 pt-4 space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Cost, Valuation &amp; Depreciation Policy
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Date *</label>
                <input
                  type="date"
                  value={form.purchaseDate || ''}
                  onChange={(e) => setForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                  disabled={Boolean(editing)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Put To Use Date</label>
                <input
                  type="date"
                  value={form.putToUseDate || form.purchaseDate || ''}
                  onChange={(e) => setForm((f) => ({ ...f, putToUseDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Cost (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.purchaseCost || ''}
                  onChange={(e) => setForm((f) => ({ ...f, purchaseCost: e.target.value }))}
                  placeholder="0.00"
                  className="input-field py-2 text-xs sm:text-sm"
                />
                {errors.purchaseCost && <p className="text-[11px] text-rose-600 mt-0.5">{errors.purchaseCost}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Depreciation Method</label>
                <select
                  value={form.depreciationMethod || 'SLM'}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      depreciationMethod: e.target.value,
                      isDepreciable: e.target.value !== 'None',
                    }))
                  }
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="SLM">Straight Line Method (SLM)</option>
                  <option value="WDV">Written Down Value (WDV)</option>
                  <option value="None">Non-Depreciable (Land / Policy)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Useful Life (Years)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={form.usefulLifeYears ?? 5}
                  onChange={(e) => setForm((f) => ({ ...f, usefulLifeYears: e.target.value }))}
                  disabled={form.depreciationMethod === 'None'}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {form.depreciationMethod === 'WDV' ? 'WDV Rate (% p.a.) *' : 'Residual / Salvage Value (₹)'}
                </label>
                {form.depreciationMethod === 'WDV' ? (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={form.depreciationRatePct ?? 15}
                    onChange={(e) => setForm((f) => ({ ...f, depreciationRatePct: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                ) : (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.residualValue ?? 0}
                    onChange={(e) => setForm((f) => ({ ...f, residualValue: e.target.value }))}
                    disabled={form.depreciationMethod === 'None'}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                )}
              </div>

              {form.depreciationMethod === 'WDV' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Residual / Salvage Value (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.residualValue ?? 0}
                    onChange={(e) => setForm((f) => ({ ...f, residualValue: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pro-Rata Policy</label>
                <select
                  value={form.proratePolicy || 'actual_days'}
                  onChange={(e) => setForm((f) => ({ ...f, proratePolicy: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="actual_days">Actual Days in Period</option>
                  <option value="full_month">Full Month</option>
                  <option value="full_year">Full Year</option>
                </select>
              </div>
            </div>

            {selectedCat && !selectedCat.isDepreciable && form.depreciationMethod === 'None' && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                {selectedCat.name} is configured as non-depreciable by default. Switch method if your policy requires depreciation.
              </p>
            )}
          </div>

          {/* Supplier, Location, Employee & Warranty */}
          <div className="border-t border-slate-200 pt-4 space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Supplier, Assignment &amp; Warranty
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier (Masters)</label>
                <select
                  value={form.supplier || ''}
                  onChange={(e) => {
                    const sup = (lookups.suppliers || []).find((s) => s._id === e.target.value)
                    setForm((f) => ({ ...f, supplier: e.target.value, supplierName: sup?.name || '' }))
                  }}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Select Supplier</option>
                  {(lookups.suppliers || []).map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Invoice # / Reference</label>
                <input
                  type="text"
                  value={form.vendorInvoiceNo || ''}
                  onChange={(e) => setForm((f) => ({ ...f, vendorInvoiceNo: e.target.value }))}
                  placeholder="Supplier Invoice # / PO #"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
                <input
                  type="text"
                  value={form.location || ''}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  placeholder="e.g., Chennai HQ / Plant-2"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  value={form.department || ''}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                  placeholder="e.g., Manufacturing / IT / Admin"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Employee</label>
                <select
                  value={form.assignedEmployee || ''}
                  onChange={(e) => setForm((f) => ({ ...f, assignedEmployee: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Unassigned / Department Pool</option>
                  {(lookups.employees || []).map((emp) => (
                    <option key={emp._id} value={emp._id}>{emp.name} ({emp.role})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Warranty Expiry &amp; Provider</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={form.warrantyExpiry || ''}
                    onChange={(e) => setForm((f) => ({ ...f, warrantyExpiry: e.target.value }))}
                    className="input-field py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={form.warrantyProvider || ''}
                    onChange={(e) => setForm((f) => ({ ...f, warrantyProvider: e.target.value }))}
                    placeholder="OEM / Vendor"
                    className="input-field py-2 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Optional Capitalization Journal Posting on Create */}
          {!editing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.postAcquisitionToAccounting)}
                  onChange={(e) => setForm((f) => ({ ...f, postAcquisitionToAccounting: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                Post Asset Acquisition Journal Entry automatically (Dr Fixed Asset / Cr Payable or Bank)
              </label>

              {form.postAcquisitionToAccounting && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Acquisition Settlement Mode</label>
                    <select
                      value={form.acquisitionPaymentMode || 'payable'}
                      onChange={(e) => setForm((f) => ({ ...f, acquisitionPaymentMode: e.target.value }))}
                      className="input-field py-1.5 text-xs"
                    >
                      <option value="payable">Credit Supplier Payable</option>
                      <option value="bank">Direct Bank Payment</option>
                      <option value="cash">Cash in Hand</option>
                    </select>
                  </div>
                  {form.acquisitionPaymentMode === 'bank' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bank Account *</label>
                      <select
                        value={form.acquisitionBankAccount || ''}
                        onChange={(e) => setForm((f) => ({ ...f, acquisitionBankAccount: e.target.value }))}
                        className="input-field py-1.5 text-xs"
                      >
                        <option value="">Select Bank Account</option>
                        {(lookups.banks || []).map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.bankName} — {b.accountName} ({formatINR(b.currentBalance)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Upload Documents on Create */}
          {!editing && (
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Attach Invoice / Warranty / Asset Image (PNG, JPEG, WEBP, PDF ≤ 3 MB)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="input-field py-1 px-2 text-xs w-auto"
                  >
                    <option value="invoice">Purchase Invoice</option>
                    <option value="warranty">Warranty Doc</option>
                    <option value="image">Asset Photo</option>
                    <option value="other">Other</option>
                  </select>
                  <label className="btn-secondary text-xs py-1.5 px-3 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="h-3.5 w-3.5" /> Add File
                    <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleDocSelect} className="hidden" />
                  </label>
                </div>
              </div>
              {uploadErr && <p className="text-xs text-rose-600">{uploadErr}</p>}
              {pendingDocs.length > 0 && (
                <div className="space-y-1.5">
                  {pendingDocs.map((doc, idx) => (
                    <div key={`${doc.originalName}-${idx}`} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
                      <span className="truncate font-medium text-slate-700">
                        [{doc.docType}] {doc.originalName} ({Math.round(doc.size / 1024)} KB)
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDocs((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 hover:text-rose-800 ml-2"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Saving...' : editing ? 'Update Fixed Asset' : 'Register Asset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 2. Asset Detail, Documents, Movements, Maintenance & Schedule Modal ──────
export const AssetDetailModal = ({
  open,
  asset,
  depreciationHistory = [],
  onClose,
  onOpenTransfer,
  onOpenMaintenance,
  onRefreshAsset,
}) => {
  const [subTab, setSubTab] = useState('overview')
  const [scheduleType, setScheduleType] = useState('yearly')
  const [scheduleData, setScheduleData] = useState([])
  const [loadingSchedule, setLoadingSchedule] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewMime, setPreviewMime] = useState('')
  const [previewName, setPreviewName] = useState('')
  const [docType, setDocType] = useState('invoice')
  const [uploading, setUploading] = useState(false)
  const [docErr, setDocErr] = useState('')

  useEffect(() => {
    setPreviewUrl('')
    setDocErr('')
    if (open && asset?._id && subTab === 'schedule') {
      setLoadingSchedule(true)
      fixedAssetService
        .getAssetSchedule(asset._id, scheduleType)
        .then((res) => setScheduleData(res.data?.data?.schedule || []))
        .catch(() => setScheduleData([]))
        .finally(() => setLoadingSchedule(false))
    }
  }, [open, asset?._id, subTab, scheduleType])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  if (!open || !asset) return null

  const handlePreviewDoc = async (att) => {
    setDocErr('')
    try {
      const res = await fixedAssetService.fetchAttachmentBlob(asset._id, att.fileId)
      const url = URL.createObjectURL(res.data)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(url)
      setPreviewMime(att.mimeType)
      setPreviewName(att.originalName)
    } catch (err) {
      setDocErr(err?.response?.data?.message || 'Unable to load attachment preview.')
    }
  }

  const handleUploadNewDoc = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setDocErr('')
    setUploading(true)
    try {
      const parsed = await readFileAsBase64(file)
      await fixedAssetService.uploadAttachment(asset._id, { ...parsed, docType })
      await onRefreshAsset(asset._id)
    } catch (err) {
      setDocErr(err?.response?.data?.message || err.message || 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {asset.assetCode} — {asset.name}
            </h3>
            <p className="text-xs text-slate-500">
              {asset.categoryName} · {asset.status} · {asset.depreciationMethod}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {/* Sub-navigation inside detail modal */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
            {[
              { id: 'overview', label: 'Financials & Details' },
              { id: 'schedule', label: 'Depreciation Schedule' },
              { id: 'movements', label: `Movements (${(asset.movementHistory || []).length})` },
              { id: 'maintenance', label: `Maintenance (${(asset.maintenanceHistory || []).length})` },
              { id: 'documents', label: `Documents (${(asset.attachments || []).length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subTab === t.id ? 'bg-navy-800 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500">Original Cost</p>
                  <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">{formatINR(asset.purchaseCost)}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500">Accumulated Dep.</p>
                  <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5">{formatINR(asset.accumulatedDepreciation)}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500">Current Book Value</p>
                  <p className="text-sm sm:text-base font-bold text-emerald-700 mt-0.5">{formatINR(asset.currentBookValue)}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500">Residual Value</p>
                  <p className="text-sm sm:text-base font-bold text-slate-700 mt-0.5">{formatINR(asset.residualValue)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="space-y-1.5">
                  <p><span className="text-slate-500">Purchase Date:</span> <strong>{formatDate(asset.purchaseDate)}</strong></p>
                  <p><span className="text-slate-500">Put To Use Date:</span> <strong>{formatDate(asset.putToUseDate)}</strong></p>
                  <p><span className="text-slate-500">Supplier:</span> <strong>{asset.supplierName || '—'}</strong></p>
                  <p><span className="text-slate-500">Vendor Invoice #:</span> <strong>{asset.vendorInvoiceNo || asset.linkedPurchaseNumber || '—'}</strong></p>
                  <p><span className="text-slate-500">Serial Number:</span> <strong>{asset.serialNumber || '—'}</strong></p>
                </div>
                <div className="space-y-1.5">
                  <p><span className="text-slate-500">Location:</span> <strong>{asset.location || '—'}</strong></p>
                  <p><span className="text-slate-500">Department:</span> <strong>{asset.department || '—'}</strong></p>
                  <p><span className="text-slate-500">Assigned To:</span> <strong>{asset.assignedEmployeeName || 'Unassigned'}</strong></p>
                  <p><span className="text-slate-500">Warranty:</span> <strong>{asset.warrantyExpiry ? `${formatDate(asset.warrantyExpiry)} (${asset.warrantyProvider || 'OEM'})` : '—'}</strong></p>
                  <p><span className="text-slate-500">Acquisition JV:</span> <strong>{asset.acquisitionJournalEntryId?.entryNumber || 'Not posted'}</strong></p>
                </div>
              </div>

              {asset.disposal?.isDisposed && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs space-y-1">
                  <p className="font-bold text-rose-900">Disposal Summary</p>
                  <p>Date: <strong>{formatDate(asset.disposal.disposalDate)}</strong> · Reason: <strong>{asset.disposal.disposalReason}</strong></p>
                  <p>
                    Proceeds: <strong>{formatINR(asset.disposal.disposalProceeds)}</strong> · Book Value at Disposal:{' '}
                    <strong>{formatINR(asset.disposal.bookValueAtDisposal)}</strong> · Net {asset.disposal.disposalType}:{' '}
                    <strong>{formatINR(Math.abs(asset.disposal.profitOrLoss || 0))}</strong>
                  </p>
                  <p>Journal Entry: <strong>{asset.disposal.journalEntryId?.entryNumber || '—'}</strong></p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Asset Depreciation Posting History
                </h4>
                {depreciationHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No depreciation calculations or postings recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="p-2.5">Dep #</th>
                          <th className="p-2.5">Period</th>
                          <th className="p-2.5 text-right">Opening</th>
                          <th className="p-2.5 text-right">Dep Amount</th>
                          <th className="p-2.5 text-right">Closing Book</th>
                          <th className="p-2.5">Status / JV</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {depreciationHistory.map((d) => (
                          <tr key={d._id}>
                            <td className="p-2.5 font-medium">{d.depreciationNumber}</td>
                            <td className="p-2.5">{d.periodKey}</td>
                            <td className="p-2.5 text-right">{formatINR(d.openingBookValue)}</td>
                            <td className="p-2.5 text-right font-semibold text-amber-700">{formatINR(d.depreciationAmount)}</td>
                            <td className="p-2.5 text-right">{formatINR(d.closingBookValue)}</td>
                            <td className="p-2.5">
                              {d.status} {d.journalEntryId?.entryNumber ? `(${d.journalEntryId.entryNumber})` : ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {subTab === 'schedule' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Policy: <strong>{asset.depreciationMethod}</strong> · Useful Life: <strong>{asset.usefulLifeYears} yrs</strong> · Rate: <strong>{asset.depreciationRatePct}%</strong>
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScheduleType('yearly')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${scheduleType === 'yearly' ? 'bg-navy-800 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    Yearly (FY)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('monthly')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${scheduleType === 'monthly' ? 'bg-navy-800 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    Monthly
                  </button>
                </div>
              </div>
              {loadingSchedule ? (
                <p className="text-xs text-slate-500 py-4">Calculating schedule...</p>
              ) : scheduleData.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No depreciable periods available (non-depreciable or fully depreciated).</p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 sticky top-0">
                      <tr>
                        <th className="p-2.5">Period</th>
                        <th className="p-2.5">FY</th>
                        <th className="p-2.5 text-right">Opening Book</th>
                        <th className="p-2.5 text-right">Depreciation</th>
                        <th className="p-2.5 text-right">Accumulated</th>
                        <th className="p-2.5 text-right">Closing Book</th>
                        <th className="p-2.5">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {scheduleData.map((row) => (
                        <tr key={row.periodKey}>
                          <td className="p-2.5 font-medium">{row.periodKey}</td>
                          <td className="p-2.5">{row.financialYear}</td>
                          <td className="p-2.5 text-right">{formatINR(row.openingBookValue)}</td>
                          <td className="p-2.5 text-right font-semibold">{formatINR(row.depreciationAmount)}</td>
                          <td className="p-2.5 text-right">{formatINR(row.closingAccumulatedDep)}</td>
                          <td className="p-2.5 text-right font-semibold text-navy-800">{formatINR(row.closingBookValue)}</td>
                          <td className="p-2.5">{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {subTab === 'movements' && (
            <div className="space-y-3">
              {asset.status !== 'Disposed' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onOpenTransfer(asset)}
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Record Transfer
                  </button>
                </div>
              )}
              {(asset.movementHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500">No asset transfers or location movements recorded.</p>
              ) : (
                <div className="space-y-2">
                  {[...(asset.movementHistory || [])].reverse().map((m, i) => (
                    <div key={m._id || i} className="border border-slate-200 rounded-xl p-3 text-xs bg-slate-50/50 space-y-1">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{formatDate(m.movedAt)}</span>
                        <span>By {m.movedByName || 'System'}</span>
                      </div>
                      <p>
                        Location: {m.fromLocation || '—'} → <strong>{m.toLocation || '—'}</strong> · Dept: {m.fromDepartment || '—'} →{' '}
                        <strong>{m.toDepartment || '—'}</strong>
                      </p>
                      <p>
                        Custodian: {m.fromEmployeeName || 'Unassigned'} → <strong>{m.toEmployeeName || 'Unassigned'}</strong>
                      </p>
                      {m.reason && <p className="text-slate-600">Reason: {m.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'maintenance' && (
            <div className="space-y-3">
              {asset.status !== 'Disposed' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onOpenMaintenance(asset)}
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <Wrench className="h-3.5 w-3.5" /> Add Maintenance Log
                  </button>
                </div>
              )}
              {(asset.maintenanceHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500">No maintenance logs recorded.</p>
              ) : (
                <div className="space-y-2">
                  {[...(asset.maintenanceHistory || [])].reverse().map((m, i) => (
                    <div key={m._id || i} className="border border-slate-200 rounded-xl p-3 text-xs bg-slate-50/50 space-y-1">
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>{formatDate(m.maintenanceDate)}</span>
                        <span>Cost: {formatINR(m.cost)}</span>
                      </div>
                      <p className="text-slate-800">{m.description}</p>
                      <p className="text-slate-500">
                        Vendor: {m.vendorName || 'Internal'} · Next Due: {formatDate(m.nextDueDate)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'documents' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <span className="text-xs font-medium text-slate-700">Upload Purchase Invoice, Warranty, Image, or Disposal Doc</span>
                <div className="flex items-center gap-2">
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} className="input-field py-1 px-2 text-xs w-auto">
                    <option value="invoice">Invoice</option>
                    <option value="warranty">Warranty</option>
                    <option value="image">Asset Image</option>
                    <option value="disposal">Disposal Doc</option>
                    <option value="other">Other</option>
                  </select>
                  <label className="btn-primary text-xs py-1.5 px-3 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Upload'}
                    <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleUploadNewDoc} disabled={uploading} className="hidden" />
                  </label>
                </div>
              </div>
              {docErr && <Alert type="error" message={docErr} />}
              {(asset.attachments || []).length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded for this asset.</p>
              ) : (
                <div className="space-y-2">
                  {(asset.attachments || []).map((att) => (
                    <div key={att.fileId} className="flex items-center justify-between border border-slate-200 rounded-xl px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-4 w-4 text-navy-700 shrink-0" />
                        <span className="truncate font-medium">
                          [{att.docType}] {att.originalName} ({Math.round(att.size / 1024)} KB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePreviewDoc(att)}
                        className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1 shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {previewUrl && (
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Preview: {previewName}</span>
                    <button type="button" onClick={() => setPreviewUrl('')} className="text-slate-500 hover:text-slate-800">
                      Close Preview
                    </button>
                  </div>
                  {previewMime === 'application/pdf' ? (
                    <iframe title={previewName} src={previewUrl} className="w-full h-80 rounded-lg border border-slate-200" />
                  ) : (
                    <img src={previewUrl} alt={previewName} className="max-h-80 rounded-lg object-contain mx-auto" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── 3. Transfer / Assignment Modal ───────────────────────────────────────────
export const TransferAssetModal = ({ open, asset, form, setForm, saving, errMsg, employees, onClose, onSubmit }) => {
  if (!open || !asset) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Transfer / Assign — {asset.assetCode}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="p-5 space-y-3.5">
          {errMsg && <Alert type="error" message={errMsg} />}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Location</label>
            <input
              type="text"
              value={form.toLocation || ''}
              onChange={(e) => setForm((f) => ({ ...f, toLocation: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Department</label>
            <input
              type="text"
              value={form.toDepartment || ''}
              onChange={(e) => setForm((f) => ({ ...f, toDepartment: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Assigned Employee</label>
            <select
              value={form.toEmployee || ''}
              onChange={(e) => setForm((f) => ({ ...f, toEmployee: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="">Unassigned</option>
              {(employees || []).map((emp) => (
                <option key={emp._id} value={emp._id}>{emp.name} ({emp.role})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Transfer Reason / Remarks</label>
            <input
              type="text"
              value={form.reason || ''}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="e.g., Floor reallocation / New project team"
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Recording...' : 'Save Movement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 4. Maintenance Log Modal ─────────────────────────────────────────────────
export const MaintenanceModal = ({ open, asset, form, setForm, saving, errMsg, onClose, onSubmit }) => {
  if (!open || !asset) return null
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Record Maintenance — {asset.assetCode}</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={onSubmit} className="p-5 space-y-3.5">
          {errMsg && <Alert type="error" message={errMsg} />}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service Date</label>
              <input
                type="date"
                value={form.maintenanceDate || ''}
                onChange={(e) => setForm((f) => ({ ...f, maintenanceDate: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service Cost (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.cost || ''}
                onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Description *</label>
            <textarea
              rows={2}
              value={form.description || ''}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Calibration, part replacement, preventive servicing..."
              className="input-field py-2 text-xs sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Service Vendor</label>
              <input
                type="text"
                value={form.vendorName || ''}
                onChange={(e) => setForm((f) => ({ ...f, vendorName: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Update Asset Status</label>
              <select
                value={form.setStatus || ''}
                onChange={(e) => setForm((f) => ({ ...f, setStatus: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="">Keep Current ({asset.status})</option>
                <option value="Under Maintenance">Under Maintenance</option>
                <option value="Active">Return to Active</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Saving...' : 'Save Maintenance'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 5. Asset Disposal Modal (with Live Gain/Loss Preview & Confirm) ──────────
export const DisposalModal = ({
  open,
  assetsList = [],
  banks = [],
  form,
  setForm,
  pendingDisposalDoc,
  setPendingDisposalDoc,
  saving,
  errMsg,
  onClose,
  onSubmit,
}) => {
  const [confirmStep, setConfirmStep] = useState(false)
  const [docErr, setDocErr] = useState('')

  useEffect(() => {
    setConfirmStep(false)
    setDocErr('')
  }, [open, form.assetId])

  if (!open) return null

  const disposableAssets = assetsList.filter((a) => a.status !== 'Disposed')
  const selectedAsset = disposableAssets.find((a) => a._id === form.assetId)
  const origCost = Number(selectedAsset?.purchaseCost || 0)
  const accumDep = Number(selectedAsset?.accumulatedDepreciation || 0)
  const bookValue = Math.max(0, origCost - accumDep)
  const proceeds = form.settlementMode === 'write_off' ? 0 : Number(form.disposalProceeds || 0)
  const gainOrLoss = Math.round((proceeds - bookValue) * 100) / 100

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setDocErr('')
    try {
      const parsed = await readFileAsBase64(file)
      setPendingDisposalDoc({ ...parsed, docType: 'disposal' })
    } catch (err) {
      setDocErr(err.message)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Dispose Fixed Asset</h3>
            <p className="text-xs text-slate-500">Derecognizes cost &amp; accumulated depreciation and posts Gain/Loss journal entry</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!confirmStep) {
              setConfirmStep(true)
              return
            }
            onSubmit(e)
          }}
          className="p-5 space-y-4"
        >
          {errMsg && <Alert type="error" message={errMsg} />}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Asset to Dispose *</label>
            <select
              value={form.assetId || ''}
              onChange={(e) => setForm((f) => ({ ...f, assetId: e.target.value }))}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="">Choose an Asset</option>
              {disposableAssets.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.assetCode} — {a.name} (Book Value: {formatINR(a.currentBookValue)})
                </option>
              ))}
            </select>
          </div>

          {selectedAsset && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
              <div>
                <p className="text-slate-500">Original Cost</p>
                <p className="font-bold text-slate-900">{formatINR(origCost)}</p>
              </div>
              <div>
                <p className="text-slate-500">Accumulated Dep.</p>
                <p className="font-bold text-amber-700">{formatINR(accumDep)}</p>
              </div>
              <div>
                <p className="text-slate-500">Current Book Value</p>
                <p className="font-bold text-navy-800">{formatINR(bookValue)}</p>
              </div>
              <div>
                <p className="text-slate-500">{gainOrLoss >= 0 ? 'Estimated Gain' : 'Estimated Loss'}</p>
                <p className={`font-bold ${gainOrLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {formatINR(Math.abs(gainOrLoss))}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Disposal Date *</label>
              <input
                type="date"
                value={form.disposalDate || ''}
                onChange={(e) => setForm((f) => ({ ...f, disposalDate: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Disposal Reason *</label>
              <select
                value={form.disposalReason || 'Sold'}
                onChange={(e) => setForm((f) => ({ ...f, disposalReason: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="Sold">Sold to Buyer</option>
                <option value="Scrapped / Obsolete">Scrapped / Obsolete</option>
                <option value="Damaged Beyond Repair">Damaged Beyond Repair</option>
                <option value="Trade-in / Upgrade">Trade-in / Upgrade</option>
                <option value="Write-off / Lost">Write-off / Lost</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Settlement Mode</label>
              <select
                value={form.settlementMode || 'bank'}
                onChange={(e) => setForm((f) => ({ ...f, settlementMode: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="bank">Bank Receipt (Updates Banking Balance)</option>
                <option value="cash">Cash Receipt</option>
                <option value="receivable">Buyer Receivable</option>
                <option value="write_off">Zero Proceeds (Write-Off / Scrap)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Disposal Proceeds (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={form.settlementMode === 'write_off'}
                value={form.settlementMode === 'write_off' ? '0' : form.disposalProceeds ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, disposalProceeds: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            {form.settlementMode === 'bank' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deposit Bank Account *</label>
                <select
                  value={form.bankAccount || ''}
                  onChange={(e) => setForm((f) => ({ ...f, bankAccount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Select Bank Account</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.bankName} — {b.accountName} ({formatINR(b.currentBalance)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Buyer Name</label>
              <input
                type="text"
                value={form.buyerName || ''}
                onChange={(e) => setForm((f) => ({ ...f, buyerName: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference / Invoice #</label>
              <input
                type="text"
                value={form.disposalReference || ''}
                onChange={(e) => setForm((f) => ({ ...f, disposalReference: e.target.value }))}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supporting Disposal Document (Optional)</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn-secondary text-xs py-1.5 px-3 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5" /> Attach Bill / Approval PDF
                  <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleFile} className="hidden" />
                </label>
                {pendingDisposalDoc && (
                  <span className="text-xs text-emerald-700 font-medium">{pendingDisposalDoc.originalName}</span>
                )}
              </div>
              {docErr && <p className="text-xs text-rose-600 mt-1">{docErr}</p>}
            </div>
          </div>

          {confirmStep && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Confirm Permanent Disposal:</strong> This will mark the asset as <strong>Disposed</strong>, stop future depreciation, and post balanced accounting journal entries ({gainOrLoss >= 0 ? 'Gain' : 'Loss'} of {formatINR(Math.abs(gainOrLoss))}). Click Confirm below to proceed.
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">Cancel</button>
            <button type="submit" disabled={saving || !form.assetId} className="btn-primary text-xs py-2 px-4">
              {saving ? 'Processing...' : confirmStep ? 'Confirm & Post Disposal' : 'Review & Dispose'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── 6. Category & Ledger Configuration Modal ─────────────────────────────────
export const CategoryConfigModal = ({ open, categories = [], accounts = [], onClose, onSaved }) => {
  const [form, setForm] = useState({
    code: '',
    name: '',
    defaultDepreciationMethod: 'SLM',
    defaultUsefulLifeYears: 5,
    defaultDepreciationRatePct: 15,
    defaultResidualPct: 5,
    isDepreciable: true,
    assetAccount: '',
    accumulatedDepAccount: '',
    depExpenseAccount: '',
    disposalGainLossAccount: '',
  })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  if (!open) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErr('')
    try {
      await fixedAssetService.createCategory(form)
      setForm({
        code: '',
        name: '',
        defaultDepreciationMethod: 'SLM',
        defaultUsefulLifeYears: 5,
        defaultDepreciationRatePct: 15,
        defaultResidualPct: 5,
        isDepreciable: true,
        assetAccount: '',
        accumulatedDepAccount: '',
        depExpenseAccount: '',
        disposalGainLossAccount: '',
      })
      await onSaved()
    } catch (error) {
      setErr(error?.response?.data?.message || 'Failed to save category.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Asset Categories &amp; Ledger Mapping</h3>
            <p className="text-xs text-slate-500">Configure asset classes, default SLM/WDV rules, and Chart of Accounts links</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {err && <Alert type="error" message={err} />}

          <form onSubmit={handleSubmit} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase">Add Custom Asset Category</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Code (e.g., SOLAR)"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="input-field py-1.5 text-xs uppercase"
              />
              <input
                type="text"
                placeholder="Category Name *"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="input-field py-1.5 text-xs sm:col-span-2"
              />
              <select
                value={form.defaultDepreciationMethod}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultDepreciationMethod: e.target.value, isDepreciable: e.target.value !== 'None' }))
                }
                className="input-field py-1.5 text-xs"
              >
                <option value="SLM">SLM</option>
                <option value="WDV">WDV</option>
                <option value="None">Non-Depreciable</option>
              </select>
              <input
                type="number"
                placeholder="Life (Yrs)"
                value={form.defaultUsefulLifeYears}
                onChange={(e) => setForm((f) => ({ ...f, defaultUsefulLifeYears: e.target.value }))}
                className="input-field py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="Rate (%)"
                value={form.defaultDepreciationRatePct}
                onChange={(e) => setForm((f) => ({ ...f, defaultDepreciationRatePct: e.target.value }))}
                className="input-field py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select value={form.assetAccount} onChange={(e) => setForm((f) => ({ ...f, assetAccount: e.target.value }))} className="input-field py-1.5 text-xs">
                <option value="">Default Fixed Asset Ledger</option>
                {accounts.filter((a) => a.accountType === 'Asset').map((a) => (
                  <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
                ))}
              </select>
              <select value={form.depExpenseAccount} onChange={(e) => setForm((f) => ({ ...f, depExpenseAccount: e.target.value }))} className="input-field py-1.5 text-xs">
                <option value="">Default Depreciation Expense Ledger</option>
                {accounts.filter((a) => a.accountType === 'Expense').map((a) => (
                  <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={saving} className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1">
                <Plus className="h-3.5 w-3.5" /> {saving ? 'Adding...' : 'Add Category'}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2.5">Code</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Life / Rate</th>
                  <th className="p-2.5">Asset Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c) => (
                  <tr key={c._id}>
                    <td className="p-2.5 font-mono font-semibold">{c.code}</td>
                    <td className="p-2.5 font-medium">{c.name}</td>
                    <td className="p-2.5">{c.defaultDepreciationMethod}</td>
                    <td className="p-2.5">{c.isDepreciable ? `${c.defaultUsefulLifeYears} yrs / ${c.defaultDepreciationRatePct}%` : 'Non-depreciable'}</td>
                    <td className="p-2.5 text-slate-600">{c.assetAccount ? `${c.assetAccount.code} ${c.assetAccount.name}` : 'Default (1500)'}</td>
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

// ── 7. Asset Reports Modal (Category, Department & Disposal CSV/Print) ───────
export const AssetReportsModal = ({ open, reports, onClose }) => {
  if (!open || !reports) return null

  const downloadCsv = () => {
    const rows = [
      ['Category', 'Assets', 'Disposed', 'Gross Cost', 'Accumulated Dep', 'Net Book Value', 'Posted Dep Total'],
      ...(reports.byCategory || []).map((c) => [
        c.categoryName,
        c.assetCount,
        c.disposedCount,
        c.grossCost,
        c.accumulatedDepreciation,
        c.netBookValue,
        c.postedDepreciationTotal,
      ]),
    ]
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'fixed-assets-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Fixed Assets Financial &amp; Allocation Reports</h3>
            <p className="text-xs text-slate-500">Category-wise valuation, Department allocation &amp; Depreciation summary</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={downloadCsv} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" onClick={() => window.print()} className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Category-Wise Asset &amp; Depreciation Summary</h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5">Category</th>
                    <th className="p-2.5 text-right">Total</th>
                    <th className="p-2.5 text-right">Disposed</th>
                    <th className="p-2.5 text-right">Gross Cost</th>
                    <th className="p-2.5 text-right">Accumulated Dep.</th>
                    <th className="p-2.5 text-right">Net Book Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reports.byCategory || []).map((c) => (
                    <tr key={c.categoryName}>
                      <td className="p-2.5 font-semibold">{c.categoryName}</td>
                      <td className="p-2.5 text-right">{c.assetCount}</td>
                      <td className="p-2.5 text-right">{c.disposedCount}</td>
                      <td className="p-2.5 text-right">{formatINR(c.grossCost)}</td>
                      <td className="p-2.5 text-right text-amber-700">{formatINR(c.accumulatedDepreciation)}</td>
                      <td className="p-2.5 text-right font-bold text-navy-800">{formatINR(c.netBookValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Department-Wise Active Asset Allocation</h4>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-2.5">Department</th>
                    <th className="p-2.5 text-right">Active Assets</th>
                    <th className="p-2.5 text-right">Gross Cost</th>
                    <th className="p-2.5 text-right">Net Book Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(reports.byDepartment || []).map((d) => (
                    <tr key={d.department}>
                      <td className="p-2.5 font-semibold">{d.department}</td>
                      <td className="p-2.5 text-right">{d.assetCount}</td>
                      <td className="p-2.5 text-right">{formatINR(d.grossCost)}</td>
                      <td className="p-2.5 text-right font-bold text-emerald-700">{formatINR(d.netBookValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
