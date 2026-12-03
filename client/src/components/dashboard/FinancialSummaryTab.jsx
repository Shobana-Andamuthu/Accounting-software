import React, { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  ShieldAlert,
  MapPin,
} from 'lucide-react'
import { MonthlyBalanceChart, DonutBreakdownChart } from './DashboardCharts'

const formatINR = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)

const formatCompact = (val) => {
  const num = Number(val) || 0
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(1)}Cr`
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)}k`
  return `₹${num}`
}

const riskStyle = {
  critical: 'bg-navy-800 text-white border-navy-800',
  watch: 'bg-navy-100 text-navy-900 border-navy-200',
  uncapped: 'bg-navy-50 text-navy-800 border-navy-200',
  normal: 'bg-slate-100 text-slate-700 border-slate-200',
}

const riskLabel = {
  critical: 'Limit Exceeded',
  watch: 'Near Limit',
  uncapped: 'No Credit Cap',
  normal: 'Healthy',
}

const FinancialSummaryTab = ({ data, balanceFilter, onBalanceFilterChange }) => {
  const [chartView, setChartView] = useState('mix')

  const totals = data?.totals || {}
  const monthlyTrend = data?.monthlyTrend || []
  const stateBreakdown = data?.stateBreakdown || []
  const topExposures = data?.topExposures || []

  const maxStateTotal = Math.max(
    1,
    ...stateBreakdown.map((s) => (s.receivable || 0) + (s.payable || 0))
  )

  const unusedCredit = Math.max(0, (totals.totalCreditLimit || 0) - (totals.activeReceivable || 0))

  const donutSegments =
    chartView === 'mix'
      ? [
          {
            label: 'Total Receivable (Dr)',
            value: totals.totalReceivable ?? 0,
            displayValue: formatCompact(totals.totalReceivable ?? 0),
            color: '#2535b0',
          },
          {
            label: 'Total Payable (Cr)',
            value: totals.totalPayable ?? 0,
            displayValue: formatCompact(totals.totalPayable ?? 0),
            color: '#94a3b8',
          },
        ]
      : [
          {
            label: 'Credit Utilized',
            value: totals.activeReceivable ?? 0,
            displayValue: formatCompact(totals.activeReceivable ?? 0),
            color: '#2535b0',
          },
          {
            label: 'Remaining Credit',
            value: unusedCredit,
            displayValue: formatCompact(unusedCredit),
            color: '#cbd5e1',
          },
        ]

  const summaryCards = [
    {
      label: 'Total Receivable (Dr)',
      value: formatINR(totals.totalReceivable),
      sub: `${totals.receivableCount ?? 0} account(s) · Active ${formatINR(totals.activeReceivable)}`,
      icon: ArrowDownLeft,
    },
    {
      label: 'Total Payable (Cr)',
      value: formatINR(totals.totalPayable),
      sub: `${totals.payableCount ?? 0} account(s) · Active ${formatINR(totals.activePayable)}`,
      icon: ArrowUpRight,
    },
    {
      label: 'Net Balance Position',
      value: formatINR(Math.abs(totals.netBalance || 0)),
      sub:
        totals.netDirection === 'receivable'
          ? 'Net Receivable surplus'
          : totals.netDirection === 'payable'
          ? 'Net Payable liability'
          : 'Balanced position',
      icon: Scale,
    },
    {
      label: 'Credit Limit Utilization',
      value: `${totals.creditUtilizationPct ?? 0}%`,
      sub: `Cap ${formatINR(totals.totalCreditLimit)} · Avg ${formatINR(totals.avgCustomerBalance)}`,
      icon: ShieldAlert,
    },
  ]

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Filter Header */}
      <div className="card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900">
            Receivable, Payable & Credit Summary
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live balances calculated from {totals.customerCount ?? 0} customer ledger profile(s)
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All Balances' },
            { id: 'receivable', label: 'Receivables' },
            { id: 'payable', label: 'Payables' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onBalanceFilterChange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex-1 sm:flex-initial ${
                balanceFilter === opt.id
                  ? 'bg-navy-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 min-[410px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {summaryCards.map(({ label, value, sub, icon: Icon }) => (
          <div key={label} className="card p-3.5 sm:p-5 flex flex-col gap-2.5 min-w-0">
            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-navy-50 text-navy-800 border border-navy-100">
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-xl xl:text-2xl font-bold text-slate-900 tabular-nums break-words">
                {value}
              </p>
              <p className="text-xs sm:text-sm font-medium text-slate-700 mt-0.5">{label}</p>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 break-words">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Visual Charts Row: Donut Chart + 6-Month Bar/Line Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        <DonutBreakdownChart
          title={chartView === 'mix' ? 'Receivable vs Payable Split' : 'Credit Limit Utilization'}
          subtitle={
            chartView === 'mix'
              ? 'Proportion of debit & credit opening balances'
              : `Total credit cap ${formatINR(totals.totalCreditLimit)}`
          }
          centerValue={
            chartView === 'mix'
              ? formatCompact(Math.abs(totals.netBalance || 0))
              : `${totals.creditUtilizationPct ?? 0}%`
          }
          centerLabel={chartView === 'mix' ? 'Net Balance' : 'Credit Used'}
          segments={donutSegments}
          headerAction={
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg flex-shrink-0">
              <button
                type="button"
                onClick={() => setChartView('mix')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  chartView === 'mix'
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mix
              </button>
              <button
                type="button"
                onClick={() => setChartView('credit')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  chartView === 'credit'
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Credit
              </button>
            </div>
          }
        />

        <MonthlyBalanceChart
          data={monthlyTrend}
          title="6-Month Balance & Trend Chart"
          subtitle="Monthly Receivable vs Payable bars with Net trend line"
        />
      </div>

      {/* Top Customer Exposure */}
      <div className="card p-4 sm:p-5 min-w-0">
        <h4 className="text-sm sm:text-base font-semibold text-slate-900 mb-3.5">
          Top Customer Balances & Credit Risk
        </h4>

        {topExposures.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 py-4 text-center bg-slate-50 rounded-xl">
            No customer balances match the selected filter.
          </p>
        ) : (
          <>
            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {topExposures.map((c) => (
                <div
                  key={c._id}
                  className="rounded-xl border border-slate-200 p-3 bg-slate-50/60 space-y-2 min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                      <p className="text-xs text-slate-500 truncate">{c.state}</p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${
                        riskStyle[c.risk] || riskStyle.normal
                      }`}
                    >
                      {riskLabel[c.risk] || 'Healthy'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-200/70">
                    <div>
                      <span className="text-slate-500 block">Balance</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(c.openingBalance)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 block">Credit Limit</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {c.creditLimit > 0 ? formatINR(c.creditLimit) : 'Not Set'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 pr-3">Customer</th>
                    <th className="py-2.5 px-3">State</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3 text-right">Credit Limit</th>
                    <th className="py-2.5 px-3 text-right">Used</th>
                    <th className="py-2.5 pl-3 text-right">Risk Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {topExposures.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{c.state}</td>
                      <td className="py-2.5 px-3 capitalize text-slate-600">{c.balanceType}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatINR(c.openingBalance)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-600">
                        {c.creditLimit > 0 ? formatINR(c.creditLimit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                        {c.utilizationPct !== null ? `${c.utilizationPct}%` : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <span
                          className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full border ${
                            riskStyle[c.risk] || riskStyle.normal
                          }`}
                        >
                          {riskLabel[c.risk] || 'Healthy'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* State-wise Geographic Distribution with Comparison Bar */}
      {stateBreakdown.length > 0 && (
        <div className="card p-4 sm:p-5 min-w-0">
          <div className="flex items-center gap-2 mb-3.5">
            <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-navy-800 flex-shrink-0" />
            <h4 className="text-sm sm:text-base font-semibold text-slate-900">
              State-wise Financial Distribution
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {stateBreakdown.map((st) => {
              const stTotal = (st.receivable || 0) + (st.payable || 0)
              const barPct = stTotal > 0 ? Math.max(5, Math.round((stTotal / maxStateTotal) * 100)) : 0
              return (
                <div
                  key={st.state}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{st.state}</span>
                    <span className="text-[11px] font-medium text-slate-500 flex-shrink-0">
                      {st.customers} cust.
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-navy-800 rounded-full transition-all duration-300"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-navy-800 font-semibold tabular-nums">
                      Rec: {formatINR(st.receivable)}
                    </span>
                    <span className="text-slate-600 font-medium tabular-nums">
                      Pay: {formatINR(st.payable)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export default FinancialSummaryTab
