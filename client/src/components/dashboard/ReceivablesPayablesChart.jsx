import React from 'react'
import { ArrowDownLeft, ArrowUpRight, Clock, AlertCircle } from 'lucide-react'

const agingData = [
  { bucket: '0 - 30 Days', receivable: 165000, payable: 95000, status: 'current' },
  { bucket: '31 - 60 Days', receivable: 78000, payable: 48000, status: 'normal' },
  { bucket: '61 - 90 Days', receivable: 42000, payable: 26000, status: 'due' },
  { bucket: '90+ Days', receivable: 30600, payable: 15300, status: 'overdue' },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const ReceivablesPayablesChart = () => {
  const totalReceivables = agingData.reduce((acc, d) => acc + d.receivables || acc + d.receivable, 0)
  const totalPayables = agingData.reduce((acc, d) => acc + d.payable, 0)
  const maxBucket = Math.max(...agingData.map((d) => Math.max(d.receivable, d.payable)))

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Receivables vs Payables Aging
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Debtors collection vs vendor payment cycles
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-left sm:text-right">
            <span className="text-[11px] text-slate-400 font-medium block">Net Position</span>
            <span className="text-xs sm:text-sm font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">
              +{formatINR(totalReceivables - totalPayables)}
            </span>
          </div>
        </div>
      </div>

      {/* Top 2 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/60">
          <div className="flex items-center gap-1.5 text-amber-700 text-xs font-semibold mb-1">
            <ArrowDownLeft className="h-4 w-4 text-amber-600" />
            <span>Receivables (Customers)</span>
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 truncate">
            {formatINR(totalReceivables)}
          </div>
          <div className="text-[11px] text-amber-800/80 mt-1 flex items-center gap-1">
            <Clock className="h-3 w-3" /> 14 customers pending
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/60">
          <div className="flex items-center gap-1.5 text-rose-700 text-xs font-semibold mb-1">
            <ArrowUpRight className="h-4 w-4 text-rose-600" />
            <span>Payables (Suppliers)</span>
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 truncate">
            {formatINR(totalPayables)}
          </div>
          <div className="text-[11px] text-rose-800/80 mt-1 flex items-center gap-1">
            <AlertCircle className="h-3 w-3" /> 8 bills due soon
          </div>
        </div>
      </div>

      {/* Visual Aging Progression Bars */}
      <div className="space-y-4">
        {agingData.map((item, idx) => {
          const recPct = Math.round((item.receivable / maxBucket) * 100)
          const payPct = Math.round((item.payable / maxBucket) * 100)

          return (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="text-slate-700 font-semibold">{item.bucket}</span>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="text-amber-700 font-semibold">
                    Rec: {formatINR(item.receivable)}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-rose-700 font-semibold">
                    Pay: {formatINR(item.payable)}
                  </span>
                </div>
              </div>

              {/* Dual Progress Track */}
              <div className="grid grid-cols-2 gap-2">
                {/* Receivable bar */}
                <div className="h-3 bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-300"
                    style={{ width: `${recPct}%` }}
                    title={`Receivable: ${formatINR(item.receivable)}`}
                  />
                </div>
                {/* Payable bar */}
                <div className="h-3 bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-rose-400 to-rose-500 rounded-full transition-all duration-300"
                    style={{ width: `${payPct}%` }}
                    title={`Payable: ${formatINR(item.payable)}`}
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between mt-5 pt-3 border-t border-slate-100 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span>Receivable Track</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <span>Payable Track</span>
          </div>
        </div>
        <span className="text-amber-700 font-medium text-[11px]">
          ₹42.6k Overdue &gt; 60 days
        </span>
      </div>
    </div>
  )
}

export default ReceivablesPayablesChart
