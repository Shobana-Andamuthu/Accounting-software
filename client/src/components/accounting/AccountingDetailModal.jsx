import React from 'react'
import { X, Printer, CheckCircle2, RotateCcw, Clock } from 'lucide-react'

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

const AccountingDetailModal = ({ open, doc, auditLogs = [], onClose, onPrint }) => {
  if (!open || !doc) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">{doc.entryNumber}</h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  doc.status === 'Posted'
                    ? 'bg-navy-800 text-white'
                    : doc.status === 'Reversed'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {doc.status}
              </span>
            </div>
            <p className="text-xs text-slate-500 capitalize">
              {doc.voucherType} Voucher · Dated {formatDate(doc.entryDate)}
              {doc.reference ? ` · Ref: ${doc.reference}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Metadata cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[11px] font-medium text-slate-500">Party / Accounts</p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 truncate">
                {doc.partyName || 'General Journal'}
              </p>
              {doc.paymentMode && <p className="text-[11px] text-slate-500 mt-0.5">{doc.paymentMode}</p>}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[11px] font-medium text-slate-500">Total Debit / Credit</p>
              <p className="text-sm sm:text-base font-bold text-navy-900 mt-0.5 tabular-nums">
                {formatINR(doc.totalDebit)}
              </p>
              <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3 w-3" /> Balanced Double-Entry
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[11px] font-medium text-slate-500">Cash / Bank Account</p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 truncate">
                {doc.bankAccountName || 'Multi-Account Journal'}
              </p>
              {doc.toBankAccountName && (
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">To: {doc.toBankAccountName}</p>
              )}
            </div>
          </div>

          {/* Reversal Linkage Banner */}
          {(doc.reversedEntryNumber || doc.reversedByEntryNumber) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-center gap-2 text-xs text-amber-800">
              <RotateCcw className="h-4 w-4 shrink-0" />
              {doc.reversedByEntryNumber ? (
                <span>
                  This voucher was reversed via <strong>{doc.reversedByEntryNumber}</strong>
                  {doc.reversalReason ? ` (${doc.reversalReason})` : ''}.
                </span>
              ) : (
                <span>
                  This reversal voucher offsets <strong>{doc.reversedEntryNumber}</strong>.
                </span>
              )}
            </div>
          )}

          {/* Double-Entry Breakdown */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
              Accounting Ledger Lines (Dr / Cr)
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-2.5 px-3">Account</th>
                    <th className="py-2.5 px-3">Particulars</th>
                    <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                    <th className="py-2.5 px-3 text-right">Credit (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {(doc.lines || []).map((l, idx) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {l.accountCode ? `${l.accountCode} · ` : ''}
                        {l.accountName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{l.lineNarration || doc.narration || '—'}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                        {Number(l.debit) > 0 ? formatINR(l.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                        {Number(l.credit) > 0 ? formatINR(l.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-3 text-right">
                      Total
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(doc.totalDebit)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(doc.totalCredit)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Linked Invoices or Bills */}
          {((doc.allocatedInvoices || []).length > 0 || (doc.allocatedBills || []).length > 0) && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
                {(doc.allocatedInvoices || []).length > 0
                  ? 'Allocated Sales Invoices'
                  : 'Allocated Purchase Bills'}
              </h4>
              <div className="space-y-1.5">
                {(doc.allocatedInvoices || []).map((a, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span className="font-semibold text-slate-800">{a.invoiceNumber}</span>
                    <span className="font-bold text-navy-900 tabular-nums">{formatINR(a.amountAllocated)}</span>
                  </div>
                ))}
                {(doc.allocatedBills || []).map((a, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span className="font-semibold text-slate-800">{a.billNumber}</span>
                    <span className="font-bold text-navy-900 tabular-nums">{formatINR(a.amountAllocated)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {doc.narration && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[11px] font-medium text-slate-500">Narration</p>
              <p className="text-xs text-slate-800 mt-1">{doc.narration}</p>
            </div>
          )}

          {/* Audit Trail */}
          {auditLogs.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 mb-2">
                Audit History
              </h4>
              <div className="space-y-1.5">
                {auditLogs.map((log) => (
                  <div
                    key={log._id}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 border border-slate-100 rounded-lg px-3 py-2 bg-slate-50/50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <strong className="uppercase text-slate-800">{log.action}</strong> — {log.details}
                    </span>
                    <span className="text-slate-400">
                      {log.performedBy?.name || 'System'} · {formatDate(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          {onPrint && (
            <button
              type="button"
              onClick={() => onPrint(doc)}
              className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" /> Print / Download Voucher
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-primary py-2 px-5 text-xs sm:text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default AccountingDetailModal
