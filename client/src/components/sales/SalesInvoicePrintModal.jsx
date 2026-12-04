import React from 'react'
import { X, Printer, Download } from 'lucide-react'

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

const buildPrintableHtml = (doc, docTitle, company) => {
  const num = doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber
  const compName = company?.name || company?.businessName || 'AccuBooks Enterprises'
  const compAddr = [
    company?.address?.street,
    company?.address?.city,
    company?.address?.state,
    company?.address?.pincode,
  ]
    .filter(Boolean)
    .join(', ')
  const custAddr = [
    doc.billingAddress?.street,
    doc.billingAddress?.city,
    doc.billingAddress?.state,
    doc.billingAddress?.pincode,
  ]
    .filter(Boolean)
    .join(', ')

  const rowsHtml = (doc.items || [])
    .map(
      (it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${it.name}</strong>${it.hsnSac ? `<br><small>HSN/SAC: ${it.hsnSac}</small>` : ''}</td>
        <td class="r">${it.quantity} ${it.unit || 'pcs'}</td>
        <td class="r">${formatINR(it.rate)}</td>
        <td class="r">${it.discountPct ? `${it.discountPct}%` : '—'}</td>
        <td class="r">${it.gstRate || 0}%</td>
        <td class="r">${formatINR(it.totalTax)}</td>
        <td class="r"><strong>${formatINR(it.total)}</strong></td>
      </tr>`
    )
    .join('')

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${docTitle} - ${num}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 24px; font-size: 13px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #2535b0; padding-bottom: 14px; margin-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 700; color: #1e2d8c; }
    .title { font-size: 18px; font-weight: 700; text-align: right; text-transform: uppercase; color: #2535b0; }
    .meta { display: flex; justify-content: space-between; gap: 20px; margin-bottom: 18px; }
    .box { flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
    .box h4 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
    th { background: #f1f5f9; color: #334155; font-size: 11px; text-transform: uppercase; padding: 8px; border-bottom: 1px solid #cbd5e1; text-align: left; }
    td { padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .r { text-align: right; }
    .totals { width: 300px; margin-left: auto; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; }
    .totals div { display: flex; justify-content: space-between; margin: 4px 0; }
    .grand { font-size: 15px; font-weight: 700; color: #1e2d8c; border-top: 1px solid #94a3b8; padding-top: 6px; margin-top: 6px; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${compName}</div>
      ${compAddr ? `<div>${compAddr}</div>` : ''}
      ${company?.gstin ? `<div>GSTIN: ${company.gstin}</div>` : ''}
      ${company?.phone ? `<div>Phone: ${company.phone}</div>` : ''}
    </div>
    <div>
      <div class="title">${docTitle}</div>
      <div class="r"><strong># ${num}</strong></div>
      <div class="r">Date: ${formatDate(doc.invoiceDate || doc.orderDate || doc.enquiryDate)}</div>
      ${doc.dueDate ? `<div class="r">Due: ${formatDate(doc.dueDate)}</div>` : ''}
    </div>
  </div>
  <div class="meta">
    <div class="box">
      <h4>Bill To</h4>
      <div><strong>${doc.customerName}</strong></div>
      ${custAddr ? `<div>${custAddr}</div>` : ''}
      ${doc.customerPhone ? `<div>Phone: ${doc.customerPhone}</div>` : ''}
      ${doc.customerGstin ? `<div>GSTIN: ${doc.customerGstin}</div>` : ''}
    </div>
    <div class="box">
      <h4>Document Info</h4>
      <div>Status: <strong>${doc.displayStatus || doc.status || 'Active'}</strong></div>
      <div>Tax Regime: ${doc.isInterstate ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</div>
      ${doc.paymentTerms ? `<div>Terms: ${doc.paymentTerms}</div>` : ''}
      ${doc.originalInvoiceNumber ? `<div>Original Invoice: ${doc.originalInvoiceNumber}</div>` : ''}
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Description</th>
        <th class="r">Qty</th>
        <th class="r">Rate</th>
        <th class="r">Disc</th>
        <th class="r">GST</th>
        <th class="r">Tax Amt</th>
        <th class="r">Amount</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${formatINR(doc.subtotal)}</span></div>
    <div><span>Discount</span><span>- ${formatINR(doc.totalDiscount)}</span></div>
    ${
      doc.isInterstate
        ? `<div><span>IGST</span><span>${formatINR(doc.igstTotal)}</span></div>`
        : `<div><span>CGST</span><span>${formatINR(doc.cgstTotal)}</span></div>
           <div><span>SGST</span><span>${formatINR(doc.sgstTotal)}</span></div>`
    }
    <div><span>Round Off</span><span>${doc.roundOff ?? 0}</span></div>
    <div class="grand"><span>Grand Total</span><span>${formatINR(doc.grandTotal)}</span></div>
    ${
      doc.saleType === 'invoice'
        ? `<div><span>Paid</span><span>${formatINR(doc.paidAmount)}</span></div>
           <div><span>Balance Due</span><span>${formatINR(doc.balanceAmount)}</span></div>`
        : ''
    }
  </div>
  ${doc.notes || doc.termsConditions ? `<div class="footer">${doc.notes ? `<div><strong>Notes:</strong> ${doc.notes}</div>` : ''}${doc.termsConditions ? `<div><strong>Terms:</strong> ${doc.termsConditions}</div>` : ''}</div>` : ''}
</body>
</html>`
}

const SalesInvoicePrintModal = ({ open, doc, stage, defaultCompany, onClose }) => {
  if (!open || !doc) return null

  const titleMap = {
    quotations: 'Sales Quotation',
    orders: 'Sales Order',
    invoices: 'Tax Invoice',
    returns: 'Credit Note / Sales Return',
  }
  const docTitle = titleMap[stage] || 'Sales Document'
  const company = doc.company && typeof doc.company === 'object' ? doc.company : defaultCompany
  const num = doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber

  const handlePrint = () => {
    const html = buildPrintableHtml(doc, docTitle, company)
    const win = window.open('', '_blank', 'width=900,height=700')
    if (win) {
      win.document.open()
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 250)
    } else {
      window.print()
    }
  }

  const handleDownload = () => {
    const html = buildPrintableHtml(doc, docTitle, company)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${num || 'sales-document'}.html`
    a.click()
    URL.revokeObjectURL(url)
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
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {docTitle} Preview · {num}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="btn-primary py-1.5 px-3 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-3 border-b-2 border-navy-800 pb-4">
              <div>
                <h4 className="text-lg font-bold text-navy-900">
                  {company?.name || company?.businessName || 'AccuBooks Enterprises'}
                </h4>
                {company?.gstin && (
                  <p className="text-xs font-mono text-slate-600">GSTIN: {company.gstin}</p>
                )}
                {company?.phone && <p className="text-xs text-slate-600">{company.phone}</p>}
              </div>
              <div className="sm:text-right">
                <p className="text-sm font-bold uppercase tracking-wider text-navy-800">
                  {docTitle}
                </p>
                <p className="text-sm font-mono font-bold text-slate-900">#{num}</p>
                <p className="text-xs text-slate-500">
                  Date: {formatDate(doc.invoiceDate || doc.orderDate || doc.enquiryDate)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-[11px] font-bold uppercase text-slate-400 block mb-1">
                  Bill To
                </span>
                <p className="font-bold text-slate-900 text-sm">{doc.customerName}</p>
                {doc.customerPhone && <p className="text-slate-600">{doc.customerPhone}</p>}
                {doc.customerGstin && <p className="font-mono text-slate-600">GSTIN: {doc.customerGstin}</p>}
              </div>
              <div className="rounded-lg border border-slate-200 p-3 space-y-0.5">
                <span className="text-[11px] font-bold uppercase text-slate-400 block mb-1">
                  Summary
                </span>
                <p>Status: <strong>{doc.displayStatus || doc.status}</strong></p>
                <p>Tax: {doc.isInterstate ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</p>
                {doc.dueDate && <p>Due Date: {formatDate(doc.dueDate)}</p>}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full min-w-[520px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-2 px-3">Item</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Rate</th>
                    <th className="py-2 px-3 text-right">GST</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(doc.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 px-3 font-medium text-slate-900">{it.name}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">{formatINR(it.rate)}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{it.gstRate}%</td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">
                        {formatINR(it.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:w-72 sm:ml-auto rounded-lg border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(doc.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>- {formatINR(doc.totalDiscount)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{formatINR(doc.totalTax)}</span></div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-sm text-navy-900">
                <span>Grand Total</span>
                <span>{formatINR(doc.grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SalesInvoicePrintModal
