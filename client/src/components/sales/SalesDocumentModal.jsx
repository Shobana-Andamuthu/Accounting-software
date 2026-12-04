import React, { useMemo } from 'react'
import { X, Plus, Trash2, Loader2 } from 'lucide-react'
import Alert from '../common/Alert'

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100
const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

export const createEmptyLineItem = () => ({
  product: '',
  name: '',
  sku: '',
  hsnSac: '',
  quantity: 1,
  unit: 'pcs',
  rate: 0,
  discountPct: 0,
  gstRate: 18,
})

const SalesDocumentModal = ({
  open,
  onClose,
  onSubmit,
  stage, // 'enquiries' | 'quotations' | 'orders' | 'invoices' | 'returns'
  isEditing = false,
  form,
  setForm,
  lookups = {},
  errors = {},
  serverError = '',
  onClearServerError,
  saving = false,
}) => {
  const customers = lookups.customers || []
  const products = lookups.products || []
  const companies = lookups.companies || []
  const banks = lookups.banks || []
  const invoices = lookups.invoices || []

  const totals = useMemo(() => {
    const items = form.items || []
    let subtotal = 0
    let totalDiscount = 0
    let cgstTotal = 0
    let sgstTotal = 0
    let igstTotal = 0
    let totalTax = 0

    const enriched = items.map((item) => {
      const qty = Math.max(0, Number(item.quantity || 0))
      const rate = Math.max(0, Number(item.rate || 0))
      const discPct = Math.min(100, Math.max(0, Number(item.discountPct || 0)))
      const gst = Math.min(100, Math.max(0, Number(item.gstRate || 0)))

      const gross = round2(qty * rate)
      const discAmt = round2(gross * (discPct / 100))
      const taxable = round2(gross - discAmt)
      const taxAmt = round2(taxable * (gst / 100))
      const cgst = form.isInterstate ? 0 : round2(taxAmt / 2)
      const sgst = form.isInterstate ? 0 : round2(taxAmt - cgst)
      const igst = form.isInterstate ? taxAmt : 0
      const lineTotal = round2(taxable + taxAmt)

      subtotal = round2(subtotal + taxable)
      totalDiscount = round2(totalDiscount + discAmt)
      cgstTotal = round2(cgstTotal + cgst)
      sgstTotal = round2(sgstTotal + sgst)
      igstTotal = round2(igstTotal + igst)
      totalTax = round2(totalTax + taxAmt)

      return { ...item, taxable, taxAmt, lineTotal }
    })

    const exact = round2(subtotal + totalTax)
    const grandTotal = Math.round(exact)
    const roundOff = round2(grandTotal - exact)

    return {
      enriched,
      subtotal,
      totalDiscount,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax,
      roundOff,
      grandTotal,
    }
  }, [form.items, form.isInterstate])

  if (!open) return null

  const titleMap = {
    enquiries: isEditing ? 'Edit Sales Enquiry' : 'New Sales Enquiry',
    quotations: isEditing ? 'Edit Quotation' : 'New Quotation',
    orders: isEditing ? 'Edit Sales Order' : 'New Sales Order',
    invoices: isEditing ? 'Edit Sales Invoice' : 'New Sales Invoice',
    returns: 'New Sales Return / Credit Note',
  }

  const updateField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSelectOriginalInvoice = (invoiceId) => {
    const inv = invoices.find((i) => i._id === invoiceId)
    if (!inv) {
      setForm((prev) => ({ ...prev, originalInvoice: '', customer: '', items: [] }))
      return
    }
    setForm((prev) => ({
      ...prev,
      originalInvoice: inv._id,
      customer: inv.customer?._id || inv.customer || '',
      isInterstate: Boolean(inv.isInterstate),
      items: (inv.items || []).map((it) => ({
        product: it.product?._id || it.product || '',
        name: it.name,
        sku: it.sku || '',
        hsnSac: it.hsnSac || '',
        quantity: it.quantity,
        maxQuantity: it.quantity,
        unit: it.unit || 'pcs',
        rate: it.rate,
        discountPct: it.discountPct || 0,
        gstRate: it.gstRate || 0,
      })),
    }))
  }

  const handleProductPick = (idx, prodId) => {
    const prod = products.find((p) => p._id === prodId)
    setForm((prev) => {
      const next = [...(prev.items || [])]
      if (!prod) {
        next[idx] = { ...next[idx], product: '' }
      } else {
        next[idx] = {
          ...next[idx],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.sellingPrice ?? 0,
          gstRate: prod.gstRate ?? 18,
        }
      }
      return { ...prev, items: next }
    })
  }

  const updateItemField = (idx, field, val) => {
    setForm((prev) => {
      const next = [...(prev.items || [])]
      next[idx] = { ...next[idx], [field]: val }
      return { ...prev, items: next }
    })
  }

  const addLineItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [...(prev.items || []), createEmptyLineItem()],
    }))
  }

  const removeLineItem = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: (prev.items || []).filter((_, i) => i !== idx),
    }))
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
              {titleMap[stage] || 'Sales Document'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Select customer & products from Masters — totals, discounts, and GST recalculate automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 flex-shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {serverError && (
              <Alert type="error" message={serverError} onClose={onClearServerError} />
            )}

            {/* Header Inputs */}
            {stage === 'returns' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="label text-xs sm:text-sm">Original Sales Invoice *</label>
                  <select
                    value={form.originalInvoice || ''}
                    onChange={(e) => handleSelectOriginalInvoice(e.target.value)}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.originalInvoice ? 'input-error' : ''}`}
                  >
                    <option value="">Select Issued Invoice...</option>
                    {invoices.map((inv) => (
                      <option key={inv._id} value={inv._id}>
                        {inv.invoiceNumber} — {inv.customerName} ({formatINR(inv.grandTotal)})
                      </option>
                    ))}
                  </select>
                  {errors.originalInvoice && <p className="error-text text-xs">{errors.originalInvoice}</p>}
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Return Reason *</label>
                  <select
                    value={form.returnReason || ''}
                    onChange={(e) => updateField('returnReason', e.target.value)}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.returnReason ? 'input-error' : ''}`}
                  >
                    <option value="">Select Reason...</option>
                    <option value="Damaged Goods">Damaged Goods</option>
                    <option value="Quality Mismatch">Quality Mismatch</option>
                    <option value="Wrong Item Shipped">Wrong Item Shipped</option>
                    <option value="Excess Quantity">Excess Quantity</option>
                    <option value="Customer Cancellation">Customer Cancellation</option>
                    <option value="Other">Other</option>
                  </select>
                  {errors.returnReason && <p className="error-text text-xs">{errors.returnReason}</p>}
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Settlement Mode</label>
                  <select
                    value={form.refundStatus || 'Credited'}
                    onChange={(e) => updateField('refundStatus', e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="Credited">Credit Note (Adjust Receivable)</option>
                    <option value="Refunded">Cash / Bank Refund</option>
                    <option value="Pending">Pending Review</option>
                  </select>
                </div>

                {form.refundStatus === 'Refunded' && (
                  <div className="sm:col-span-2 lg:col-span-1">
                    <label className="label text-xs sm:text-sm">Refund Bank / Cash Account</label>
                    <select
                      value={form.bankAccount || ''}
                      onChange={(e) => updateField('bankAccount', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      <option value="">Select Account...</option>
                      {banks.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.accountName} ({formatINR(b.currentBalance)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="label text-xs sm:text-sm">Return Date</label>
                  <input
                    type="date"
                    value={form.returnDate || ''}
                    onChange={(e) => updateField('returnDate', e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="label text-xs sm:text-sm">Customer (Masters) *</label>
                  <select
                    value={form.customer || ''}
                    onChange={(e) => updateField('customer', e.target.value)}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.customer ? 'input-error' : ''}`}
                  >
                    <option value="">Select Customer...</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} {c.gstin ? `(${c.gstin})` : ''}
                      </option>
                    ))}
                  </select>
                  {errors.customer && <p className="error-text text-xs">{errors.customer}</p>}
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Company</label>
                  <select
                    value={form.company || ''}
                    onChange={(e) => updateField('company', e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Default Company</option>
                    {companies.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.companyCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Tax Place of Supply</label>
                  <select
                    value={form.isInterstate ? 'interstate' : 'intrastate'}
                    onChange={(e) => updateField('isInterstate', e.target.value === 'interstate')}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="intrastate">Intra-State (CGST + SGST)</option>
                    <option value="interstate">Inter-State (IGST)</option>
                  </select>
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Document Date</label>
                  <input
                    type="date"
                    value={form.docDate || ''}
                    onChange={(e) => updateField('docDate', e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>

                {stage === 'enquiries' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Lead Source</label>
                      <select
                        value={form.source || 'Phone'}
                        onChange={(e) => updateField('source', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        {['Phone', 'Email', 'Website', 'Walk-in', 'Referral', 'Other'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Priority & Status</label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={form.priority || 'Medium'}
                          onChange={(e) => updateField('priority', e.target.value)}
                          className="input-field py-2 text-xs"
                        >
                          {['Low', 'Medium', 'High'].map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                        <select
                          value={form.status || 'New'}
                          onChange={(e) => updateField('status', e.target.value)}
                          className="input-field py-2 text-xs"
                        >
                          {['New', 'In Progress', 'Quoted', 'Won', 'Lost'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {stage === 'quotations' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Valid Until</label>
                      <input
                        type="date"
                        value={form.secondaryDate || ''}
                        onChange={(e) => updateField('secondaryDate', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Quotation Status</label>
                      <select
                        value={form.quotationStatus || 'Draft'}
                        onChange={(e) => updateField('quotationStatus', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        {['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {stage === 'orders' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Expected Delivery</label>
                      <input
                        type="date"
                        value={form.secondaryDate || ''}
                        onChange={(e) => updateField('secondaryDate', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Order Status</label>
                      <select
                        value={form.status || 'Confirmed'}
                        onChange={(e) => updateField('status', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        {['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Cancelled'].map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {stage === 'invoices' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Due Date</label>
                      <input
                        type="date"
                        value={form.secondaryDate || ''}
                        onChange={(e) => updateField('secondaryDate', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Invoice Stage</label>
                      <select
                        value={form.status || 'issued'}
                        onChange={(e) => updateField('status', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        <option value="issued">Issued (Unpaid / Active Receivable)</option>
                        <option value="draft">Draft</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {stage === 'enquiries' && (
              <div>
                <label className="label text-xs sm:text-sm">Customer Requirements Summary</label>
                <textarea
                  rows={2}
                  value={form.requirementsSummary || ''}
                  onChange={(e) => updateField('requirementsSummary', e.target.value)}
                  placeholder="Describe requested items, specifications, delivery timeline..."
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
            )}

            {/* Line Items Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-800">
                    Products & Pricing {stage !== 'enquiries' && '*'}
                  </h4>
                  {errors.items && <p className="error-text text-xs">{errors.items}</p>}
                </div>
                {stage !== 'returns' && (
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </button>
                )}
              </div>

              {(form.items || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  {stage === 'returns'
                    ? 'Select an Original Sales Invoice above to load returnable items.'
                    : 'No items added yet. Click "Add Line Item" to select products.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {totals.enriched.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                        {/* Product Select / Name */}
                        <div className="md:col-span-4 min-w-0">
                          <label className="text-[11px] font-medium text-slate-500 block mb-1">
                            Product / Service
                          </label>
                          {stage === 'returns' ? (
                            <input
                              type="text"
                              readOnly
                              value={item.name}
                              className="input-field py-1.5 px-2.5 text-xs bg-slate-100"
                            />
                          ) : (
                            <select
                              value={item.product || ''}
                              onChange={(e) => handleProductPick(idx, e.target.value)}
                              className="input-field py-1.5 px-2.5 text-xs"
                            >
                              <option value="">Custom Item / Select Product...</option>
                              {products.map((p) => (
                                <option key={p._id} value={p._id}>
                                  {p.sku} — {p.name} ({formatINR(p.sellingPrice)})
                                </option>
                              ))}
                            </select>
                          )}
                          {stage !== 'returns' && !item.product && (
                            <input
                              type="text"
                              value={item.name || ''}
                              onChange={(e) => updateItemField(idx, 'name', e.target.value)}
                              placeholder="Custom item name..."
                              className="input-field py-1.5 px-2.5 text-xs mt-1.5"
                            />
                          )}
                        </div>

                        {/* Qty */}
                        <div className="grid grid-cols-2 gap-2 md:col-span-3 md:grid-cols-2">
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Qty {item.maxQuantity ? `(Max ${item.maxQuantity})` : ''}
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              max={item.maxQuantity || undefined}
                              value={item.quantity}
                              onChange={(e) => updateItemField(idx, 'quantity', e.target.value)}
                              className="input-field py-1.5 px-2 text-xs tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Rate (₹)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              readOnly={stage === 'returns'}
                              value={item.rate}
                              onChange={(e) => updateItemField(idx, 'rate', e.target.value)}
                              className={`input-field py-1.5 px-2 text-xs tabular-nums ${stage === 'returns' ? 'bg-slate-100' : ''}`}
                            />
                          </div>
                        </div>

                        {/* Discount & GST */}
                        <div className="grid grid-cols-2 gap-2 md:col-span-2 md:grid-cols-2">
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Disc %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              readOnly={stage === 'returns'}
                              value={item.discountPct}
                              onChange={(e) => updateItemField(idx, 'discountPct', e.target.value)}
                              className={`input-field py-1.5 px-2 text-xs tabular-nums ${stage === 'returns' ? 'bg-slate-100' : ''}`}
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              GST %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="100"
                              readOnly={stage === 'returns'}
                              value={item.gstRate}
                              onChange={(e) => updateItemField(idx, 'gstRate', e.target.value)}
                              className={`input-field py-1.5 px-2 text-xs tabular-nums ${stage === 'returns' ? 'bg-slate-100' : ''}`}
                            />
                          </div>
                        </div>

                        {/* Line Total + Remove */}
                        <div className="flex items-center justify-between md:col-span-3 md:justify-end gap-2 pt-1 md:pt-0">
                          <div className="text-left md:text-right min-w-0">
                            <span className="text-[10px] text-slate-400 block">Line Total</span>
                            <span className="text-xs sm:text-sm font-bold text-navy-900 tabular-nums">
                              {formatINR(item.lineTotal)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            title="Remove item"
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex-shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Notes & Financial Summary Box */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div className="space-y-2.5">
                <div>
                  <label className="label text-xs sm:text-sm">Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes || ''}
                    onChange={(e) => updateField('notes', e.target.value)}
                    placeholder="Dispatch remarks, PO reference..."
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>
                {['quotations', 'orders', 'invoices'].includes(stage) && (
                  <div>
                    <label className="label text-xs sm:text-sm">Terms & Conditions</label>
                    <textarea
                      rows={2}
                      value={form.termsConditions || ''}
                      onChange={(e) => updateField('termsConditions', e.target.value)}
                      placeholder="Payment & warranty terms..."
                      className="input-field py-2 text-xs sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-2 text-xs sm:text-sm h-fit">
                <div className="flex justify-between text-slate-600">
                  <span>Taxable Subtotal</span>
                  <span className="font-semibold tabular-nums">{formatINR(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total Discount</span>
                  <span className="font-semibold tabular-nums">- {formatINR(totals.totalDiscount)}</span>
                </div>
                {form.isInterstate ? (
                  <div className="flex justify-between text-slate-600">
                    <span>IGST</span>
                    <span className="font-semibold tabular-nums">{formatINR(totals.igstTotal)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>CGST</span>
                      <span className="font-semibold tabular-nums">{formatINR(totals.cgstTotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>SGST</span>
                      <span className="font-semibold tabular-nums">{formatINR(totals.sgstTotal)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-slate-500 text-xs">
                  <span>Round Off</span>
                  <span className="tabular-nums">{totals.roundOff >= 0 ? `+${totals.roundOff}` : totals.roundOff}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-300 text-sm sm:text-base font-bold text-navy-900">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary py-2 px-4 text-xs sm:text-sm w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2 px-5 text-xs sm:text-sm w-full sm:w-auto"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                'Update Document'
              ) : (
                'Save Document'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default SalesDocumentModal
