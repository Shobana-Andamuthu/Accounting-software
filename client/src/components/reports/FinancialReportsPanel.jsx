import React from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import Alert from '../common/Alert'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const FIN_SUB_TABS = [
  { id: 'profit-loss', label: 'Profit & Loss' },
  { id: 'balance-sheet', label: 'Balance Sheet' },
  { id: 'cash-flow', label: 'Cash Flow' },
  { id: 'trial-balance', label: 'Trial Balance' },
  { id: 'general-ledger', label: 'General Ledger' },
  { id: 'day-book', label: 'Day Book & Journals' },
  { id: 'other', label: 'Ageing, Bank, Expense & GST' },
]

const FinancialReportsPanel = ({ subTab, setSubTab, data, accounts = [] }) => {
  return (
    <div className="space-y-4">
      <div className="card p-1.5 flex flex-wrap gap-1">
        {FIN_SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              subTab === t.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!data ? null : subTab === 'profit-loss' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-4">
              <p className="text-xs text-slate-500">Total Income</p>
              <p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(data.summary?.totalIncome)}</p>
              {data.comparison && (
                <p className="text-[11px] text-slate-500 mt-0.5">Prev: {formatINR(data.comparison.prevTotalIncome)}</p>
              )}
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Gross Profit</p>
              <p className="text-lg font-bold text-navy-800 mt-1 tabular-nums">{formatINR(data.summary?.grossProfit)}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Direct Cost: {formatINR(data.summary?.totalDirectExpenses)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Operating Expenses</p>
              <p className="text-lg font-bold text-amber-700 mt-1 tabular-nums">{formatINR(data.summary?.totalOperatingExpenses)}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Total Exp: {formatINR(data.summary?.totalExpenses)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Net {data.summary?.isProfit ? 'Profit' : 'Loss'}</p>
              <p className={`text-lg font-bold mt-1 tabular-nums ${data.summary?.isProfit ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatINR(data.summary?.netProfit)}
              </p>
              {data.comparison && (
                <p className="text-[11px] text-slate-500 mt-0.5">Prev Net: {formatINR(data.comparison.prevNetProfit)}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Income Breakdown</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2.5">Code</th>
                      <th className="p-2.5">Account</th>
                      <th className="p-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.incomeList || []).length === 0 ? (
                      <tr><td colSpan={3} className="p-4 text-center text-slate-500">No posted income entries in period.</td></tr>
                    ) : (
                      data.incomeList.map((r) => (
                        <tr key={r.code}>
                          <td className="p-2.5 font-mono">{r.code}</td>
                          <td className="p-2.5 font-medium">{r.name}</td>
                          <td className="p-2.5 text-right font-semibold text-emerald-700 tabular-nums">{formatINR(r.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Expense Breakdown</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="p-2.5">Code</th>
                      <th className="p-2.5">Account</th>
                      <th className="p-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...(data.directList || []), ...(data.operatingList || [])].length === 0 ? (
                      <tr><td colSpan={3} className="p-4 text-center text-slate-500">No posted expense entries in period.</td></tr>
                    ) : (
                      [...(data.directList || []), ...(data.operatingList || [])].map((r) => (
                        <tr key={r.code}>
                          <td className="p-2.5 font-mono">{r.code}</td>
                          <td className="p-2.5 font-medium">{r.name}</td>
                          <td className="p-2.5 text-right font-semibold text-rose-700 tabular-nums">{formatINR(r.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : subTab === 'balance-sheet' ? (
        <div className="space-y-4">
          {data.reconciliationWarning ? (
            <Alert type="warning" message={data.reconciliationWarning} />
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                <strong>Balance Sheet Reconciled:</strong> Total Assets ({formatINR(data.totals?.totalAssets)}) = Total Liabilities &amp; Equity ({formatINR(data.totals?.totalLiabilitiesAndEquity)})
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-900">Assets</h3>
                <span className="text-sm font-bold text-navy-800">{formatINR(data.assets?.totalAssets)}</span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr><th className="p-2.5">Code / Account</th><th className="p-2.5">Group</th><th className="p-2.5 text-right">Balance</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...(data.assets?.currentAssets || []).map((x) => ({ ...x, grp: 'Current Asset' })), ...(data.assets?.fixedAssets || []).map((x) => ({ ...x, grp: 'Fixed Asset' }))].map((a) => (
                      <tr key={a.code}>
                        <td className="p-2.5 font-medium">{a.code} — {a.name}</td>
                        <td className="p-2.5 text-slate-500">{a.grp}</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{formatINR(a.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card p-4 space-y-3">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-900">Liabilities &amp; Equity</h3>
                <span className="text-sm font-bold text-navy-800">{formatINR(data.totals?.totalLiabilitiesAndEquity)}</span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr><th className="p-2.5">Code / Account</th><th className="p-2.5">Group</th><th className="p-2.5 text-right">Balance</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.liabilities?.currentLiabilities || []).map((l) => (
                      <tr key={l.code}>
                        <td className="p-2.5 font-medium">{l.code} — {l.name}</td>
                        <td className="p-2.5 text-slate-500">Current Liability</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{formatINR(l.amount)}</td>
                      </tr>
                    ))}
                    {(data.liabilities?.longTermLiabilities || []).map((l) => (
                      <tr key={l.code}>
                        <td className="p-2.5 font-medium">{l.code} — {l.name}</td>
                        <td className="p-2.5 text-slate-500">Long-Term Liability</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{formatINR(l.amount)}</td>
                      </tr>
                    ))}
                    {(data.equity?.accounts || []).map((e) => (
                      <tr key={e.code}>
                        <td className="p-2.5 font-medium">{e.code} — {e.name}</td>
                        <td className="p-2.5 text-slate-500">Owner&apos;s Equity</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{formatINR(e.amount)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-semibold">
                      <td className="p-2.5">Current Period Net Profit / Loss</td>
                      <td className="p-2.5 text-slate-500">Retained Earnings</td>
                      <td className="p-2.5 text-right tabular-nums">{formatINR(data.equity?.currentNetProfit)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : subTab === 'cash-flow' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-4">
              <p className="text-xs text-slate-500">Opening Cash &amp; Bank</p>
              <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(data.openingCashBalance)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Cash Inflows</p>
              <p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(data.totalInflows)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Cash Outflows</p>
              <p className="text-lg font-bold text-rose-700 mt-1 tabular-nums">{formatINR(data.totalOutflows)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-500">Closing Cash &amp; Bank</p>
              <p className="text-lg font-bold text-navy-800 mt-1 tabular-nums">{formatINR(data.closingCashBalance)}</p>
            </div>
          </div>

          <div className="card overflow-x-auto border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="p-3">Cash Flow Activity</th>
                  <th className="p-3 text-right">Inflows</th>
                  <th className="p-3 text-right">Outflows</th>
                  <th className="p-3 text-right">Net Cash Flow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="p-3 font-semibold">Operating Activities</td>
                  <td className="p-3 text-right text-emerald-700">{formatINR(data.operating?.inflow)}</td>
                  <td className="p-3 text-right text-rose-700">{formatINR(data.operating?.outflow)}</td>
                  <td className="p-3 text-right font-bold">{formatINR(data.operating?.net)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-semibold">Investing Activities (Fixed Assets)</td>
                  <td className="p-3 text-right text-emerald-700">{formatINR(data.investing?.inflow)}</td>
                  <td className="p-3 text-right text-rose-700">{formatINR(data.investing?.outflow)}</td>
                  <td className="p-3 text-right font-bold">{formatINR(data.investing?.net)}</td>
                </tr>
                <tr>
                  <td className="p-3 font-semibold">Financing &amp; Contra Transfers</td>
                  <td className="p-3 text-right text-emerald-700">{formatINR(data.financing?.inflow)}</td>
                  <td className="p-3 text-right text-rose-700">{formatINR(data.financing?.outflow)}</td>
                  <td className="p-3 text-right font-bold">{formatINR(data.financing?.net)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'trial-balance' ? (
        <div className="space-y-4">
          {data.reconciliationWarning ? (
            <Alert type="warning" message={data.reconciliationWarning} />
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                <strong>Trial Balance Reconciled:</strong> Total Debit ({formatINR(data.totals?.totalDebit)}) = Total Credit ({formatINR(data.totals?.totalCredit)})
              </span>
            </div>
          )}

          <div className="card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Code</th>
                  <th className="p-3">Account Name</th>
                  <th className="p-3">Type</th>
                  <th className="p-3 text-right">Debit Balance</th>
                  <th className="p-3 text-right">Credit Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.rows || []).map((r) => (
                  <tr key={r.accountId}>
                    <td className="p-3 font-mono font-semibold">{r.code}</td>
                    <td className="p-3 font-medium">{r.name}</td>
                    <td className="p-3 text-slate-500">{r.accountType}</td>
                    <td className="p-3 text-right tabular-nums">{r.debitBalance > 0 ? formatINR(r.debitBalance) : '—'}</td>
                    <td className="p-3 text-right tabular-nums">{r.creditBalance > 0 ? formatINR(r.creditBalance) : '—'}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <td colSpan={3} className="p-3">Total</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(data.totals?.totalDebit)}</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(data.totals?.totalCredit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'general-ledger' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="card p-3.5">
              <p className="text-slate-500">Account</p>
              <p className="font-bold text-slate-900 mt-0.5">{data.account ? `${data.account.code} — ${data.account.name}` : 'Select Account'}</p>
            </div>
            <div className="card p-3.5">
              <p className="text-slate-500">Opening Balance</p>
              <p className="font-bold mt-0.5">{formatINR(data.openingBalance)} {data.openingType || ''}</p>
            </div>
            <div className="card p-3.5">
              <p className="text-slate-500">Period Dr / Cr</p>
              <p className="font-bold mt-0.5">{formatINR(data.totalDebit)} / {formatINR(data.totalCredit)}</p>
            </div>
            <div className="card p-3.5">
              <p className="text-slate-500">Closing Balance</p>
              <p className="font-bold text-navy-800 mt-0.5">{formatINR(data.closingBalance)} {data.closingType || ''}</p>
            </div>
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Voucher #</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Narration</th>
                  <th className="p-3 text-right">Debit</th>
                  <th className="p-3 text-right">Credit</th>
                  <th className="p-3 text-right">Running Bal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.entries || []).length === 0 ? (
                  <tr><td colSpan={7} className="p-5 text-center text-slate-500">No ledger movements in selected period.</td></tr>
                ) : (
                  data.entries.map((e, i) => (
                    <tr key={`${e.entryNumber}-${i}`}>
                      <td className="p-3">{formatDate(e.entryDate)}</td>
                      <td className="p-3 font-mono font-semibold">{e.entryNumber}</td>
                      <td className="p-3 uppercase text-[11px]">{e.voucherType}</td>
                      <td className="p-3">{e.narration || '—'}</td>
                      <td className="p-3 text-right tabular-nums">{e.debit > 0 ? formatINR(e.debit) : '—'}</td>
                      <td className="p-3 text-right tabular-nums">{e.credit > 0 ? formatINR(e.credit) : '—'}</td>
                      <td className="p-3 text-right font-semibold tabular-nums">{formatINR(e.runningBalance)} {e.runningType}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'day-book' ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Voucher #</th>
                <th className="p-3">Type</th>
                <th className="p-3">Party / Narration</th>
                <th className="p-3 text-right">Debit</th>
                <th className="p-3 text-right">Credit</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.records || []).length === 0 ? (
                <tr><td colSpan={7} className="p-5 text-center text-slate-500">No journal entries in selected period.</td></tr>
              ) : (
                data.records.map((r) => (
                  <tr key={r._id}>
                    <td className="p-3">{formatDate(r.entryDate)}</td>
                    <td className="p-3 font-mono font-semibold text-navy-800">{r.entryNumber}</td>
                    <td className="p-3 uppercase text-[11px]">{r.voucherType}</td>
                    <td className="p-3">
                      <p className="font-medium text-slate-900">{r.narration || r.reference || '—'}</p>
                      {r.partyName && <p className="text-[11px] text-slate-500">{r.partyName}</p>}
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatINR(r.totalDebit)}</td>
                    <td className="p-3 text-right tabular-nums">{formatINR(r.totalCredit)}</td>
                    <td className="p-3">{r.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Other Financial Reports: Ageing, Bank & Cash, Expense & GST */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-4 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Receivables &amp; Payables Ageing</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="font-bold text-navy-800 mb-1">Receivables: {formatINR(data.outstandingSummary?.totalReceivables)}</p>
                <p>Current: {formatINR(data.receivablesAgeing?.current)}</p>
                <p>1–30d: {formatINR(data.receivablesAgeing?.['1_30'])}</p>
                <p>31–60d: {formatINR(data.receivablesAgeing?.['31_60'])}</p>
                <p>61–90d: {formatINR(data.receivablesAgeing?.['61_90'])} · 90+: {formatINR(data.receivablesAgeing?.['90_plus'])}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="font-bold text-rose-800 mb-1">Payables: {formatINR(data.outstandingSummary?.totalPayables)}</p>
                <p>Current: {formatINR(data.payablesAgeing?.current)}</p>
                <p>1–30d: {formatINR(data.payablesAgeing?.['1_30'])}</p>
                <p>31–60d: {formatINR(data.payablesAgeing?.['31_60'])}</p>
                <p>61–90d: {formatINR(data.payablesAgeing?.['61_90'])} · 90+: {formatINR(data.payablesAgeing?.['90_plus'])}</p>
              </div>
            </div>
          </div>

          <div className="card p-4 space-y-2.5 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Bank/Cash, Expense &amp; GST Position</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="font-bold text-emerald-800">Cash &amp; Bank Total</p>
                <p className="text-base font-bold mt-1">{formatINR(data.bankAndCashSummary?.totalBalance)}</p>
                <p className="text-slate-500 mt-1">Expenses Total: {formatINR(data.expenseSummary?.totalExpenses)}</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <p className="font-bold text-navy-800">GST &amp; Tax Summary</p>
                <p>Output GST: {formatINR(data.gstSummary?.outputGst)}</p>
                <p>Eligible ITC: {formatINR(data.gstSummary?.eligibleItc)}</p>
                <p>Net GST Payable: {formatINR(data.gstSummary?.netGstPayable)}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FinancialReportsPanel
