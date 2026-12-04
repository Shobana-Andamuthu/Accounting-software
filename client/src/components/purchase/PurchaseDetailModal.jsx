import React from 'react'
import { X, Printer, CreditCard, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—'

const PurchaseDetailModal = ({
  open,
  doc,
  stage,
  payments = [],
  returns = [],
  onClose,
  onPrint,
  onRecordPayment,
  onNavigateStage,
}) => {
  if (!open || !doc) return null

  const docNum = doc.billNumber || doc.grnNumber || doc.poNumber || doc.rfqNumber || doc.prNumber || 'Document'
  const statusLabel = doc.displayStatus || doc.status || 'Active'
  const docDate = doc.billDate || doc.grnDate || doc.poDate || doc.rfqDate || doc.prDate
  const partyName = doc.supplierName || doc.selectedSupplierName || doc.department || 'Internal'

  const chainSteps = [
    doc.prNumber || doc.linkedPrNumber
      ? { label: 'Requisition', number: doc.prNumber || doc.linkedPrNumber, tab: 'requisitions' }
      : null,
    doc.rfqNumber || doc.convertedRfqNumber || doc.linkedRfqNumber
      ? { label: 'RFQ', number: doc.rfqNumber || doc.convertedRfqNumber || doc.linkedRfqNumber, tab: 'rfqs' }
      : null,
    doc.poNumber || doc.convertedPoNumber || doc.linkedPoNumber
      ? { label: 'PO', number: doc.poNumber || doc.convertedPoNumber || doc.linkedPoNumber, tab: 'orders' }
      : null,
    doc.grnNumber || doc.linkedGrnNumber || (Array.isArray(doc.grnNumbers) && doc.grnNumbers[0])
      ? { label: 'GRN', number: doc.grnNumber || doc.linkedGrnNumber || doc.grnNumbers[0], tab: 'grns' }
      : null,
    doc.purchaseType === 'bill' || doc.convertedBillNumber || doc.originalBillNumber
      ? {
          label: 'Bill',
          number: doc.purchaseType === 'bill' ? doc.billNumber : doc.convertedBillNumber || doc.originalBillNumber,
          tab: 'bills',
        }
      : null,
    doc.purchaseType === 'debit_note' ? { label: 'Return', number: doc.billNumber, tab: 'returns' } : null,
  ].filter(Boolean)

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
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 font-mono">{docNum}</h3>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-navy-800 text-white">
                {statusLabel}
              </span>
              {stage === 'bills' && (doc.poVerified || doc.grnVerified) && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  {[doc.poVerified && 'PO', doc.grnVerified && 'GRN'].filter(Boolean).join('+')} Verified
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
              {partyName} · {formatDate(docDate)}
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
          {chainSteps.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-navy-800 mb-2">
                Linked Purchase Workflow Trail
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {chainSteps.map((step, idx) => (
                  <React.Fragment key={`${step.label}-${step.number}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigateStage) {
                          onClose()
                          onNavigateStage(step.tab)
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-navy-400 text-xs font-medium text-slate-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-navy-800" />
                      <span>{step.label}:</span>
                      <span className="font-mono font-semibold text-navy-900">{step.number}</span>
                    </button>
                    {idx < chainSteps.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" />}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="rounded-xl border border-slate-200 p-3 space-y-1">
              <span className="text-[11px] font-bold uppercase text-navy-800 block">
                Supplier / Department
              </span>
              <p className="font-semibold text-slate-900">{partyName}</p>
              {doc.supplierGstin && <p className="font-mono text-xs text-slate-700">GSTIN: {doc.supplierGstin}</p>}
              {doc.supplierPhone && <p className="text-slate-600">{doc.supplierPhone}</p>}
              {doc.vendorInvoiceNo && <p className="text-slate-600">Supplier Invoice: {doc.vendorInvoiceNo}</p>}
              {doc.warehouseLocation && <p className="text-slate-600">Warehouse: {doc.warehouseLocation}</p>}
            </div>

            <div className="rounded-xl border border-slate-200 p-3 space-y-1">
              <span className="text-[11px] font-bold uppercase text-navy-800 block">
                Document Details
              </span>
              <p className="text-slate-700">
                Date: <span className="font-semibold text-slate-900">{formatDate(docDate)}</span>
              </p>
              {doc.dueDate && (
                <p className="text-slate-700">
                  Due Date: <span className="font-semibold text-slate-900">{formatDate(doc.dueDate)}</span>
                </p>
              )}
              {doc.expectedDeliveryDate && (
                <p className="text-slate-700">
                  Expected Delivery: <span className="font-semibold text-slate-900">{formatDate(doc.expectedDeliveryDate)}</span>
                </p>
              )}
              {doc.deliveryNoteNo && (
                <p className="text-slate-700">
                  Delivery Challan: <span className="font-semibold text-slate-900">{doc.deliveryNoteNo}</span>
                </p>
              )}
              {doc.returnReason && (
                <p className="text-slate-700">
                  Reason: <span className="font-semibold text-slate-900">{doc.returnReason}</span>
                </p>
              )}
            </div>
          </div>

          {(doc.items || []).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">Items</h4>

              <div className="md:hidden space-y-2">
                {doc.items.map((it, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex justify-between gap-2 font-semibold text-slate-900">
                      <span>{it.name}</span>
                      <span className="tabular-nums">{formatINR(it.total)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>
                        {it.quantity} {it.unit} × {formatINR(it.rate)}
                      </span>
                      <span>GST {it.gstRate}%</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 px-3">Item / HSN</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      {stage === 'orders' && <th className="py-2 px-3 text-right">Recd</th>}
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Tax</th>
                      <th className="py-2 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3">
                          <span className="font-semibold text-slate-900 block">{it.name}</span>
                          <span className="text-slate-400 font-mono">
                            {[it.sku, it.hsnSac ? `HSN ${it.hsnSac}` : ''].filter(Boolean).join(' · ')}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {it.quantity} {it.unit}
                        </td>
                        {stage === 'orders' && (
                          <td className="py-2 px-3 text-right tabular-nums font-medium text-navy-800">
                            {it.receivedQuantity ?? 0}
                          </td>
                        )}
                        <td className="py-2 px-3 text-right tabular-nums">{formatINR(it.rate)}</td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {it.gstRate}% ({formatINR(it.totalTax)})
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums">
                          {formatINR(it.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:text-sm space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-medium tabular-nums">{formatINR(doc.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-medium tabular-nums">- {formatINR(doc.totalDiscount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax (CGST/SGST/IGST)</span>
              <span className="font-medium tabular-nums">{formatINR(doc.totalTax)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-navy-900 text-sm sm:text-base">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(doc.grandTotal)}</span>
            </div>
            {stage === 'bills' && (
              <div className="flex justify-between pt-1 text-xs font-semibold text-slate-700">
                <span>Paid: {formatINR(doc.paidAmount)}</span>
                <span>Balance Payable: {formatINR(doc.balanceAmount)}</span>
              </div>
            )}
          </div>

          {stage === 'bills' && payments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Supplier Payments ({payments.length})
              </h4>
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p._id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{p.paymentNumber}</span>
                      <span className="text-slate-500 ml-2">
                        {formatDate(p.paymentDate)} · {p.paymentMode} ({p.bankAccount})
                      </span>
                      {p.reference && <p className="text-slate-400">{p.reference}</p>}
                    </div>
                    <span className="font-bold text-navy-900 tabular-nums">{formatINR(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stage === 'bills' && returns.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Debit Notes / Returns ({returns.length})
              </h4>
              <div className="space-y-2">
                {returns.map((ret) => (
                  <div
                    key={ret._id}
                    className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{ret.billNumber}</span>
                      <span className="text-slate-500 ml-2">
                        {formatDate(ret.billDate)} · {ret.returnReason} ({ret.refundStatus})
                      </span>
                    </div>
                    <span className="font-bold text-navy-900 tabular-nums">{formatINR(ret.grandTotal)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
          {stage === 'bills' && Number(doc.balanceAmount ?? doc.grandTotal) > 0 && onRecordPayment && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onRecordPayment(doc)
              }}
              className="btn-primary py-2 px-4 text-xs sm:text-sm"
            >
              <CreditCard className="h-4 w-4" /> Record Payment
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onPrint(doc)
              }}
              className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" /> Print / Download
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

export default PurchaseDetailModal
