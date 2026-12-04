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

export const createEmptyPurchaseItem = () => ({
  product: '',
  name: '',
  sku: '',
  hsnSac: '',
  quantity: 1,
  unit: 'pcs',
  rate: 0,
  discountPct: 0,
  gstRate: 18,
  specifications: '',
})

const PurchaseDocumentModal = ({
  open,
  onClose,
  onSubmit,
  stage, // 'requisitions' | 'rfqs' | 'orders' | 'bills' | 'returns'
  isEditing = false,
  form,
  setForm,
  lookups = {},
  errors = {},
  serverError = '',
  onClearServerError,
  saving = false,
}) => {
  const suppliers = lookups.suppliers || []
  const products = lookups.products || []
  const companies = lookups.companies || []
  const banks = lookups.banks || []
  const openPos = lookups.openPos || []
  const confirmedGrns = lookups.confirmedGrns || []
  const bills = lookups.bills || []
  const returnableBills = bills.filter((b) => Number(b.remainingReturnableQty ?? 1) > 0)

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

      return { ...item, lineTotal }
    })

    const exact = round2(subtotal + totalTax)
    const grandTotal = Math.round(exact)
    const roundOff = round2(grandTotal - exact)

    return { enriched, subtotal, totalDiscount, cgstTotal, sgstTotal, igstTotal, totalTax, roundOff, grandTotal }
  }, [form.items, form.isInterstate])

  if (!open) return null

  const titleMap = {
    requisitions: isEditing ? 'Edit Purchase Requisition' : 'New Purchase Requisition',
    rfqs: isEditing ? 'Edit RFQ' : 'New Request for Quotation (RFQ)',
    orders: isEditing ? 'Edit Purchase Order' : 'New Purchase Order',
    bills: isEditing ? 'Edit Purchase Bill' : 'Record Purchase Bill',
    returns: 'New Purchase Return / Debit Note',
  }

  const updateField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }))

  const toggleInvitedSupplier = (supId) => {
    setForm((prev) => {
      const curr = prev.invitedSuppliers || []
      const exists = curr.includes(supId)
      return {
        ...prev,
        invitedSuppliers: exists ? curr.filter((x) => x !== supId) : [...curr, supId],
      }
    })
  }

  const handleSelectOriginalBill = (billId) => {
    const bill = returnableBills.find((b) => b._id === billId) || bills.find((b) => b._id === billId)
    if (!bill) {
      setForm((prev) => ({ ...prev, originalPurchase: '', supplier: '', items: [] }))
      return
    }
    const returnableItems = (bill.items || [])
      .map((it) => {
        const remaining =
          it.remainingQuantity !== undefined ? Number(it.remainingQuantity) : Number(it.quantity || 0)
        return { it, remaining }
      })
      .filter(({ remaining }) => remaining > 0)

    setForm((prev) => ({
      ...prev,
      originalPurchase: bill._id,
      supplier: bill.supplier?._id || bill.supplier || '',
      isInterstate: Boolean(bill.isInterstate),
      items: returnableItems.map(({ it, remaining }) => ({
        product: it.product?._id || it.product || '',
        name: it.name,
        sku: it.sku || '',
        hsnSac: it.hsnSac || '',
        quantity: remaining,
        maxQuantity: remaining,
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
          rate: prod.purchasePrice ?? 0,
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

  const addLineItem = () =>
    setForm((prev) => ({ ...prev, items: [...(prev.items || []), createEmptyPurchaseItem()] }))

  const removeLineItem = (idx) =>
    setForm((prev) => ({ ...prev, items: (prev.items || []).filter((_, i) => i !== idx) }))

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {titleMap[stage] || 'Purchase Document'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Integrated with Masters Suppliers, Products & GST calculations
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

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {serverError && (
              <Alert type="error" message={serverError} onClose={onClearServerError} />
            )}

            {/* Stage-specific Header Fields */}
            {stage === 'returns' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="label text-xs sm:text-sm">Original Purchase Bill *</label>
                  <select
                    value={form.originalPurchase || ''}
                    onChange={(e) => handleSelectOriginalBill(e.target.value)}
                    disabled={returnableBills.length === 0}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.originalPurchase ? 'input-error' : ''}`}
                  >
                    <option value="">
                      {returnableBills.length === 0
                        ? 'No bills with returnable qty remaining'
                        : 'Select Purchase Bill...'}
                    </option>
                    {returnableBills.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.billNumber} — {b.supplierName} ({formatINR(b.grandTotal)} · Rem Qty: {b.remainingReturnableQty})
                      </option>
                    ))}
                  </select>
                  {returnableBills.length === 0 && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      All existing purchase bills have already been fully returned.
                    </p>
                  )}
                  {errors.originalPurchase && <p className="error-text text-xs">{errors.originalPurchase}</p>}
                </div>

                <div>
                  <label className="label text-xs sm:text-sm">Return Reason *</label>
                  <select
                    value={form.returnReason || ''}
                    onChange={(e) => updateField('returnReason', e.target.value)}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.returnReason ? 'input-error' : ''}`}
                  >
                    <option value="">Select Reason...</option>
                    <option value="Damaged on Arrival">Damaged on Arrival</option>
                    <option value="Quality Failed Inspection">Quality Failed Inspection</option>
                    <option value="Wrong Material Supplied">Wrong Material Supplied</option>
                    <option value="Excess Quantity Billed">Excess Quantity Billed</option>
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
                    <option value="Credited">Debit Note (Reduce Supplier Balance)</option>
                    <option value="Refunded">Supplier Bank/Cash Refund Received</option>
                    <option value="Pending">Pending Credit</option>
                  </select>
                </div>

                {form.refundStatus === 'Refunded' && (
                  <div>
                    <label className="label text-xs sm:text-sm">Deposit Refund Account</label>
                    <select
                      value={form.bankAccountId || ''}
                      onChange={(e) => updateField('bankAccountId', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      <option value="">Select Bank/Cash Account...</option>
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
                {['orders', 'bills'].includes(stage) && (
                  <div>
                    <label className="label text-xs sm:text-sm">Supplier (Masters) *</label>
                    <select
                      value={form.supplier || ''}
                      onChange={(e) => updateField('supplier', e.target.value)}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.supplier ? 'input-error' : ''}`}
                    >
                      <option value="">Select Supplier...</option>
                      {suppliers.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.supplierCode} — {s.name} {!s.isActive ? '(Inactive)' : ''}
                        </option>
                      ))}
                    </select>
                    {errors.supplier && <p className="error-text text-xs">{errors.supplier}</p>}
                  </div>
                )}

                {stage === 'requisitions' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Department</label>
                      <input
                        type="text"
                        value={form.department || ''}
                        onChange={(e) => updateField('department', e.target.value)}
                        placeholder="Production / Maintenance / Warehouse"
                        className="input-field py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Preferred Supplier (Optional)</label>
                      <select
                        value={form.preferredSupplier || ''}
                        onChange={(e) => updateField('preferredSupplier', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        <option value="">Any Vendor</option>
                        {suppliers.map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.supplierCode} — {s.name}
                          </option>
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
                          {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                        <select
                          value={form.status || 'Submitted'}
                          onChange={(e) => updateField('status', e.target.value)}
                          className="input-field py-2 text-xs"
                        >
                          {['Draft', 'Submitted', 'Approved', 'Rejected'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {stage === 'rfqs' && (
                  <div className="sm:col-span-2">
                    <label className="label text-xs sm:text-sm">RFQ Title / Scope</label>
                    <input
                      type="text"
                      value={form.title || ''}
                      onChange={(e) => updateField('title', e.target.value)}
                      placeholder="Q3 Raw Cotton & Packaging Material Quotation Request"
                      className="input-field py-2 text-xs sm:text-sm"
                    />
                  </div>
                )}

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
                  <label className="label text-xs sm:text-sm">Document Date</label>
                  <input
                    type="date"
                    value={form.docDate || ''}
                    onChange={(e) => updateField('docDate', e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>

                {['orders', 'bills', 'requisitions', 'rfqs'].includes(stage) && (
                  <div>
                    <label className="label text-xs sm:text-sm">
                      {stage === 'requisitions'
                        ? 'Required By Date'
                        : stage === 'rfqs'
                        ? 'Quote Due Date'
                        : stage === 'orders'
                        ? 'Expected Delivery'
                        : 'Bill Due Date'}
                    </label>
                    <input
                      type="date"
                      value={form.secondaryDate || ''}
                      onChange={(e) => updateField('secondaryDate', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    />
                  </div>
                )}

                {['orders', 'bills'].includes(stage) && (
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
                )}

                {stage === 'orders' && (
                  <div>
                    <label className="label text-xs sm:text-sm">Order Status</label>
                    <select
                      value={form.status || 'Draft'}
                      onChange={(e) => updateField('status', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      {['Draft', 'Pending Approval', 'Approved', 'Sent', 'Cancelled'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                )}

                {stage === 'bills' && (
                  <>
                    <div>
                      <label className="label text-xs sm:text-sm">Supplier Invoice No</label>
                      <input
                        type="text"
                        value={form.vendorInvoiceNo || ''}
                        onChange={(e) => updateField('vendorInvoiceNo', e.target.value)}
                        placeholder="VEND/26-27/014"
                        className="input-field py-2 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Verify Against PO (Optional)</label>
                      <select
                        value={form.linkedPoId || ''}
                        onChange={(e) => updateField('linkedPoId', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        <option value="">No PO Link</option>
                        {openPos.map((po) => (
                          <option key={po._id} value={po._id}>
                            {po.poNumber} — {po.supplierName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="label text-xs sm:text-sm">Verify Against GRN (Optional)</label>
                      <select
                        value={form.linkedGrnId || ''}
                        onChange={(e) => updateField('linkedGrnId', e.target.value)}
                        className="input-field py-2 text-xs sm:text-sm"
                      >
                        <option value="">No GRN Link</option>
                        {confirmedGrns.map((g) => (
                          <option key={g._id} value={g._id}>
                            {g.grnNumber} — {g.supplierName} ({formatINR(g.grandTotal)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Multi-Supplier Selector for RFQ */}
            {stage === 'rfqs' && suppliers.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-navy-800 block">
                  Invite Suppliers for Quotation
                </label>
                <div className="flex flex-wrap gap-2">
                  {suppliers.map((s) => {
                    const checked = (form.invitedSuppliers || []).includes(s._id)
                    return (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => toggleInvitedSupplier(s._id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          checked
                            ? 'bg-navy-800 text-white border-navy-800'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {s.supplierCode} · {s.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-800">
                    Items & Specifications *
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
                    ? 'Select an Original Purchase Bill above to load items.'
                    : 'No items added. Click "Add Line Item".'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {totals.enriched.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                        <div className="md:col-span-4 min-w-0">
                          <label className="text-[11px] font-medium text-slate-500 block mb-1">
                            Product (Masters)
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
                                  {p.sku} — {p.name} (Cost {formatINR(p.purchasePrice)})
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

                        <div className="grid grid-cols-2 gap-2 md:col-span-3">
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

                        <div className="grid grid-cols-2 gap-2 md:col-span-2">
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

                        <div className="flex items-center justify-between md:col-span-3 md:justify-end gap-2">
                          <div className="text-left md:text-right">
                            <span className="text-[10px] text-slate-400 block">Line Total</span>
                            <span className="text-xs sm:text-sm font-bold text-navy-900 tabular-nums">
                              {formatINR(item.lineTotal)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {stage === 'requisitions' && (
                        <input
                          type="text"
                          value={item.specifications || ''}
                          onChange={(e) => updateItemField(idx, 'specifications', e.target.value)}
                          placeholder="Grade / GSM / Technical specifications (optional)..."
                          className="input-field py-1.5 px-2.5 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Notes & Totals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div className="space-y-2.5">
                <div>
                  <label className="label text-xs sm:text-sm">Notes</label>
                  <textarea
                    rows={2}
                    value={form.notes || ''}
                    onChange={(e) => updateField('notes', e.target.value)}
                    placeholder="Delivery instructions, warehouse notes..."
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </div>
                {['orders', 'bills'].includes(stage) && (
                  <div>
                    <label className="label text-xs sm:text-sm">Terms & Conditions</label>
                    <textarea
                      rows={2}
                      value={form.termsConditions || ''}
                      onChange={(e) => updateField('termsConditions', e.target.value)}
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
                <div className="flex justify-between pt-2 border-t border-slate-300 text-sm sm:text-base font-bold text-navy-900">
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <button type="button" onClick={onClose} disabled={saving} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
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

export default PurchaseDocumentModal
