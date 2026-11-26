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

const CashFlowChart = () => {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const maxVal = Math.max(...cashFlowData.map((d) => Math.max(d.inflow, d.outflow))) * 1.15

  const width = 520
  const height = 230
  const paddingLeft = 45
  const paddingRight = 15
  const paddingTop = 20
  const paddingBottom = 30
  const graphWidth = width - paddingLeft - paddingRight
  const graphHeight = height - paddingTop - paddingBottom

  const barGroupWidth = graphWidth / cashFlowData.length
  const barWidth = Math.min(barGroupWidth * 0.32, 18)

  const totalInflow = cashFlowData.reduce((acc, d) => acc + d.inflow, 0)
  const totalOutflow = cashFlowData.reduce((acc, d) => acc + d.outflow, 0)
  const netCashFlow = totalInflow - totalOutflow

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Cash Flow (Inflow vs Outflow)
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Operational liquidity across recent months
          </p>
        </div>

        <div className="text-right sm:text-right">
          <span className="text-[11px] text-slate-400 font-medium block">Net Operating Cash</span>
          <span className="text-sm sm:text-base font-bold text-emerald-600">
            +{formatLakh(netCashFlow)}
          </span>
        </div>
      </div>

      {/* SVG Bar Chart */}
      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[240px] overflow-visible select-none"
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
                  fill="#10b981"
                  rx="3"
                  className="transition-all duration-200"
                />

                {/* Outflow bar */}
                <rect
                  x={groupX + 2}
                  y={outY}
                  width={barWidth}
                  height={outHeight}
                  fill="#f43f5e"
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
            className="absolute top-2 bg-slate-900/95 backdrop-blur-md text-white px-3 py-2 rounded-xl shadow-lg text-xs z-20 pointer-events-none border border-slate-700/70"
            style={{
              left: `${Math.min(
                Math.max(((paddingLeft + hoveredIdx * barGroupWidth + barGroupWidth / 2) / width) * 100, 15),
                85
              )}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <div className="font-semibold text-slate-200 pb-1 border-b border-slate-700 mb-1">
              {cashFlowData[hoveredIdx].month} Cash Flow
            </div>
            <div className="flex justify-between gap-3 text-emerald-400">
              <span>Inflow:</span>
              <span className="font-bold">
                ₹{cashFlowData[hoveredIdx].inflow.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-rose-400">
              <span>Outflow:</span>
              <span className="font-bold">
                ₹{cashFlowData[hoveredIdx].outflow.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between gap-3 text-slate-300 pt-1 border-t border-slate-800 font-medium">
              <span>Net:</span>
              <span className="font-bold text-white">
                ₹{(cashFlowData[hoveredIdx].inflow - cashFlowData[hoveredIdx].outflow).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-emerald-500" />
            <span>Cash In (Receipts)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm bg-rose-500" />
            <span>Cash Out (Expenses)</span>
          </div>
        </div>
        <span className="text-slate-400 hidden sm:inline">6-Month Trend</span>
      </div>
    </div>
  )
}

export default CashFlowChart
