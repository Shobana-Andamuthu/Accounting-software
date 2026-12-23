import React from 'react'
import { X, Printer, Download } from 'lucide-react'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const buildReportHtml = ({ title, subtitle, headers, rows, footerRow }) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 26px; max-width: 960px; margin: auto; }
    .hdr { border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 14px; }
    h1 { margin: 0; font-size: 20px; color: #1e3a8a; }
    .sub { color: #475569; font-size: 12px; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
    .tot { background: #f1f5f9; font-weight: bold; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>${escapeHtml(title)}</h1>
    <div class="sub">${escapeHtml(subtitle)}</div>
  </div>
  <table>
    <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
    <tbody>
      ${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}
      ${footerRow ? `<tr class="tot">${footerRow.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>` : ''}
    </tbody>
  </table>
</body>
</html>`

export const InventoryDetailModal = ({ open, item, onClose }) => {
  if (!open || !item) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {item.sku} — {item.name}
            </h3>
            <p className="text-xs text-slate-500">
              {item.category} · Unit: {item.unit} · Min Alert: {item.minStockLevel} · Max: {item.maxStockLevel}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Opening Stock</p>
              <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">{item.openingQty} {item.unit}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Incoming (+)</p>
              <p className="text-sm font-bold text-emerald-700 mt-0.5 tabular-nums">+{item.incomingQty}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">Outgoing (-)</p>
              <p className="text-sm font-bold text-amber-700 mt-0.5 tabular-nums">-{item.outgoingQty}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-navy-50/70 p-3">
              <p className="text-[11px] text-navy-700 font-medium">Available Closing</p>
              <p className="text-sm font-bold text-navy-900 mt-0.5 tabular-nums">{item.availableQty} {item.unit}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-lg border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Reserved Qty</span>
              <strong className="text-slate-900 tabular-nums">{item.reservedQty}</strong>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Damaged Qty</span>
              <strong className="text-red-600 tabular-nums">{item.damagedQty}</strong>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Cost Valuation</span>
              <strong className="text-navy-900 tabular-nums">{formatINR(item.valuationCost)}</strong>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Retail Value</span>
              <strong className="text-slate-900 tabular-nums">{formatINR(item.valuationRetail)}</strong>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
              Warehouse-Wise Stock Distribution
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2 px-3">Warehouse</th>
                    <th className="py-2 px-3">Bin</th>
                    <th className="py-2 px-3 text-right">Available</th>
                    <th className="py-2 px-3 text-right">Reserved</th>
                    <th className="py-2 px-3 text-right">Damaged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(item.warehouseBreakdown || []).map((wb, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-medium text-slate-900">{wb.warehouseCode} · {wb.warehouseName}</td>
                      <td className="py-2 px-3 text-slate-500">{wb.binLocation || '—'}</td>
                      <td className="py-2 px-3 text-right font-bold tabular-nums">{wb.availableQty}</td>
                      <td className="py-2 px-3 text-right tabular-nums">{wb.reservedQty}</td>
                      <td className="py-2 px-3 text-right tabular-nums text-red-600">{wb.damagedQty}</td>
                    </tr>
                  ))}
                  {(item.warehouseBreakdown || []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        No warehouse stock allocation recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex justify-end px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={onClose} className="btn-primary py-2 px-5 text-xs sm:text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export const InventoryPrintReportModal = ({ open, report, onClose }) => {
  if (!open || !report) return null

  const html = buildReportHtml(report)

  const handlePrint = () => {
    const w = window.open('', '_blank', 'width=960,height=720')
    if (!w) return
    w.document.write(html)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.filename || 'Inventory_Report'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{report.title}</h3>
            <p className="text-xs text-slate-500 truncate">{report.subtitle}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
          <div className="bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto shadow-sm">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  {report.headers.map((h) => (
                    <th key={h} className="py-2 px-2.5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} className="py-2 px-2.5 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
                {report.footerRow && (
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    {report.footerRow.map((cell, j) => (
                      <td key={j} className="py-2 px-2.5 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={handleDownload} className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Download className="h-4 w-4" /> Download Report
          </button>
          <button type="button" onClick={handlePrint} className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </div>
    </div>
  )
}

