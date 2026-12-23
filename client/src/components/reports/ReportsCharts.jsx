import React, { useState } from 'react'

const formatCompact = (val) => {
  const num = Number(val) || 0
  const abs = Math.abs(num)
  const sign = num < 0 ? '-' : ''
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}k`
  return `${sign}₹${abs.toFixed(0)}`
}

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val) || 0)

export const DualMetricBarChart = ({
  data = [],
  leftKey,
  rightKey,
  leftLabel,
  rightLabel,
  title,
  subtitle,
  leftColor = '#1e3a8a',
  rightColor = '#f59e0b',
}) => {
  const slice = data.slice(-8)
  const [activeIdx, setActiveIdx] = useState(slice.length > 0 ? slice.length - 1 : 0)

  const width = 540
  const height = 215
  const padLeft = 52
  const padRight = 14
  const padTop = 16
  const padBottom = 34
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const rawMax = Math.max(
    1,
    ...slice.map((d) => Math.max(Number(d[leftKey] || 0), Number(d[rightKey] || 0)))
  )
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax)))
  const niceMax = Math.ceil((rawMax * 1.15) / mag) * mag || 1000
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t))

  const groupW = slice.length > 0 ? plotW / slice.length : plotW
  const barW = Math.min(18, Math.max(7, groupW * 0.26))
  const gap = 3

  const yPos = (v) => padTop + plotH - (Math.max(0, Number(v || 0)) / niceMax) * plotH
  const selected = slice[activeIdx] || slice[slice.length - 1] || null

  return (
    <div className="card p-4 sm:p-5 space-y-3 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h4>
          <p className="text-xs text-slate-500 truncate">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 flex-shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: leftColor }} />
            {leftLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: rightColor }} />
            {rightLabel}
          </span>
        </div>
      </div>

      {slice.length === 0 ? (
        <div className="h-44 flex items-center justify-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
          No posted activity recorded for this range.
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
                      {formatCompact(t)}
                    </text>
                  </g>
                )
              })}
              {slice.map((d, idx) => {
                const cx = padLeft + idx * groupW + groupW / 2
                const yl = yPos(d[leftKey])
                const yr = yPos(d[rightKey])
                return (
                  <g key={d.period || idx} onMouseEnter={() => setActiveIdx(idx)} onClick={() => setActiveIdx(idx)} className="cursor-pointer">
                    <rect x={cx - barW - gap / 2} y={yl} width={barW} height={Math.max(2, padTop + plotH - yl)} rx="3" fill={leftColor} />
                    <rect x={cx + gap / 2} y={yr} width={barW} height={Math.max(2, padTop + plotH - yr)} rx="3" fill={rightColor} />
                    <text x={cx} y={height - 10} textAnchor="middle" fontSize="10" fill="#475569">
                      {String(d.period || '').slice(-7)}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
          {selected && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">{selected.period}</span>
              <span className="text-slate-600">
                {leftLabel}: <strong>{formatINR(selected[leftKey])}</strong> · {rightLabel}:{' '}
                <strong>{formatINR(selected[rightKey])}</strong>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export const HorizontalComparisonList = ({ title, subtitle, items = [], labelKey, valueKey, barClass = 'bg-navy-800' }) => {
  const maxVal = Math.max(1, ...items.map((x) => Number(x[valueKey] || 0)))
  return (
    <div className="card p-4 sm:p-5 space-y-3 min-w-0">
      <div>
        <h4 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h4>
        <p className="text-xs text-slate-500 truncate">{subtitle}</p>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
          No records found in selected range.
        </p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, i) => {
            const val = Number(item[valueKey] || 0)
            const pct = Math.min(100, Math.round((val / maxVal) * 100))
            return (
              <div key={`${item[labelKey]}-${i}`} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 truncate">{item[labelKey]}</span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">{formatINR(val)}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
