import React from 'react'
import { X, Printer, CreditCard, ArrowRight, CheckCircle2 } from 'lucide-react'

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

const SalesDetailModal = ({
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

  const docNum =
    doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber || 'Document'
  const statusLabel = doc.displayStatus || doc.status || doc.quotationStatus || 'Active'
  const docDate = doc.invoiceDate || doc.orderDate || doc.enquiryDate

  const chainSteps = [
    doc.enquiryNumber || doc.linkedEnquiryNumber
      ? { label: 'Enquiry', number: doc.enquiryNumber || doc.linkedEnquiryNumber, tab: 'enquiries' }
      : null,
    doc.saleType === 'quotation' || doc.convertedQuotationNumber || doc.linkedQuotationNumber
      ? {
          label: 'Quotation',
          number:
            doc.saleType === 'quotation'
              ? doc.invoiceNumber
              : doc.convertedQuotationNumber || doc.linkedQuotationNumber,
          tab: 'quotations',
        }
      : null,
    doc.orderNumber || doc.convertedOrderNumber || doc.linkedOrderNumber
      ? {
          label: 'Sales Order',
          number: doc.orderNumber || doc.convertedOrderNumber || doc.linkedOrderNumber,
          tab: 'orders',
        }
      : null,
    doc.saleType === 'invoice' || doc.convertedInvoiceNumber || doc.originalInvoiceNumber
      ? {
          label: 'Invoice',
          number:
            doc.saleType === 'invoice'
              ? doc.invoiceNumber
              : doc.convertedInvoiceNumber || doc.originalInvoiceNumber,
          tab: 'invoices',
        }
      : null,
    doc.saleType === 'credit_note'
      ? { label: 'Sales Return', number: doc.invoiceNumber, tab: 'returns' }
      : null,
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
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 font-mono">
                {docNum}
              </h3>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-navy-800 text-white">
                {statusLabel}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
              {doc.customerName} · {formatDate(docDate)}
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Workflow Chain Trail */}
          {chainSteps.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-navy-800 mb-2">
                Linked Sales Workflow Trail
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
                    {idx < chainSteps.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {/* Customer & Document Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
            <div className="rounded-xl border border-slate-200 p-3 space-y-1">
              <span className="text-[11px] font-bold uppercase text-navy-800 block">
                Customer Details
              </span>
              <p className="font-semibold text-slate-900">{doc.customerName}</p>
              {doc.customerPhone && <p className="text-slate-600">{doc.customerPhone}</p>}
              {doc.customerEmail && <p className="text-slate-600 break-all">{doc.customerEmail}</p>}
              {doc.customerGstin && (
                <p className="font-mono text-xs text-slate-700">GSTIN: {doc.customerGstin}</p>
              )}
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
              {doc.validUntil && (
                <p className="text-slate-700">
                  Valid Until: <span className="font-semibold text-slate-900">{formatDate(doc.validUntil)}</span>
                </p>
              )}
              {doc.expectedDeliveryDate && (
                <p className="text-slate-700">
                  Expected Delivery:{' '}
                  <span className="font-semibold text-slate-900">
                    {formatDate(doc.expectedDeliveryDate)}
                  </span>
                </p>
              )}
              <p className="text-slate-700">
                Tax Mode:{' '}
                <span className="font-semibold text-slate-900">
                  {doc.isInterstate ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                </span>
              </p>
              {doc.returnReason && (
                <p className="text-slate-700">
                  Reason: <span className="font-semibold text-slate-900">{doc.returnReason}</span>
                </p>
              )}
            </div>
          </div>

          {doc.requirementsSummary && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:text-sm">
              <span className="text-[11px] font-bold uppercase text-navy-800 block mb-1">
                Requirements Summary
              </span>
              <p className="text-slate-700">{doc.requirementsSummary}</p>
            </div>
          )}

          {/* Items Breakdown */}
          {(doc.items || []).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Line Items
              </h4>

              {/* Mobile Item Cards */}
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
                      <span>GST {it.gstRate}% ({formatINR(it.totalTax)})</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Item Table */}
              <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 px-3">Item / HSN</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Disc</th>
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
                        <td className="py-2 px-3 text-right tabular-nums">{formatINR(it.rate)}</td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {it.discountPct ? `${it.discountPct}%` : '—'}
                        </td>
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

          {/* Totals & Payment Summary */}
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
              <span>Total Tax (CGST/SGST/IGST)</span>
              <span className="font-medium tabular-nums">{formatINR(doc.totalTax)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-navy-900 text-sm sm:text-base">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(doc.grandTotal)}</span>
            </div>
            {stage === 'invoices' && (
              <div className="flex justify-between pt-1 text-xs font-semibold text-slate-700">
                <span>Paid: {formatINR(doc.paidAmount)}</span>
                <span>Balance Due: {formatINR(doc.balanceAmount)}</span>
              </div>
            )}
          </div>

          {/* Recorded Payments History (Invoices) */}
          {stage === 'invoices' && payments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Payment Receipts ({payments.length})
              </h4>
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p._id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{p.receiptNumber}</span>
                      <span className="text-slate-500 ml-2">
                        {formatDate(p.paymentDate)} · {p.paymentMode} ({p.depositAccount})
                      </span>
                      {p.reference && <p className="text-slate-400">{p.reference}</p>}
                    </div>
                    <span className="font-bold text-navy-900 tabular-nums">
                      {formatINR(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Linked Returns History (Invoices) */}
          {stage === 'invoices' && returns.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                Sales Returns / Credit Notes ({returns.length})
              </h4>
              <div className="space-y-2">
                {returns.map((ret) => (
                  <div
                    key={ret._id}
                    className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-900">{ret.invoiceNumber}</span>
                      <span className="text-slate-500 ml-2">
                        {formatDate(ret.invoiceDate)} · {ret.returnReason} ({ret.refundStatus})
                      </span>
                    </div>
                    <span className="font-bold text-navy-900 tabular-nums">
                      {formatINR(ret.grandTotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
          {stage === 'invoices' &&
            statusLabel !== 'Draft' &&
            Number(doc.balanceAmount ?? doc.grandTotal) > 0 &&
            onRecordPayment && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onRecordPayment(doc)
                }}
                className="btn-primary py-2 px-4 text-xs sm:text-sm"
              >
                <CreditCard className="h-4 w-4" />
                Record Payment
              </button>
            )}

          {onPrint && ['quotations', 'orders', 'invoices', 'returns'].includes(stage) && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onPrint(doc)
              }}
              className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" />
              Print / Download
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

export default SalesDetailModal
