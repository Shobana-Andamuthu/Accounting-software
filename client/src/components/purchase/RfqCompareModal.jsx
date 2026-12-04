import React, { useState, useEffect } from 'react'
import { X, Plus, Trophy, ArrowRight, Star, Loader2 } from 'lucide-react'
import Alert from '../common/Alert'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const RfqCompareModal = ({
  open,
  rfq,
  suppliers = [],
  onClose,
  onAddQuote,
  onSelectWinner,
  onConvertToPo,
  busy = false,
  serverError = '',
  onClearServerError,
}) => {
  const [showAddForm, setShowAddForm] = useState(false)
  const [supplier, setSupplier] = useState('')
  const [quoteReference, setQuoteReference] = useState('')
  const [deliveryDays, setDeliveryDays] = useState(7)
  const [qualityRating, setQualityRating] = useState(4)
  const [paymentTerms, setPaymentTerms] = useState('Net 30 Days')
  const [isInterstate, setIsInterstate] = useState(false)
  const [items, setItems] = useState([])
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (open && rfq) {
      setShowAddForm((rfq.quotations || []).length === 0)
      setSupplier('')
      setQuoteReference('')
      setDeliveryDays(7)
      setQualityRating(4)
      setPaymentTerms('Net 30 Days')
      setIsInterstate(false)
      setItems(
        (rfq.items || []).map((it) => ({
          product: it.product?._id || it.product || undefined,
          name: it.name,
          sku: it.sku || '',
          hsnSac: it.hsnSac || '',
          unit: it.unit || 'pcs',
          quantity: it.quantity,
          rate: it.rate ?? 0,
          discountPct: it.discountPct ?? 0,
          gstRate: it.gstRate ?? 18,
        }))
      )
      setNotes('')
    }
  }, [open, rfq])

  if (!open || !rfq) return null

  const quotes = rfq.quotations || []
  const lowestPrice =
    quotes.length > 0 ? Math.min(...quotes.map((q) => Number(q.grandTotal || 0))) : null

  const updateRate = (idx, field, val) => {
    setItems((prev) => {
      const next = [...prev]
      next[idx] = { ...next[idx], [field]: val }
      return next
    })
  }

  const handleSaveQuote = async (e) => {
    e.preventDefault()
    if (!supplier) return
    await onAddQuote(rfq._id, {
      supplier,
      quoteReference,
      deliveryDays: Number(deliveryDays) || 0,
      qualityRating: Number(qualityRating) || 4,
      paymentTerms,
      isInterstate,
      items: items.map((i) => ({
        ...i,
        quantity: Number(i.quantity) || 1,
        rate: Number(i.rate) || 0,
        discountPct: Number(i.discountPct) || 0,
        gstRate: Number(i.gstRate) || 0,
      })),
      notes,
    })
    setShowAddForm(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              RFQ Quotes Comparison · {rfq.rfqNumber}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
              {rfq.title || 'Compare supplier pricing, delivery lead time & quality before issuing PO'}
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

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {serverError && (
            <Alert type="error" message={serverError} onClose={onClearServerError} />
          )}

          {/* Top Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              Recorded Supplier Quotations ({quotes.length})
            </span>
            {!rfq.convertedPoId && (
              <button
                type="button"
                onClick={() => setShowAddForm((p) => !p)}
                className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddForm ? 'Hide Quote Form' : 'Record Supplier Quote'}
              </button>
            )}
          </div>

          {/* Add / Update Supplier Quote Form */}
          {showAddForm && !rfq.convertedPoId && (
            <form
              onSubmit={handleSaveQuote}
              className="rounded-xl border border-navy-200 bg-navy-50/40 p-3.5 sm:p-4 space-y-3"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900">
                Enter Supplier Quotation Details
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="label text-xs">Supplier *</label>
                  <select
                    required
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="">Select Supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.supplierCode} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Vendor Quote Ref #</label>
                  <input
                    type="text"
                    value={quoteReference}
                    onChange={(e) => setQuoteReference(e.target.value)}
                    placeholder="QT-SUP-109"
                    className="input-field py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="label text-xs">Delivery Days & Quality (1-5)</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="0"
                      value={deliveryDays}
                      onChange={(e) => setDeliveryDays(e.target.value)}
                      placeholder="Days"
                      className="input-field py-1.5 text-xs"
                    />
                    <select
                      value={qualityRating}
                      onChange={(e) => setQualityRating(e.target.value)}
                      className="input-field py-1.5 text-xs"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>{r} ★</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="label text-xs">Payment Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="input-field py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="label text-xs">GST Mode</label>
                  <select
                    value={isInterstate ? 'interstate' : 'intrastate'}
                    onChange={(e) => setIsInterstate(e.target.value === 'interstate')}
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="intrastate">CGST + SGST</option>
                    <option value="interstate">IGST</option>
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Notes</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Freight / warranty notes"
                    className="input-field py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-white border border-slate-200 p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                  >
                    <div className="sm:col-span-5 font-medium text-slate-900">
                      {it.name}{' '}
                      <span className="text-slate-500">
                        ({it.quantity} {it.unit})
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:col-span-7">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Quoted Rate ₹</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={it.rate}
                          onChange={(e) => updateRate(idx, 'rate', e.target.value)}
                          className="input-field py-1 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Disc %</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={it.discountPct}
                          onChange={(e) => updateRate(idx, 'discountPct', e.target.value)}
                          className="input-field py-1 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">GST %</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={it.gstRate}
                          onChange={(e) => updateRate(idx, 'gstRate', e.target.value)}
                          className="input-field py-1 px-2 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !supplier}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save Supplier Quote'}
                </button>
              </div>
            </form>
          )}

          {/* Side-by-side Quote Comparison Cards / Table */}
          {quotes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs sm:text-sm text-slate-500">
              No supplier quotations recorded yet. Record 1 or more supplier quotes above to compare prices & delivery terms.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {quotes.map((q) => {
                const isBestPrice = lowestPrice !== null && Number(q.grandTotal) === lowestPrice
                return (
                  <div
                    key={q._id}
                    className={`rounded-xl border p-4 space-y-3 transition-all ${
                      q.isSelected
                        ? 'border-navy-800 bg-navy-50/40 ring-1 ring-navy-200'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{q.supplierName}</p>
                        <p className="text-xs text-slate-500">
                          Ref: {q.quoteReference || '—'} · {q.paymentTerms}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0">
                        {q.isSelected && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-navy-800 text-white">
                            Selected Winner
                          </span>
                        )}
                        {isBestPrice && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Lowest Price
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Quoted Total</span>
                        <span className="font-bold text-navy-900 tabular-nums">{formatINR(q.grandTotal)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Lead Time</span>
                        <span className="font-semibold text-slate-800">{q.deliveryDays} days</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Quality</span>
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-0.5">
                          {q.qualityRating} <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      {(q.items || []).map((it, idx) => (
                        <div key={idx} className="flex justify-between gap-2">
                          <span className="truncate">{it.name} × {it.quantity}</span>
                          <span className="font-medium tabular-nums flex-shrink-0">
                            {formatINR(it.rate)}/u → {formatINR(it.total)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {!rfq.convertedPoId && !q.isSelected && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSelectWinner(rfq._id, q._id)}
                        className="w-full btn-secondary py-1.5 px-3 text-xs inline-flex items-center justify-center gap-1.5"
                      >
                        <Trophy className="h-3.5 w-3.5 text-navy-800" />
                        Select as Best Supplier
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
          {!rfq.convertedPoId && rfq.selectedQuotationId && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onConvertToPo(rfq._id)}
              className="btn-primary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              Generate Purchase Order <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default RfqCompareModal
