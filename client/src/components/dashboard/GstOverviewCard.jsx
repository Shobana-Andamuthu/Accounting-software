import React, { useState } from 'react'
import { FileCheck, ShieldCheck, CheckCircle2 } from 'lucide-react'

const gstBreakdown = [
  { type: 'CGST (Central Tax)', amount: 15420, rate: '9%', color: '#1d4ed8', pct: 40 },
  { type: 'SGST (State Tax)', amount: 15420, rate: '9%', color: '#2563eb', pct: 40 },
  { type: 'IGST (Inter-State Tax)', amount: 7580, rate: '18%', color: '#60a5fa', pct: 20 },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const GstOverviewCard = ({ gstData }) => {
  const [activeTab, setActiveTab] = useState('summary')

  const outputGst = gstData?.outputGst !== undefined ? gstData.outputGst : 11994
  const inputTaxCredit = gstData?.inputTaxCredit !== undefined ? gstData.inputTaxCredit : 14699
  const netGstPayable = gstData?.netPayable !== undefined ? gstData.netPayable : Math.max(0, outputGst - inputTaxCredit)
  const displayBreakdown = gstData?.breakdown && gstData.breakdown.length > 0 ? gstData.breakdown : gstBreakdown

  // SVG Donut calculation
  const size = 160
  const strokeWidth = 18
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius

  let accumulatedPercent = 0

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <FileCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              GST Tax Overview
            </h3>
            <p className="text-xs text-slate-500 truncate">GSTR-1 & GSTR-3B (Nov 2026)</p>
          </div>
        </div>

        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap flex-shrink-0">
          GSTIN Active
        </span>
      </div>

      {/* Main Metric Spotlight */}
      <div className="p-4 rounded-xl bg-gradient-to-br from-blue-900 via-navy-900 to-slate-950 text-white mb-5 shadow-sm">
        <div className="flex items-center justify-between text-xs text-blue-200 mb-1">
          <span>Net GST Payable (Cash Ledger)</span>
          <span className="flex items-center gap-1 text-blue-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Due 20th Dec
          </span>
        </div>
        <div className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {formatINR(netGstPayable)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs pt-3 border-t border-blue-800/60">
          <div>
            <span className="text-blue-300/80 block text-[11px]">Output GST (Sales)</span>
            <span className="font-bold text-white text-sm">{formatINR(outputGst)}</span>
          </div>
          <div>
            <span className="text-blue-300/80 block text-[11px]">Input Tax Credit (ITC)</span>
            <span className="font-bold text-blue-200 text-sm">{formatINR(inputTaxCredit)}</span>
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
              {displayBreakdown.map((item, i) => {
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
          {displayBreakdown.map((item, idx) => (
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
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-1.5 text-blue-700 font-medium">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>GSTR-1 Prepared</span>
        </div>
        <span className="text-slate-400">ITC Matched with 2B</span>
      </div>
    </div>
  )
}

export default GstOverviewCard
