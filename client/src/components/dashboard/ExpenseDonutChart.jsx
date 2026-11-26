import React, { useState } from 'react'
import { PieChart, DollarSign } from 'lucide-react'

const expenseCategories = [
  { name: 'Raw Materials', amount: 185000, color: '#3b82f6', pct: 42 },
  { name: 'Logistics & Freight', amount: 78000, color: '#10b981', pct: 18 },
  { name: 'Packing & Consumables', amount: 71000, color: '#f59e0b', pct: 16 },
  { name: 'Utility, Power & Fuel', amount: 62000, color: '#8b5cf6', pct: 14 },
  { name: 'Office, Tech & Admin', amount: 44000, color: '#ec4899', pct: 10 },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const ExpenseDonutChart = () => {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const totalExpense = expenseCategories.reduce((acc, c) => acc + c.amount, 0)

  const size = 160
  const strokeWidth = 20
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  let accumulatedPercent = 0

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Procurement & Expenses
          </h3>
          <p className="text-xs text-slate-500">Categorical cost allocation this month</p>
        </div>
        <div className="text-right">
          <span className="text-[11px] text-slate-400 font-medium block">Total Spend</span>
          <span className="text-sm sm:text-base font-bold text-slate-900">
            {formatINR(totalExpense)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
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
              {expenseCategories.map((item, i) => {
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
                {hoveredIdx !== null ? expenseCategories[hoveredIdx].name.split(' ')[0] : 'Total'}
              </span>
              <span className="text-sm font-bold text-slate-900">
                {hoveredIdx !== null ? `${expenseCategories[hoveredIdx].pct}%` : '100%'}
              </span>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="space-y-2">
          {expenseCategories.map((item, idx) => {
            const isHovered = hoveredIdx === idx
            return (
              <div
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between p-1.5 px-2.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  isHovered ? 'bg-slate-100 font-semibold' : 'hover:bg-slate-50'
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
    </div>
  )
}

export default ExpenseDonutChart
