import React, { useState, useEffect } from 'react'

const weeklyData = [
  { label: 'Mon', sales: 42000, purchases: 28000, invoices: 12 },
  { label: 'Tue', sales: 58000, purchases: 34000, invoices: 16 },
  { label: 'Wed', sales: 49000, purchases: 41000, invoices: 14 },
  { label: 'Thu', sales: 63000, purchases: 38000, invoices: 19 },
  { label: 'Fri', sales: 72000, purchases: 45000, invoices: 22 },
  { label: 'Sat', sales: 81000, purchases: 52000, invoices: 25 },
  { label: 'Sun', sales: 68450, purchases: 42200, invoices: 18 },
]

const monthlyData = [
  { label: 'Jun', sales: 620000, purchases: 410000, invoices: 180 },
  { label: 'Jul', sales: 740000, purchases: 520000, invoices: 215 },
  { label: 'Aug', sales: 690000, purchases: 480000, invoices: 198 },
  { label: 'Sep', sales: 830000, purchases: 590000, invoices: 242 },
  { label: 'Oct', sales: 910000, purchases: 640000, invoices: 268 },
  { label: 'Nov', sales: 980000, purchases: 690000, invoices: 284 },
]

const formatK = (val) => {
  if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`
  if (val >= 1000) return `₹${(val / 1000).toFixed(0)}k`
  return `₹${val}`
}

const SalesPurchasesChart = ({ weeklyTrend, monthlyTrend, defaultPeriod }) => {
  const [period, setPeriod] = useState(defaultPeriod || 'weekly')
  const [hoveredIdx, setHoveredIdx] = useState(null)

  useEffect(() => {
    if (defaultPeriod) setPeriod(defaultPeriod)
  }, [defaultPeriod])

  const activeWeekly = weeklyTrend && weeklyTrend.length > 0 ? weeklyTrend : weeklyData
  const activeMonthly = monthlyTrend && monthlyTrend.length > 0 ? monthlyTrend : monthlyData
  const data = period === 'weekly' ? activeWeekly : activeMonthly
  const maxVal = Math.max(...data.map((d) => Math.max(d.sales, d.purchases))) * 1.15

  // Dimensions inside viewBox
  const width = 640
  const height = 240
  const paddingLeft = 55
  const paddingRight = 20
  const paddingTop = 20
  const paddingBottom = 35
  const graphWidth = width - paddingLeft - paddingRight
  const graphHeight = height - paddingTop - paddingBottom

  const getX = (index) => paddingLeft + (index / (data.length - 1)) * graphWidth
  const getY = (val) => paddingTop + graphHeight - (val / maxVal) * graphHeight

  // Compute smooth SVG path
  const createPath = (key) => {
    return data.reduce((acc, point, i) => {
      const x = getX(i)
      const y = getY(point[key])
      return i === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`
    }, '')
  }

  const salesPath = createPath('sales')
  const purchasesPath = createPath('purchases')

  // Closed area paths for gradient
  const salesArea = `${salesPath} L ${getX(data.length - 1)} ${paddingTop + graphHeight} L ${getX(0)} ${paddingTop + graphHeight} Z`
  const purchasesArea = `${purchasesPath} L ${getX(data.length - 1)} ${paddingTop + graphHeight} L ${getX(0)} ${paddingTop + graphHeight} Z`

  // Total summary for active period
  const totalSales = data.reduce((acc, d) => acc + d.sales, 0)
  const totalPurchases = data.reduce((acc, d) => acc + d.purchases, 0)
  const netMargin = totalSales - totalPurchases

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header with Title and Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Sales vs Purchases Trend
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
              Live Flow
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Compare billing volume vs procurement costs
          </p>
        </div>

        {/* Period Selector Tabs */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto flex-shrink-0">
          <button
            onClick={() => {
              setPeriod('weekly')
              setHoveredIdx(null)
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
              period === 'weekly'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Last 7 Days
          </button>
          <button
            onClick={() => {
              setPeriod('monthly')
              setHoveredIdx(null)
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
              period === 'monthly'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monthly (6M)
          </button>
        </div>
      </div>

      {/* KPI mini strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3 rounded-xl bg-slate-50 border border-slate-100 mb-5 text-center">
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Total Sales</span>
          <span className="text-sm sm:text-lg font-bold text-blue-700 block mt-0.5">{formatK(totalSales)}</span>
        </div>
        <div className="border-x border-slate-200 px-1">
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Total Purchases</span>
          <span className="text-sm sm:text-lg font-bold text-slate-700 block mt-0.5">{formatK(totalPurchases)}</span>
        </div>
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block whitespace-nowrap">Gross Margin</span>
          <span className="text-sm sm:text-lg font-bold text-blue-900 block mt-0.5">{formatK(netMargin)}</span>
        </div>
      </div>

      {/* Chart container */}
      <div className="relative w-full flex-1 flex flex-col justify-center overflow-visible my-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[260px] sm:max-h-[300px] overflow-visible select-none my-auto"
        >
          <defs>
            <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity="0.30" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="purchasesGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748b" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#64748b" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
            const y = paddingTop + graphHeight * (1 - pct)
            const val = maxVal * pct
            return (
              <g key={idx}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={width - paddingRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {formatK(val)}
                </text>
              </g>
            )
          })}

          {/* Shaded Areas */}
          <path d={salesArea} fill="url(#salesGrad)" />
          <path d={purchasesArea} fill="url(#purchasesGrad)" />

          {/* Lines */}
          <path
            d={purchasesPath}
            fill="none"
            stroke="#64748b"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={salesPath}
            fill="none"
            stroke="#2563eb"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Vertical guideline on hover */}
          {hoveredIdx !== null && (
            <line
              x1={getX(hoveredIdx)}
              y1={paddingTop}
              x2={getX(hoveredIdx)}
              y2={paddingTop + graphHeight}
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
          )}

          {/* Points & Interactive Nodes */}
          {data.map((point, i) => {
            const sx = getX(i)
            const sy = getY(point.sales)
            const py = getY(point.purchases)
            const isHovered = hoveredIdx === i

            return (
              <g key={i}>
                {/* Sales dot */}
                <circle
                  cx={sx}
                  cy={sy}
                  r={isHovered ? 6 : 4}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth={isHovered ? 3 : 2}
                  className="transition-all duration-150 cursor-pointer"
                />
                {/* Purchases dot */}
                <circle
                  cx={sx}
                  cy={py}
                  r={isHovered ? 5 : 3.5}
                  fill="#ffffff"
                  stroke="#64748b"
                  strokeWidth={isHovered ? 2.5 : 2}
                  className="transition-all duration-150 cursor-pointer"
                />

                {/* X-axis label */}
                <text
                  x={sx}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered ? 'fill-blue-900 font-bold' : 'fill-slate-500'
                  }`}
                >
                  {point.label}
                </text>

                {/* Transparent hit area for hover */}
                <rect
                  x={sx - graphWidth / (data.length * 2)}
                  y={paddingTop}
                  width={graphWidth / data.length}
                  height={graphHeight}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onTouchStart={() => setHoveredIdx(i)}
                />
              </g>
            )
          })}
        </svg>

        {/* Hover Tooltip Popup */}
        {hoveredIdx !== null && (
          <div
            className="absolute top-2 bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl text-xs z-20 pointer-events-none border border-slate-700/60 transition-all duration-150 min-w-[150px]"
            style={
              hoveredIdx <= 1
                ? { left: '12px', right: 'auto', transform: 'none' }
                : hoveredIdx >= data.length - 2
                ? { right: '12px', left: 'auto', transform: 'none' }
                : {
                    left: `${(getX(hoveredIdx) / width) * 100}%`,
                    right: 'auto',
                    transform: 'translateX(-50%)',
                  }
            }
          >
            <div className="font-semibold text-slate-200 border-b border-slate-700 pb-1 mb-1.5 flex justify-between gap-4">
              <span>{data[hoveredIdx].label}</span>
              <span className="text-slate-400">{data[hoveredIdx].invoices} Invoices</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-blue-400 font-medium">
              <span>Sales:</span>
              <span className="font-bold">₹{data[hoveredIdx].sales.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-slate-300 font-medium">
              <span>Purchases:</span>
              <span className="font-bold">₹{data[hoveredIdx].purchases.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex items-center justify-between gap-4 text-slate-300 pt-1 mt-1 border-t border-slate-800">
              <span>Net:</span>
              <span className="font-bold text-white">
                ₹{(data[hoveredIdx].sales - data[hoveredIdx].purchases).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend Footer */}
      <div className="flex items-center justify-center gap-6 mt-auto pt-3 border-t border-slate-100 flex-wrap text-xs font-medium">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-blue-600 shadow-sm" />
          <span className="text-slate-700">Sales Invoices</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-slate-500 shadow-sm" />
          <span className="text-slate-700">Purchase Bills</span>
        </div>
        <div className="flex items-center gap-2 text-slate-400">
          <span className="h-1.5 w-6 rounded-full bg-slate-300" />
          <span>Interactive (Hover to inspect)</span>
        </div>
      </div>
    </div>
  )
}

export default SalesPurchasesChart
