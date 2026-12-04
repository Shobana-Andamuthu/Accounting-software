import React, { useState, useEffect } from 'react'
import { X, PackageCheck, Loader2 } from 'lucide-react'
import Alert from '../common/Alert'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const GrnReceiveModal = ({
  open,
  preselectedPo = null,
  openPos = [],
  onClose,
  onSubmit,
  saving = false,
  serverError = '',
  onClearServerError,
}) => {
  const [purchaseOrderId, setPurchaseOrderId] = useState('')
  const [grnDate, setGrnDate] = useState('')
  const [deliveryNoteNo, setDeliveryNoteNo] = useState('')
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [warehouseLocation, setWarehouseLocation] = useState('Main Warehouse')
  const [confirmImmediately, setConfirmImmediately] = useState(true)
  const [items, setItems] = useState([])
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const loadPoItems = (po) => {
    if (!po) {
      setItems([])
      return
    }
    const rows = (po.items || [])
      .map((it) => {
        const pending = Math.max(0, Number(it.quantity || 0) - Number(it.receivedQuantity || 0))
        return {
          poItemId: it._id,
          product: it.product?._id || it.product || undefined,
          name: it.name,
          sku: it.sku || '',
          hsnSac: it.hsnSac || '',
          unit: it.unit || 'pcs',
          orderedQuantity: it.quantity,
          previouslyReceivedQty: it.receivedQuantity || 0,
          pendingQty: pending,
          quantity: pending,
          rejectedQuantity: 0,
          rate: it.rate,
          discountPct: it.discountPct || 0,
          gstRate: it.gstRate || 0,
        }
      })
      .filter((r) => r.pendingQty > 0)
    setItems(rows)
  }

  useEffect(() => {
    if (open) {
      const targetPo = preselectedPo || openPos[0] || null
      setPurchaseOrderId(targetPo?._id || '')
      setGrnDate(new Date().toISOString().slice(0, 10))
      setDeliveryNoteNo('')
      setVehicleNumber('')
      setWarehouseLocation('Main Warehouse')
      setConfirmImmediately(true)
      setNotes('')
      setError('')
      loadPoItems(targetPo)
    }
  }, [open, preselectedPo, openPos])

  if (!open) return null

  const handlePoChange = (poId) => {
    setPurchaseOrderId(poId)
    const found = openPos.find((p) => p._id === poId)
    loadPoItems(found)
    setError('')
  }

  const updateRowQty = (idx, field, val) => {
    setItems((prev) => {
      const next = [...prev]
      next[idx] = { ...next[idx], [field]: val }
      return next
    })
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!purchaseOrderId) {
      setError('Select an approved/open Purchase Order.')
      return
    }
    const nonZero = items.filter((i) => Number(i.quantity) > 0)
    if (nonZero.length === 0) {
      setError('Enter a received quantity (> 0) for at least one pending item.')
      return
    }
    for (const it of nonZero) {
      if (Number(it.quantity) > Number(it.pendingQty)) {
        setError(`Quantity for ${it.name} exceeds pending PO qty (${it.pendingQty}).`)
        return
      }
    }
    setError('')
    onSubmit({
      purchaseOrder: purchaseOrderId,
      grnDate,
      deliveryNoteNo: deliveryNoteNo.trim(),
      vehicleNumber: vehicleNumber.trim(),
      warehouseLocation: warehouseLocation.trim() || 'Main Warehouse',
      confirmImmediately,
      items: nonZero.map((it) => ({
        poItemId: it.poItemId,
        product: it.product,
        name: it.name,
        quantity: Number(it.quantity),
        rejectedQuantity: Number(it.rejectedQuantity || 0),
        rate: Number(it.rate),
        discountPct: Number(it.discountPct),
        gstRate: Number(it.gstRate),
      })),
      notes: notes.trim(),
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-navy-800" />
              Goods Receipt Note (GRN)
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Verify partial or full received quantities against Purchase Order — confirming updates inventory stock automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {(serverError || error) && (
              <Alert
                type="error"
                message={serverError || error}
                onClose={() => {
                  setError('')
                  if (onClearServerError) onClearServerError()
                }}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="label text-xs sm:text-sm">Purchase Order *</label>
                <select
                  value={purchaseOrderId}
                  onChange={(e) => handlePoChange(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Select Approved / Open PO...</option>
                  {openPos.map((po) => (
                    <option key={po._id} value={po._id}>
                      {po.poNumber} — {po.supplierName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">GRN Date</label>
                <input
                  type="date"
                  value={grnDate}
                  onChange={(e) => setGrnDate(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Warehouse Location</label>
                <input
                  type="text"
                  value={warehouseLocation}
                  onChange={(e) => setWarehouseLocation(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Supplier Challan / DN #</label>
                <input
                  type="text"
                  value={deliveryNoteNo}
                  onChange={(e) => setDeliveryNoteNo(e.target.value)}
                  placeholder="DC-4421"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Vehicle / LR No</label>
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value)}
                  placeholder="TN-38-AB-1234"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Inspection remarks..."
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            </div>

            {/* Items Verification */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Verify Ordered vs Received Quantities
              </h4>
              {items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  Select an Approved, Sent, or Partially Received PO to inspect pending items.
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((it, idx) => (
                    <div
                      key={it.poItemId || idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs"
                    >
                      <div className="md:col-span-5 min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{it.name}</p>
                        <p className="text-slate-500">
                          Ordered: <strong>{it.orderedQuantity}</strong> · Received Prev:{' '}
                          <strong>{it.previouslyReceivedQty}</strong> · Pending:{' '}
                          <strong className="text-navy-900">{it.pendingQty} {it.unit}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 md:col-span-7 items-center">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Receive Now</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max={it.pendingQty}
                            value={it.quantity}
                            onChange={(e) => updateRowQty(idx, 'quantity', e.target.value)}
                            className="input-field py-1.5 px-2 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Rejected Qty</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.rejectedQuantity}
                            onChange={(e) => updateRowQty(idx, 'rejectedQuantity', e.target.value)}
                            className="input-field py-1.5 px-2 text-xs tabular-nums"
                          />
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">Est. Value</span>
                          <span className="font-bold text-navy-900 tabular-nums">
                            {formatINR(Number(it.quantity || 0) * Number(it.rate || 0))}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <input
                id="grn-confirm-now"
                type="checkbox"
                checked={confirmImmediately}
                onChange={(e) => setConfirmImmediately(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-500"
              />
              <label htmlFor="grn-confirm-now" className="text-xs sm:text-sm font-medium text-slate-700 cursor-pointer">
                Confirm GRN immediately & update Product Inventory Stock
              </label>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving || items.length === 0} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                </>
              ) : confirmImmediately ? (
                'Confirm GRN & Update Stock'
              ) : (
                'Save Draft GRN'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default GrnReceiveModal
