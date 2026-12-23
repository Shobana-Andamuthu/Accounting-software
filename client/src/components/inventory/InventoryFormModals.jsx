import React from 'react'
import { X, Plus, Trash2, ArrowRight, PackageCheck } from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

/* ── 1. Direct Stock Entry Modal ─────────────────────────────────────────────── */
export const StockEntryModal = ({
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
  if (!open) return null
  const products = lookups.products || []
  const warehouses = lookups.warehouses || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">Record Stock Entry</h3>
            <p className="text-xs text-slate-500">Add inward or opening warehouse inventory stock</p>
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
                <label className="label text-xs sm:text-sm">Product (Masters) *</label>
                <select
                  value={form.product || ''}
                  onChange={(e) => {
                    const prod = products.find((p) => p._id === e.target.value)
                    setForm((prev) => ({
                      ...prev,
                      product: e.target.value,
                      unitCost: prod?.purchasePrice ?? prev.unitCost,
                      minStockLevel: prod?.reorderLevel ?? prev.minStockLevel,
                    }))
                  }}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.product ? 'input-error' : ''}`}
                >
                  <option value="">Select Product...</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.sku} — {p.name} (Cur: {p.currentStock} {p.unit})
                    </option>
                  ))}
                </select>
                {errors.product && <p className="error-text text-xs">{errors.product}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Warehouse *</label>
                <select
                  value={form.warehouse || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, warehouse: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.warehouse ? 'input-error' : ''}`}
                >
                  <option value="">Select Warehouse...</option>
                  {warehouses.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                {errors.warehouse && <p className="error-text text-xs">{errors.warehouse}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Entry Type</label>
                <select
                  value={form.movementType || 'inward'}
                  onChange={(e) => setForm((prev) => ({ ...prev, movementType: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="inward">Direct Stock Inward</option>
                  <option value="opening_stock">Opening Stock Entry</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Quantity *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.quantity || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
                  placeholder="0.00"
                  className={`input-field py-2 text-xs sm:text-sm tabular-nums ${errors.quantity ? 'input-error' : ''}`}
                />
                {errors.quantity && <p className="error-text text-xs">{errors.quantity}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Unit Cost (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.unitCost ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, unitCost: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Bin / Rack Location</label>
                <input
                  type="text"
                  value={form.binLocation || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, binLocation: e.target.value }))}
                  placeholder="e.g., Aisle A · Rack 3"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Min Alert Level</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.minStockLevel ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, minStockLevel: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Max Stock Level</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={form.maxStockLevel ?? ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, maxStockLevel: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Notes</label>
              <textarea
                rows={2}
                value={form.notes || ''}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Opening batch notes or inward challan details..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Saving...</> : 'Record Stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 2. Warehouse Form Modal ─────────────────────────────────────────────────── */
export const WarehouseModal = ({
  open,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  companies,
  onSubmit,
  onClose,
}) => {
  if (!open) return null
  const updateAddr = (k, v) =>
    setForm((prev) => ({ ...prev, address: { ...(prev.address || {}), [k]: v } }))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Warehouse' : 'New Warehouse / Storage Facility'}
            </h3>
            <p className="text-xs text-slate-500">Manage multi-location storage sites and contacts</p>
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
                <label className="label text-xs sm:text-sm">Warehouse Code *</label>
                <input
                  type="text"
                  value={form.code || ''}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                  placeholder="WH-NORTH"
                  className={`input-field py-2 text-xs sm:text-sm uppercase ${errors.code ? 'input-error' : ''}`}
                />
                {errors.code && <p className="error-text text-xs">{errors.code}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Warehouse Name *</label>
                <input
                  type="text"
                  value={form.name || ''}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="North Distribution Hub"
                  className={`input-field py-2 text-xs sm:text-sm ${errors.name ? 'input-error' : ''}`}
                />
                {errors.name && <p className="error-text text-xs">{errors.name}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Facility Type</label>
                <select
                  value={form.type || 'branch'}
                  onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="main">Main Warehouse</option>
                  <option value="branch">Branch / Hub</option>
                  <option value="transit">Transit Store</option>
                  <option value="cold_storage">Cold Storage</option>
                  <option value="bonded">Bonded Facility</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Contact Manager</label>
                <input
                  type="text"
                  value={form.contactPerson || ''}
                  onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))}
                  placeholder="Warehouse Manager"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Phone</label>
                <input
                  type="text"
                  value={form.phone || ''}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Email</label>
                <input
                  type="email"
                  value={form.email || ''}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="warehouse@company.com"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Street Address</label>
                <input
                  type="text"
                  value={form.address?.street || ''}
                  onChange={(e) => updateAddr('street', e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">City & State</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={form.address?.city || ''}
                    onChange={(e) => updateAddr('city', e.target.value)}
                    placeholder="City"
                    className="input-field py-2 px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={form.address?.state || ''}
                    onChange={(e) => updateAddr('state', e.target.value)}
                    placeholder="State"
                    className="input-field py-2 px-2.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Company Entity</label>
                <select
                  value={form.company || ''}
                  onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">All / Shared</option>
                  {(companies || []).map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.companyCode} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isDefault)}
                  onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  className="rounded border-slate-300 text-navy-800"
                />
                Set as Default Fulfillment Warehouse
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive !== false}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-slate-300 text-navy-800"
                />
                Active Facility
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Saving...</> : isEditing ? 'Update Warehouse' : 'Create Warehouse'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 3. Stock Transfer Form Modal ────────────────────────────────────────────── */
export const TransferModal = ({
  open,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  canApprove,
  onSubmit,
  onClose,
}) => {
  if (!open) return null
  const warehouses = lookups.warehouses || []
  const products = lookups.products || []
  const wsList = lookups.warehouseStocks || []

  const getAvailable = (whId, prodId) => {
    if (!whId || !prodId) return null
    const row = wsList.find(
      (r) => String(r.warehouse?._id || r.warehouse) === String(whId) && String(r.product?._id || r.product) === String(prodId)
    )
    return row ? Math.max(0, Number(row.availableQty || 0) - Number(row.reservedQty || 0)) : 0
  }

  const updateItem = (idx, k, v) =>
    setForm((prev) => {
      const next = [...(prev.items || [])]
      next[idx] = { ...next[idx], [k]: v }
      return { ...prev, items: next }
    })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Stock Transfer' : 'New Inter-Warehouse Stock Transfer'}
            </h3>
            <p className="text-xs text-slate-500">Transfer goods between warehouses without duplicating company stock</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Source Warehouse *</label>
                <select
                  value={form.fromWarehouse || ''}
                  onChange={(e) => setForm((p) => ({ ...p, fromWarehouse: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.fromWarehouse ? 'input-error' : ''}`}
                >
                  <option value="">Select Source...</option>
                  {warehouses.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                {errors.fromWarehouse && <p className="error-text text-xs">{errors.fromWarehouse}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Destination Warehouse *</label>
                <select
                  value={form.toWarehouse || ''}
                  onChange={(e) => setForm((p) => ({ ...p, toWarehouse: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.toWarehouse ? 'input-error' : ''}`}
                >
                  <option value="">Select Destination...</option>
                  {warehouses.map((w) => (
                    <option key={w._id} value={w._id} disabled={String(w._id) === String(form.fromWarehouse)}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                {errors.toWarehouse && <p className="error-text text-xs">{errors.toWarehouse}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Transfer Date</label>
                <input
                  type="date"
                  value={form.transferDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, transferDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Initial Status</label>
                <select
                  value={form.status || 'Pending'}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="Draft">Draft</option>
                  <option value="Pending">Pending Approval</option>
                  {canApprove && !isEditing && <option value="Approved">Approved (Reserve Stock)</option>}
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-800">
                    Transfer Items *
                  </h4>
                  {errors.items && <p className="error-text text-xs">{errors.items}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, items: [...(p.items || []), { product: '', quantity: 1 }] }))}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Product
                </button>
              </div>

              {(form.items || []).map((it, idx) => {
                const avail = getAvailable(form.fromWarehouse, it.product)
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6 min-w-0">
                      <label className="text-[11px] font-medium text-slate-500 block mb-1">
                        Product {avail !== null ? `(Source Free: ${avail})` : ''}
                      </label>
                      <select
                        value={it.product || ''}
                        onChange={(e) => updateItem(idx, 'product', e.target.value)}
                        className="input-field py-1.5 px-2.5 text-xs"
                      >
                        <option value="">Select Product...</option>
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.sku} — {p.name} ({p.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="text-[11px] font-medium text-slate-500 block mb-1">Transfer Qty *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={it.quantity || ''}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                        className="input-field py-1.5 px-2 text-xs tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-3 flex items-end gap-2">
                      <input
                        type="text"
                        value={it.notes || ''}
                        onChange={(e) => updateItem(idx, 'notes', e.target.value)}
                        placeholder="Line note"
                        className="input-field py-1.5 px-2 text-xs flex-1 min-w-0"
                      />
                      {(form.items || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))}
                          className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Vehicle / Courier #</label>
                <input
                  type="text"
                  value={form.vehicleNumber || ''}
                  onChange={(e) => setForm((p) => ({ ...p, vehicleNumber: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label text-xs sm:text-sm">Notes</label>
                <input
                  type="text"
                  value={form.notes || ''}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Saving...</> : isEditing ? 'Update Transfer' : 'Create Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 4. Receive Stock Transfer Modal (Partial / Complete) ────────────────────── */
export const TransferReceiveModal = ({
  open,
  transfer,
  items,
  setItems,
  saving,
  error,
  onClearError,
  onSubmit,
  onClose,
}) => {
  if (!open || !transfer) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-navy-800 shrink-0" />
              Receive Transfer {transfer.transferNumber}
            </h3>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <span>{transfer.fromWarehouseName}</span>
              <ArrowRight className="h-3 w-3" />
              <strong>{transfer.toWarehouseName}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
            {error && <Alert type="error" message={error} onClose={onClearError} />}

            {items.map((it, idx) => (
              <div key={it.itemId || idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{it.productName}</p>
                  <p className="text-[11px] text-slate-500">
                    Ordered: {it.orderedQty} · Previously Received: {it.receivedQty} · Pending: <strong>{it.pendingQty}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-[11px] font-medium text-slate-600">Receive Now:</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={it.pendingQty}
                    value={it.quantity}
                    onChange={(e) => {
                      const val = e.target.value
                      setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, quantity: val } : row)))
                    }}
                    className="input-field py-1.5 px-2.5 text-xs w-28 tabular-nums"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Confirming...</> : 'Confirm Transfer Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 5. Stock Adjustment Form Modal ──────────────────────────────────────────── */
const ADJUSTMENT_REASONS = [
  'Stock Correction',
  'Damaged',
  'Lost / Theft',
  'Expired',
  'Opening Stock',
  'Found / Surplus',
  'Quality Rejection',
  'Other',
]

export const AdjustmentModal = ({
  open,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  canApprove,
  onSubmit,
  onClose,
}) => {
  if (!open) return null
  const warehouses = lookups.warehouses || []
  const products = lookups.products || []

  const updateItem = (idx, k, v) =>
    setForm((prev) => {
      const next = [...(prev.items || [])]
      next[idx] = { ...next[idx], [k]: v }
      return { ...prev, items: next }
    })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Stock Adjustment' : 'New Stock Adjustment'}
            </h3>
            <p className="text-xs text-slate-500">Adjust damaged, expired, lost, or corrected inventory counts</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Warehouse *</label>
                <select
                  value={form.warehouse || ''}
                  onChange={(e) => setForm((p) => ({ ...p, warehouse: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.warehouse ? 'input-error' : ''}`}
                >
                  <option value="">Select Warehouse...</option>
                  {warehouses.map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                {errors.warehouse && <p className="error-text text-xs">{errors.warehouse}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Adjustment Type *</label>
                <select
                  value={form.adjustmentType || 'increase'}
                  onChange={(e) => setForm((p) => ({ ...p, adjustmentType: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="increase">Increase (+ Add Stock)</option>
                  <option value="decrease">Decrease (- Deduct Stock)</option>
                  <option value="damage_writeoff">Damage Write-off (Move to Damaged)</option>
                  <option value="opening_entry">Opening Stock Entry</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Reason *</label>
                <select
                  value={form.reason || 'Stock Correction'}
                  onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  {ADJUSTMENT_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Date</label>
                <input
                  type="date"
                  value={form.adjustmentDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, adjustmentDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-800">
                    Products to Adjust *
                  </h4>
                  {errors.items && <p className="error-text text-xs">{errors.items}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, items: [...(p.items || []), { product: '', quantity: 1, markDamaged: false }] }))}
                  className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Line
                </button>
              </div>

              {(form.items || []).map((it, idx) => {
                const prod = products.find((p) => p._id === it.product)
                return (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-5 min-w-0">
                      <label className="text-[11px] font-medium text-slate-500 block mb-1">
                        Product {prod ? `(Cur: ${prod.currentStock} ${prod.unit} · ${formatINR(prod.purchasePrice)})` : ''}
                      </label>
                      <select
                        value={it.product || ''}
                        onChange={(e) => updateItem(idx, 'product', e.target.value)}
                        className="input-field py-1.5 px-2.5 text-xs"
                      >
                        <option value="">Select Product...</option>
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="text-[11px] font-medium text-slate-500 block mb-1">Adj. Quantity *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={it.quantity || ''}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                        className="input-field py-1.5 px-2 text-xs tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-4 flex items-center justify-between gap-2">
                      {['decrease', 'damage_writeoff'].includes(form.adjustmentType) ? (
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(it.markDamaged || form.adjustmentType === 'damage_writeoff')}
                            onChange={(e) => updateItem(idx, 'markDamaged', e.target.checked)}
                            className="rounded border-slate-300 text-navy-800"
                          />
                          Record Damaged
                        </label>
                      ) : (
                        <input
                          type="text"
                          value={it.lineNotes || ''}
                          onChange={(e) => updateItem(idx, 'lineNotes', e.target.value)}
                          placeholder="Line note"
                          className="input-field py-1.5 px-2 text-xs flex-1 min-w-0"
                        />
                      )}
                      {(form.items || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))}
                          className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {['decrease', 'damage_writeoff'].includes(form.adjustmentType) && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.allowNegative)}
                    onChange={(e) => setForm((p) => ({ ...p, allowNegative: e.target.checked }))}
                    className="rounded border-slate-300 text-navy-800"
                  />
                  Allow Negative Stock (override insufficient stock block)
                </label>
              )}
              {canApprove && !isEditing && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-navy-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.postImmediately)}
                    onChange={(e) => setForm((p) => ({ ...p, postImmediately: e.target.checked }))}
                    className="rounded border-slate-300 text-navy-800"
                  />
                  Approve & Post Stock Update Immediately
                </label>
              )}
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Adjustment Notes</label>
              <textarea
                rows={2}
                value={form.notes || ''}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Physical stock count remarks..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? (
                <><LoadingSpinner size="sm" /> Saving...</>
              ) : form.postImmediately ? (
                'Approve & Post Adjustment'
              ) : (
                'Submit Adjustment'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

