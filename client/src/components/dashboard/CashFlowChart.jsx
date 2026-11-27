import React, { useState } from 'react'

const cashFlowData = [
  { month: 'Jun', inflow: 540000, outflow: 390000 },
  { month: 'Jul', inflow: 680000, outflow: 480000 },
  { month: 'Aug', inflow: 610000, outflow: 450000 },
  { month: 'Sep', inflow: 790000, outflow: 560000 },
  { month: 'Oct', inflow: 880000, outflow: 610000 },
  { month: 'Nov', inflow: 940000, outflow: 660000 },
]

const formatLakh = (val) => `₹${(val / 100000).toFixed(1)}L`

const CashFlowChart = ({ data: propData }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const data = propData && propData.length > 0 ? propData : cashFlowData
  const maxVal = Math.max(...data.map((d) => Math.max(d.inflow, d.outflow)), 1000) * 1.15

  const width = 520
  const height = 230
  const paddingLeft = 45
  const paddingRight = 15
  const paddingTop = 20
  const paddingBottom = 30
  const graphWidth = width - paddingLeft - paddingRight
  const graphHeight = height - paddingTop - paddingBottom

  const barGroupWidth = graphWidth / data.length
  const barWidth = Math.min(barGroupWidth * 0.32, 18)

  const totalInflow = data.reduce((acc, d) => acc + d.inflow, 0)
  const totalOutflow = data.reduce((acc, d) => acc + d.outflow, 0)
  const netCashFlow = totalInflow - totalOutflow

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header with Title and Period Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight whitespace-nowrap">
              Cash Flow
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
              Live Flow
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 whitespace-nowrap">
            Inflow vs Outflow • Liquidity Trend
          </p>
        </div>

        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto flex-shrink-0">
          <span className="px-3 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap block">
            Last 6 Months
          </span>
        </div>
      </div>

      {/* KPI mini strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3 rounded-xl bg-slate-50 border border-slate-100 mb-5 text-center">
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Receipts</span>
          <span className="text-sm sm:text-lg font-bold text-blue-700 block mt-0.5">{formatLakh(totalInflow)}</span>
        </div>
        <div className="border-x border-slate-200 px-1">
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Expenses</span>
          <span className="text-sm sm:text-lg font-bold text-slate-700 block mt-0.5">{formatLakh(totalOutflow)}</span>
        </div>
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Net Cash</span>
          <span className="text-sm sm:text-lg font-bold text-blue-900 block mt-0.5">+{formatLakh(netCashFlow)}</span>
        </div>
      </div>

      {/* SVG Bar Chart */}
      <div className="relative w-full flex-1 flex flex-col justify-center overflow-visible my-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[260px] sm:max-h-[300px] overflow-visible select-none my-auto"
        >
          {/* Grid lines */}
          {[0, 0.33, 0.66, 1].map((pct, i) => {
            const y = paddingTop + graphHeight * (1 - pct)
            return (
              <g key={i}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={width - paddingRight}
                  y2={y}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {formatLakh(maxVal * pct)}
                </text>
              </g>
            )
          })}

          {/* Grouped Bars */}
          {cashFlowData.map((d, i) => {
            const groupX = paddingLeft + i * barGroupWidth + barGroupWidth / 2
            const inHeight = (d.inflow / maxVal) * graphHeight
            const inY = paddingTop + graphHeight - inHeight
            const outHeight = (d.outflow / maxVal) * graphHeight
            const outY = paddingTop + graphHeight - outHeight

            const isHovered = hoveredIdx === i

            return (
              <g
                key={i}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setHoveredIdx(i)}
                onTouchStart={() => setHoveredIdx(i)}
              >
                {/* Background highlight on hover */}
                {isHovered && (
                  <rect
                    x={groupX - barGroupWidth / 2 + 2}
                    y={paddingTop}
                    width={barGroupWidth - 4}
                    height={graphHeight}
                    fill="#f8fafc"
                    rx="6"
                  />
                )}

                {/* Inflow bar */}
                <rect
                  x={groupX - barWidth - 2}
                  y={inY}
                  width={barWidth}
                  height={inHeight}
                  fill="#2563eb"
                  rx="3"
                  className="transition-all duration-200"
                />

                {/* Outflow bar */}
                <rect
                  x={groupX + 2}
                  y={outY}
                  width={barWidth}
                  height={outHeight}
                  fill="#94a3b8"
                  rx="3"
                  className="transition-all duration-200"
                />

                {/* Month label */}
                <text
                  x={groupX}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered ? 'fill-slate-900 font-bold' : 'fill-slate-500'
                  }`}
                >
                  {d.month}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Tooltip */}
        {hoveredIdx !== null && (
          <div
            className="absolute top-2 bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl text-xs z-20 pointer-events-none border border-slate-700/70 transition-all duration-150 min-w-[150px]"
            style={
              hoveredIdx <= 1
                ? { left: '12px', right: 'auto', transform: 'none' }
                : hoveredIdx >= data.length - 2
                ? { right: '12px', left: 'auto', transform: 'none' }
                : {
                    left: `${((paddingLeft + hoveredIdx * barGroupWidth + barGroupWidth / 2) / width) * 100}%`,
                    right: 'auto',
                    transform: 'translateX(-50%)',
                  }
            }
          >
            <div className="font-semibold text-slate-200 pb-1 border-b border-slate-700 mb-1">
              {data[hoveredIdx].month} Cash Flow
            </div>
            <div className="flex justify-between gap-3 text-blue-400">
              <span>Inflow:</span>
              <span className="font-bold">
                ₹{data[hoveredIdx].inflow.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-slate-400">
              <span>Outflow:</span>
              <span className="font-bold">
                ₹{data[hoveredIdx].outflow.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-slate-300 pt-1 border-t border-slate-800 font-medium">
              <span>Net:</span>
              <span className="font-bold text-white">
                ₹{(data[hoveredIdx].inflow - data[hoveredIdx].outflow).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between mt-auto pt-3 border-t border-slate-100 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-blue-600" />
            <span className="text-slate-700 font-medium">Cash In (Receipts)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-slate-400" />
            <span className="text-slate-700 font-medium">Cash Out (Expenses)</span>
          </div>
        </div>
        <span className="text-slate-400 hidden sm:inline">6-Month Trend</span>
      </div>
    </div>
  )
}

export default CashFlowChart
