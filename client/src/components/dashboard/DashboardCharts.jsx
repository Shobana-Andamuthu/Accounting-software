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

/**
 * Responsive 6-month grouped vertical bar chart + net balance line overlay.
 * Scales smoothly via SVG viewBox across 360px - 1280px with interactive tap/hover selection.
 */
export const MonthlyBalanceChart = ({
  data = [],
  title = '6-Month Financial Trend',
  subtitle = 'Monthly Receivable vs Payable & Net Movement',
  showNetLine = true,
}) => {
  const [activeIdx, setActiveIdx] = useState(() => (data.length > 0 ? data.length - 1 : null))

  const width = 560
  const height = 220
  const padLeft = 52
  const padRight = 14
  const padTop = 18
  const padBottom = 34
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const rawMax = Math.max(
    1,
    ...data.map((d) => Math.max(Number(d.receivable || 0), Number(d.payable || 0), Math.abs(Number(d.net || 0))))
  )
  // Clean rounded ceiling
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)))
  const niceMax = Math.ceil((rawMax * 1.15) / magnitude) * magnitude || 1000

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(niceMax * t))
  const groupW = data.length > 0 ? plotW / data.length : plotW
  const barW = Math.min(18, Math.max(8, groupW * 0.24))
  const gap = 4

  const yPos = (val) => padTop + plotH - (Math.max(0, Number(val || 0)) / niceMax) * plotH

  const selected = activeIdx !== null && data[activeIdx] ? data[activeIdx] : data[data.length - 1] || null

  const linePoints = data
    .map((d, idx) => {
      const cx = padLeft + idx * groupW + groupW / 2
      const cy = yPos(Math.max(0, Number(d.net || 0)))
      return `${cx},${cy}`
    })
    .join(' ')

  return (
    <div className="card p-4 sm:p-5 space-y-3.5 min-w-0">
      {/* Header + Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h4>
          <p className="text-xs text-slate-500 truncate">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 flex-shrink-0 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-navy-800" />
            Receivable
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
            Payable
          </span>
          {showNetLine && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 bg-navy-400 inline-block" />
              Net
            </span>
          )}
        </div>
      </div>

      {/* Interactive Selected Month Readout */}
      {selected && (
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="text-slate-500 block truncate">{selected.label} · Rec</span>
            <span className="font-bold text-navy-900 tabular-nums truncate block">
              {formatFullINR(selected.receivable)}
            </span>
          </div>
          <div className="min-w-0 text-center">
            <span className="text-slate-500 block truncate">Payable</span>
            <span className="font-bold text-slate-700 tabular-nums truncate block">
              {formatFullINR(selected.payable)}
            </span>
          </div>
          <div className="min-w-0 text-right">
            <span className="text-slate-500 block truncate">New ({selected.newCustomers ?? 0})</span>
            <span className="font-bold text-navy-800 tabular-nums truncate block">
              Net {formatCompactINR(selected.net)}
            </span>
          </div>
        </div>
      )}

      {/* Responsive SVG Bar Chart */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={title}
        >
          {/* Gridlines & Y-Axis Labels */}
          {ticks.map((val, idx) => {
            const y = yPos(val)
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                >
                  {formatCompactINR(val)}
                </text>
              </g>
            )
          })}

          {/* Grouped Bars */}
          {data.map((d, idx) => {
            const cx = padLeft + idx * groupW + groupW / 2
            const recVal = Number(d.receivable || 0)
            const payVal = Number(d.payable || 0)
            const recY = yPos(recVal)
            const payY = yPos(payVal)
            const recH = Math.max(recVal > 0 ? 3 : 0, padTop + plotH - recY)
            const payH = Math.max(payVal > 0 ? 3 : 0, padTop + plotH - payY)
            const isSelected = activeIdx === idx

            return (
              <g
                key={d.key || idx}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                {/* Hover highlight column */}
                <rect
                  x={padLeft + idx * groupW + 2}
                  y={padTop}
                  width={Math.max(4, groupW - 4)}
                  height={plotH}
                  rx="6"
                  fill={isSelected ? '#f1f5f9' : 'transparent'}
                />

                {/* Receivable Bar (Navy 800) */}
                <rect
                  x={cx - barW - gap / 2}
                  y={padTop + plotH - recH}
                  width={barW}
                  height={recH}
                  rx="4"
                  fill="#2535b0"
                  opacity={isSelected ? 1 : 0.85}
                />

                {/* Payable Bar (Slate 400) */}
                <rect
                  x={cx + gap / 2}
                  y={padTop + plotH - payH}
                  width={barW}
                  height={payH}
                  rx="4"
                  fill="#94a3b8"
                  opacity={isSelected ? 1 : 0.8}
                />

                {/* X-Axis Month Label */}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? '#1e2d8c' : '#64748b'}
                >
                  {d.label}
                </text>
              </g>
            )
          })}

          {/* Net Trend Overlay Line */}
          {showNetLine && data.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke="#7a94fb"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
                pointerEvents="none"
              />
              {data.map((d, idx) => {
                const cx = padLeft + idx * groupW + groupW / 2
                const cy = yPos(Math.max(0, Number(d.net || 0)))
                const isSelected = activeIdx === idx
                return (
                  <circle
                    key={`dot-${idx}`}
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 4.5 : 3}
                    fill="#ffffff"
                    stroke="#1e2d8c"
                    strokeWidth="2"
                    pointerEvents="none"
                  />
                )
              })}
            </>
          )}
        </svg>
      </div>
    </div>
  )
}

const DONUT_SHADES = ['#1e2d8c', '#5b72f7', '#94a3b8', '#cbd5e1']

/**
 * Responsive Donut Chart with center summary and stacked legend.
 * Works cleanly on 360px - 1280px without squeezing or overflow.
 */
export const DonutBreakdownChart = ({
  title,
  subtitle,
  segments = [],
  centerLabel = '',
  centerValue = '',
  headerAction = null,
}) => {
  const total = segments.reduce((sum, s) => sum + Math.max(0, Number(s.value || 0)), 0)
  const size = 148
  const strokeWidth = 22
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  let cumulativeOffset = 0
  const arcs = segments.map((seg, idx) => {
    const val = Math.max(0, Number(seg.value || 0))
    const ratio = total > 0 ? val / total : 0
    const dash = ratio * circumference
    const offset = -cumulativeOffset
    cumulativeOffset += dash
    return {
      ...seg,
      color: seg.color || DONUT_SHADES[idx % DONUT_SHADES.length],
      pct: total > 0 ? Math.round(ratio * 100) : 0,
      dash,
      offset,
    }
  })

  return (
    <div className="card p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <h4 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h4>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {headerAction}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
        {/* SVG Ring */}
        <div className="relative h-36 w-36 flex-shrink-0 flex items-center justify-center">
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="w-full h-full -rotate-90"
            role="img"
            aria-label={title}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={strokeWidth}
            />
            {total > 0 &&
              arcs.map((arc, idx) =>
                arc.dash > 0 ? (
                  <circle
                    key={arc.label || idx}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${arc.dash} ${circumference}`}
                    strokeDashoffset={arc.offset}
                    strokeLinecap="butt"
                  />
                ) : null
              )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
            <span className="text-base sm:text-lg font-bold text-navy-900 leading-tight tabular-nums truncate max-w-full">
              {centerValue}
            </span>
            <span className="text-[11px] font-medium text-slate-500 mt-0.5 truncate max-w-full">
              {centerLabel}
            </span>
          </div>
        </div>

        {/* Clean Breakdown Legend */}
        <div className="flex-1 w-full min-w-0 space-y-2.5">
          {arcs.map((arc, idx) => (
            <div key={arc.label || idx} className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-700 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-sm flex-shrink-0"
                    style={{ backgroundColor: arc.color }}
                  />
                  <span className="truncate">{arc.label}</span>
                </span>
                <span className="font-semibold text-slate-900 tabular-nums flex-shrink-0">
                  {arc.displayValue ?? arc.value}{' '}
                  <span className="text-slate-400 font-normal">({arc.pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${arc.pct}%`,
                    backgroundColor: arc.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
