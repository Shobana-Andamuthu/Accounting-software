import React, { useState } from 'react'

const formatCompactINR = (val) => {
  const num = Number(val) || 0
  const abs = Math.abs(num)
  const sign = num < 0 ? '-' : ''
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`
  return `${sign}₹${abs.toFixed(0)}`
}

const formatFullINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val) || 0)

export const BudgetVsActualBarChart = ({
  items = [],
  title = 'Budget vs Actual Cost',
  subtitle = 'Comparison across top cost centres or accounts',
}) => {
  const slice = items.slice(0, 6)
  const [activeIdx, setActiveIdx] = useState(0)

  const width = 540
  const height = 220
  const padLeft = 52
  const padRight = 14
  const padTop = 18
  const padBottom = 38
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const rawMax = Math.max(
    1,
    ...slice.map((d) => Math.max(Number(d.plannedAmount || 0), Number(d.actualAmount || 0)))
  )
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax)))
  const niceMax = Math.ceil((rawMax * 1.15) / mag) * mag || 1000
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t))

  const groupW = slice.length > 0 ? plotW / slice.length : plotW
  const barW = Math.min(20, Math.max(8, groupW * 0.26))
  const gap = 4

  const yPos = (v) => padTop + plotH - (Math.max(0, Number(v || 0)) / niceMax) * plotH
  const selected = slice[activeIdx] || slice[0] || null

  return (
    <div className="card p-4 sm:p-5 space-y-3 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h4>
          <p className="text-xs text-slate-500 truncate">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 flex-shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-navy-800" />
            Planned Budget
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Actual Cost
          </span>
        </div>
      </div>

      {slice.length === 0 ? (
        <div className="h-44 flex items-center justify-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
          No budgeted or actual cost entries found for this filter.
        </div>
      ) : (
        <>
          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block" role="img" aria-label={title}>
              {ticks.map((t) => {
                const y = yPos(t)
                return (
                  <g key={t}>
                    <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3" />
                    <text x={padLeft - 6} y={y + 3} textAnchor="end" fontSize="10" fill="#64748b">
                      {formatCompactINR(t)}
                    </text>
                  </g>
                )
              })}
              {slice.map((d, idx) => {
                const cx = padLeft + idx * groupW + groupW / 2
                const yPlan = yPos(d.plannedAmount)
                const yAct = yPos(d.actualAmount)
                const hPlan = padTop + plotH - yPlan
                const hAct = padTop + plotH - yAct
                const over = Number(d.actualAmount || 0) > Number(d.plannedAmount || 0) && Number(d.plannedAmount || 0) > 0
                const lbl = (d.code || d.accountCode || d.name || d.accountName || '').slice(0, 10)
                return (
                  <g key={`${lbl}-${idx}`} onMouseEnter={() => setActiveIdx(idx)} onClick={() => setActiveIdx(idx)} className="cursor-pointer">
                    <rect x={cx - barW - gap / 2} y={yPlan} width={barW} height={Math.max(2, hPlan)} rx="3" fill="#1e3a8a" />
                    <rect x={cx + gap / 2} y={yAct} width={barW} height={Math.max(2, hAct)} rx="3" fill={over ? '#e11d48' : '#f59e0b'} />
                    <text x={cx} y={height - 10} textAnchor="middle" fontSize="10" fill="#475569">
                      {lbl}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
          {selected && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 truncate">{selected.name || selected.accountName}</span>
              <span className="text-slate-600">
                Planned: <strong>{formatFullINR(selected.plannedAmount)}</strong> · Actual:{' '}
                <strong className={selected.variance > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                  {formatFullINR(selected.actualAmount)}
                </strong>{' '}
                ({selected.utilizationPct}%)
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export const CostDistributionChart = ({
  sourceBreakdown = {},
  monthlyTrend = [],
}) => {
  const buckets = [
    { label: 'Accounting & Depreciation', value: Number(sourceBreakdown.accountingAndDepreciation || 0), color: 'bg-navy-800' },
    { label: 'Approved Unpaid Expenses', value: Number(sourceBreakdown.approvedUnpaidExpenses || 0), color: 'bg-amber-500' },
    { label: 'Purchase Bills (Net)', value: Number(sourceBreakdown.purchaseBillsNet || 0), color: 'bg-emerald-600' },
  ]
  const totalCost = buckets.reduce((s, b) => s + Math.max(0, b.value), 0)

  return (
    <div className="card p-4 sm:p-5 space-y-4 min-w-0">
      <div>
        <h4 className="text-sm sm:text-base font-semibold text-slate-900">Cost Source Distribution &amp; Monthly Trend</h4>
        <p className="text-xs text-slate-500">Deduplicated actual costs across Accounting, Expenses &amp; Purchase</p>
      </div>

      <div className="space-y-2.5">
        {buckets.map((b) => {
          const pct = totalCost > 0 ? Math.round((Math.max(0, b.value) / totalCost) * 100) : 0
          return (
            <div key={b.label} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700 truncate">{b.label}</span>
                <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                  {formatFullINR(b.value)} ({pct}%)
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${b.color}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
          )
        })}
      </div>

      <div className="border-t border-slate-200 pt-3">
        <p className="text-xs font-semibold text-slate-600 mb-2">Recent Monthly Spend vs Revenue</p>
        {monthlyTrend.length === 0 ? (
          <p className="text-xs text-slate-500">No posted monthly movements in this range.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {monthlyTrend.slice(-6).map((m) => (
              <div key={m.month} className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px]">
                <p className="font-bold text-slate-800">{m.month}</p>
                <p className="text-rose-700">Cost: {formatCompactINR(m.actualExpense)}</p>
                <p className="text-emerald-700">Rev: {formatCompactINR(m.actualIncome)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
