import React, { useState } from 'react'
import { PieChart, DollarSign } from 'lucide-react'

const expenseCategories = [
  { name: 'Raw Materials', amount: 185000, color: '#1d4ed8', pct: 42 },
  { name: 'Logistics & Freight', amount: 78000, color: '#2563eb', pct: 18 },
  { name: 'Packing & Consumables', amount: 71000, color: '#3b82f6', pct: 16 },
  { name: 'Utility, Power & Fuel', amount: 62000, color: '#60a5fa', pct: 14 },
  { name: 'Office, Tech & Admin', amount: 44000, color: '#94a3b8', pct: 10 },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const ExpenseDonutChart = ({ categories = [] }) => {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const displayCategories = categories && categories.length > 0 ? categories : expenseCategories
  const totalExpense = displayCategories.reduce((acc, c) => acc + c.amount, 0)

  const size = 160
  const strokeWidth = 20
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  let accumulatedPercent = 0

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Procurement & Expenses
          </h3>
          <p className="text-xs text-slate-500">Categorical cost allocation this month</p>
        </div>
        <div className="text-right">
          <span className="text-[11px] text-slate-400 font-medium block">Total Spend</span>
          <span className="text-sm sm:text-base font-bold text-blue-700">
            {formatINR(totalExpense)}
          </span>
        </div>
      </div>

      {/* KPI Mini Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 mb-4 text-center">
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block">Top Expense</span>
          <span className="text-xs sm:text-sm font-bold text-blue-700 truncate block">
            {displayCategories[0]?.name || 'Raw Materials'} ({displayCategories[0]?.pct || 57}%)
          </span>
        </div>
        <div className="border-x border-slate-200 px-1">
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block">Categories</span>
          <span className="text-xs sm:text-sm font-bold text-slate-800 block">
            {displayCategories.length} Active
          </span>
        </div>
        <div>
          <span className="text-[11px] sm:text-xs text-slate-500 font-medium block">Procurement</span>
          <span className="text-xs sm:text-sm font-bold text-blue-900 block">
            {formatINR(totalExpense)}
          </span>
        </div>
      </div>

      {/* Donut and Breakdown Body */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1 my-auto">
        {/* SVG Donut */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative">
            <svg width={size} height={size} className="transform -rotate-90">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke="#f1f5f9"
                strokeWidth={strokeWidth}
              />
              {displayCategories.map((item, i) => {
                const strokeDashoffset = circumference - (circumference * item.pct) / 100
                const rotation = (accumulatedPercent / 100) * 360
                accumulatedPercent += item.pct
                const isHovered = hoveredIdx === i

                return (
                  <circle
                    key={i}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={item.color}
                    strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
                    className="transition-all duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onTouchStart={() => setHoveredIdx(i)}
                  />
                )
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-[11px] text-slate-400 font-medium">
                {hoveredIdx !== null ? (displayCategories[hoveredIdx]?.name || '').split(' ')[0] : 'Total'}
              </span>
              <span className="text-sm font-bold text-slate-900">
                {hoveredIdx !== null ? `${displayCategories[hoveredIdx]?.pct || 0}%` : '100%'}
              </span>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="space-y-1.5">
          {displayCategories.map((item, idx) => {
            const isHovered = hoveredIdx === idx
            return (
              <div
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between p-1.5 px-2.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  isHovered ? 'bg-blue-50 font-semibold' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-700 truncate">{item.name}</span>
                </div>
                <div className="text-right flex-shrink-0 ml-2">
                  <span className="text-slate-900 font-semibold">{formatINR(item.amount)}</span>
                  <span className="text-[10px] text-slate-400 ml-1.5">({item.pct}%)</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="text-slate-400">Monthly Expense Distribution</span>
        <span className="text-blue-700 font-medium">{expenseCategories.length} Categories Tracked</span>
      </div>
    </div>
  )
}

export default ExpenseDonutChart
