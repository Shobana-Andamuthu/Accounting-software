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
    ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const buildVoucherHtml = (doc, defaultCompany) => {
  const companyName = doc?.company?.businessName || doc?.company?.name || defaultCompany?.name || 'AccuBooks Enterprise'
  const linesHtml = (doc?.lines || [])
    .map(
      (l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(l.accountCode ? `${l.accountCode} — ${l.accountName}` : l.accountName)}</td>
        <td>${escapeHtml(l.lineNarration || doc.narration || '—')}</td>
        <td style="text-align:right">${Number(l.debit) > 0 ? formatINR(l.debit) : '—'}</td>
        <td style="text-align:right">${Number(l.credit) > 0 ? formatINR(l.credit) : '—'}</td>
      </tr>`
    )
    .join('')

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.entryNumber)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 28px; max-width: 820px; margin: auto; }
    .hdr { display:flex; justify-content:space-between; border-bottom:2px solid #1e3a8a; padding-bottom:12px; margin-bottom:16px; }
    h1 { margin:0; font-size:20px; color:#1e3a8a; }
    .sub { color:#475569; font-size:12px; margin-top:4px; }
    table { width:100%; border-collapse:collapse; margin-top:14px; font-size:12px; }
    th, td { border:1px solid #cbd5e1; padding:8px 10px; }
    th { background:#f8fafc; text-transform:uppercase; font-size:11px; color:#475569; text-align:left; }
    .tot { background:#f1f5f9; font-weight:bold; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(companyName)}</h1>
      <div class="sub">${escapeHtml((doc.voucherType || '').toUpperCase())} VOUCHER · Status: ${escapeHtml(doc.status)}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:18px;font-weight:bold">${escapeHtml(doc.entryNumber)}</div>
      <div class="sub">Date: ${escapeHtml(formatDate(doc.entryDate))}</div>
      ${doc.reference ? `<div class="sub">Ref: ${escapeHtml(doc.reference)}</div>` : ''}
    </div>
  </div>
  ${doc.partyName ? `<p style="font-size:13px"><strong>Party / Route:</strong> ${escapeHtml(doc.partyName)}${doc.paymentMode ? ` (${escapeHtml(doc.paymentMode)})` : ''}</p>` : ''}
  <table>
    <thead>
      <tr>
        <th>#</th><th>Account</th><th>Particulars</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th>
      </tr>
    </thead>
    <tbody>
      ${linesHtml}
      <tr class="tot">
        <td colspan="3" style="text-align:right">Total</td>
        <td style="text-align:right">${formatINR(doc.totalDebit)}</td>
        <td style="text-align:right">${formatINR(doc.totalCredit)}</td>
      </tr>
    </tbody>
  </table>
  ${doc.narration ? `<p style="font-size:12px;margin-top:16px"><strong>Narration:</strong> ${escapeHtml(doc.narration)}</p>` : ''}
</body>
</html>`
}

const buildLedgerHtml = (ledger, defaultCompany) => {
  const companyName = defaultCompany?.name || 'AccuBooks Enterprise'
  const acc = ledger.account || {}
  const rowsHtml = (ledger.entries || [])
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(formatDate(r.entryDate))}</td>
        <td>${escapeHtml(r.entryNumber)}</td>
        <td style="text-transform:capitalize">${escapeHtml(r.voucherType)}</td>
        <td>${escapeHtml(r.narration || r.reference || '—')}</td>
        <td style="text-align:right">${Number(r.debit) > 0 ? formatINR(r.debit) : '—'}</td>
        <td style="text-align:right">${Number(r.credit) > 0 ? formatINR(r.credit) : '—'}</td>
        <td style="text-align:right">${formatINR(r.runningBalance)} ${escapeHtml(r.runningType)}</td>
      </tr>`
    )
    .join('')

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Ledger - ${escapeHtml(acc.code || '')} ${escapeHtml(acc.name || '')}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 28px; max-width: 920px; margin: auto; }
    .hdr { display:flex; justify-content:space-between; border-bottom:2px solid #1e3a8a; padding-bottom:12px; margin-bottom:16px; }
    h1 { margin:0; font-size:20px; color:#1e3a8a; }
    .sub { color:#475569; font-size:12px; margin-top:4px; }
    .summary { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px; }
    .box { border:1px solid #cbd5e1; border-radius:8px; padding:10px; font-size:12px; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th, td { border:1px solid #cbd5e1; padding:7px 9px; }
    th { background:#f8fafc; text-transform:uppercase; font-size:11px; color:#475569; text-align:left; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>${escapeHtml(companyName)}</h1>
      <div class="sub">Account Ledger Statement</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:16px;font-weight:bold">${escapeHtml(acc.code || '')} — ${escapeHtml(acc.name || '')}</div>
      <div class="sub">${escapeHtml(acc.accountType || '')}</div>
    </div>
  </div>
  <div class="summary">
    <div class="box"><div>Opening Balance</div><strong>${formatINR(ledger.openingBalance)} ${escapeHtml(ledger.openingType)}</strong></div>
    <div class="box"><div>Total Debit</div><strong>${formatINR(ledger.totalDebit)}</strong></div>
    <div class="box"><div>Total Credit</div><strong>${formatINR(ledger.totalCredit)}</strong></div>
    <div class="box"><div>Closing Balance</div><strong>${formatINR(ledger.closingBalance)} ${escapeHtml(ledger.closingType)}</strong></div>
  </div>
  <table>
    <thead>
      <tr><th>Date</th><th>Voucher #</th><th>Type</th><th>Particulars</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th><th style="text-align:right">Balance</th></tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="text-align:center;color:#64748b">No entries in selected period</td></tr>'}
    </tbody>
  </table>
</body>
</html>`
}

const AccountingPrintModal = ({ open, mode = 'voucher', doc, ledgerReport, defaultCompany, onClose }) => {
  if (!open) return null
  if (mode === 'voucher' && !doc) return null
  if (mode === 'ledger' && !ledgerReport) return null

  const getHtml = () =>
    mode === 'ledger'
      ? buildLedgerHtml(ledgerReport, defaultCompany)
      : buildVoucherHtml(doc, defaultCompany)

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=940,height=720')
    if (!win) return
    win.document.write(getHtml())
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([getHtml()], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download =
      mode === 'ledger'
        ? `Ledger_${ledgerReport.account?.code || 'Account'}.html`
        : `${doc.entryNumber || 'Voucher'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {mode === 'ledger'
                ? `Ledger Preview — ${ledgerReport.account?.name}`
                : `Voucher Preview — ${doc.entryNumber}`}
            </h3>
            <p className="text-xs text-slate-500">Print as PDF or download HTML copy</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4 shadow-sm">
            {mode === 'voucher' ? (
              <>
                <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-navy-900">
                      {doc.company?.businessName || doc.company?.name || defaultCompany?.name || 'AccuBooks'}
                    </h4>
                    <p className="text-xs text-slate-500 uppercase">{doc.voucherType} Voucher</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">{doc.entryNumber}</p>
                    <p className="text-xs text-slate-500">{formatDate(doc.entryDate)}</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 px-2.5">Account</th>
                        <th className="py-2 px-2.5">Particulars</th>
                        <th className="py-2 px-2.5 text-right">Debit</th>
                        <th className="py-2 px-2.5 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(doc.lines || []).map((l, i) => (
                        <tr key={i}>
                          <td className="py-2 px-2.5 font-medium">{l.accountName}</td>
                          <td className="py-2 px-2.5 text-slate-600">{l.lineNarration || doc.narration || '—'}</td>
                          <td className="py-2 px-2.5 text-right tabular-nums">{Number(l.debit) > 0 ? formatINR(l.debit) : '—'}</td>
                          <td className="py-2 px-2.5 text-right tabular-nums">{Number(l.credit) > 0 ? formatINR(l.credit) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-navy-900">
                      {ledgerReport.account?.code} — {ledgerReport.account?.name}
                    </h4>
                    <p className="text-xs text-slate-500">Account Ledger Statement</p>
                  </div>
                  <div className="text-right text-xs">
                    <p>
                      Opening: <strong>{formatINR(ledgerReport.openingBalance)} {ledgerReport.openingType}</strong>
                    </p>
                    <p>
                      Closing: <strong>{formatINR(ledgerReport.closingBalance)} {ledgerReport.closingType}</strong>
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 px-2">Date</th>
                        <th className="py-2 px-2">Voucher #</th>
                        <th className="py-2 px-2 text-right">Debit</th>
                        <th className="py-2 px-2 text-right">Credit</th>
                        <th className="py-2 px-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(ledgerReport.entries || []).map((r, i) => (
                        <tr key={i}>
                          <td className="py-2 px-2">{formatDate(r.entryDate)}</td>
                          <td className="py-2 px-2 font-medium">{r.entryNumber}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(r.debit) > 0 ? formatINR(r.debit) : '—'}</td>
                          <td className="py-2 px-2 text-right tabular-nums">{Number(r.credit) > 0 ? formatINR(r.credit) : '—'}</td>
                          <td className="py-2 px-2 text-right font-semibold tabular-nums">
                            {formatINR(r.runningBalance)} {r.runningType}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" /> Download
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </div>
    </div>
  )
}

export default AccountingPrintModal
