import React, { useState } from 'react'
import { FileCheck, ShieldCheck, CheckCircle2 } from 'lucide-react'

const gstBreakdown = [
  { type: 'CGST (Central Tax)', amount: 15420, rate: '9%', color: '#0d9488', pct: 40 },
  { type: 'SGST (State Tax)', amount: 15420, rate: '9%', color: '#14b8a6', pct: 40 },
  { type: 'IGST (Inter-State Tax)', amount: 7580, rate: '18%', color: '#2dd4bf', pct: 20 },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const GstOverviewCard = () => {
  const [activeTab, setActiveTab] = useState('summary')

  const outputGst = 88250 // Tax collected on sales
  const inputTaxCredit = 51800 // Tax paid on purchases
  const netGstPayable = outputGst - inputTaxCredit // Net payable

  // SVG Donut calculation
  const size = 160
  const strokeWidth = 18
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  let accumulatedPercent = 0

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
            <FileCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              GST Tax Overview
            </h3>
            <p className="text-xs text-slate-500">GSTR-1 & GSTR-3B (Nov 2026)</p>
          </div>
        </div>

        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
          GSTIN Active
        </span>
      </div>

      {/* Main Metric Spotlight */}
      <div className="p-4 rounded-xl bg-gradient-to-br from-teal-900 to-navy-950 text-white mb-5 shadow-sm">
        <div className="flex items-center justify-between text-xs text-teal-200 mb-1">
          <span>Net GST Payable (Cash Ledger)</span>
          <span className="flex items-center gap-1 text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Due 20th Dec
          </span>
        </div>
        <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {formatINR(netGstPayable)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs pt-3 border-t border-teal-800/60">
          <div>
            <span className="text-teal-300/80 block text-[11px]">Output GST (Sales)</span>
            <span className="font-bold text-white text-sm">{formatINR(outputGst)}</span>
          </div>
          <div>
            <span className="text-teal-300/80 block text-[11px]">Input Tax Credit (ITC)</span>
            <span className="font-bold text-teal-300 text-sm">{formatINR(inputTaxCredit)}</span>
          </div>
        </div>
      </div>

      {/* Donut Chart + Tax Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        {/* SVG Donut */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative">
            <svg width={size} height={size} className="transform -rotate-90">
              {/* Background circle */}
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke="#f1f5f9"
                strokeWidth={strokeWidth}
              />
              {/* Segments */}
              {gstBreakdown.map((item, i) => {
                const strokeDashoffset = circumference - (circumference * item.pct) / 100
                const rotation = (accumulatedPercent / 100) * 360
                accumulatedPercent += item.pct

                return (
                  <circle
                    key={i}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke={item.color}
                    strokeWidth={strokeWidth}
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
                    className="transition-all duration-300"
                  />
                )
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] text-slate-400 font-medium">Net Tax</span>
              <span className="text-sm font-bold text-slate-800">100%</span>
            </div>
          </div>
        </div>

        {/* Breakdown List */}
        <div className="space-y-2.5">
          {gstBreakdown.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <div>
                  <span className="font-semibold text-slate-800 block">{item.type}</span>
                  <span className="text-[10px] text-slate-400">Standard Rate ({item.rate})</span>
                </div>
              </div>
              <span className="font-bold text-slate-900">{formatINR(item.amount)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Return Filing Status */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-1.5 text-emerald-600 font-medium">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>GSTR-1 Prepared</span>
        </div>
        <span className="text-slate-400">ITC Matched with 2B</span>
      </div>
    </div>
  )
}

export default GstOverviewCard
