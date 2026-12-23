import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  IndianRupee,
  TrendingUp,
  BellRing,
  CheckCircle2,
  Circle,
  ArrowRight,
  Shield,
  Zap,
  Clock,
  FileCheck2,
  AlertTriangle,
} from 'lucide-react'
import RoleBadge from '../common/RoleBadge'
import { getInitials } from '../../utils/helpers'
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

const roleWelcome = {
  super_admin: {
    icon: Shield,
    message: 'You have full system access across users, customers, financials, and alerts.',
  },
  admin: {
    icon: Zap,
    message: 'Manage your team, monitor receivables/payables, and resolve business alerts.',
  },
  accountant: {
    icon: TrendingUp,
    message: 'Track customer balances, credit exposure, GSTIN compliance, and financial summaries.',
  },
  staff: {
    icon: Clock,
    message: 'View customer records, monitor alerts, and keep operational entries updated.',
  },
}

const severityPill = {
  critical: 'bg-navy-800 text-white border-navy-800',
  warning: 'bg-navy-100 text-navy-900 border-navy-200',
  info: 'bg-slate-100 text-slate-700 border-slate-200',
}

const OverviewTab = ({ data, user, onSwitchTab }) => {
  const [donutMode, setDonutMode] = useState('balances')

  const displayName = user?.name || user?.fullName || 'User'
  const initials = getInitials(displayName)
  const role = user?.role || 'staff'
  const welcome = roleWelcome[role] || roleWelcome.staff
  const WelcomeIcon = welcome.icon

  const kpis = data?.kpis || {}
  const recentCustomers = data?.recentCustomers || []
  const topAlerts = data?.topAlerts || []
  const checklist = data?.checklist || []
  const usersByRole = data?.usersByRole || {}
  const monthlyTrend = data?.monthlyTrend || []

  const completedSteps = checklist.filter((c) => c.completed).length

  const kpiCards = [
    {
      label: 'Total Customers',
      value: String(kpis.totalCustomers ?? 0),
      sub: `${kpis.activeCustomers ?? 0} active · ${kpis.periodNewCustomers ?? 0} in range`,
      icon: Users,
      action: null,
    },
    {
      label: 'Net Balance Position',
      value: formatINR(kpis.netPosition ?? 0),
      sub: `Rec ${formatINR(kpis.totalReceivable ?? 0)} · Pay ${formatINR(kpis.totalPayable ?? 0)}`,
      icon: IndianRupee,
      action: () => onSwitchTab('financial'),
    },
    {
      label: 'GSTIN Compliance',
      value: `${kpis.gstComplianceRate ?? 0}%`,
      sub: `${kpis.gstRegistered ?? 0} of ${kpis.totalCustomers ?? 0} customers with GSTIN`,
      icon: FileCheck2,
      action: null,
    },
    {
      label: 'Active Alerts',
      value: String(kpis.activeAlertCount ?? 0),
      sub: `${kpis.criticalAlertCount ?? 0} critical · ${kpis.warningAlertCount ?? 0} warning`,
      icon: BellRing,
      action: () => onSwitchTab('alerts'),
    },
  ]

  const unusedCredit = Math.max(0, (kpis.totalCreditLimit ?? 0) - (kpis.totalReceivable ?? 0))
  const unregGst = Math.max(0, (kpis.totalCustomers ?? 0) - (kpis.gstRegistered ?? 0))

  const donutSegments =
    donutMode === 'balances'
      ? [
          {
            label: 'Receivable (Dr)',
            value: kpis.totalReceivable ?? 0,
            displayValue: formatCompact(kpis.totalReceivable ?? 0),
            color: '#2535b0',
          },
          {
            label: 'Payable (Cr)',
            value: kpis.totalPayable ?? 0,
            displayValue: formatCompact(kpis.totalPayable ?? 0),
            color: '#7a94fb',
          },
          {
            label: 'Available Credit',
            value: unusedCredit,
            displayValue: formatCompact(unusedCredit),
            color: '#cbd5e1',
          },
        ]
      : [
          {
            label: 'GST Registered',
            value: kpis.gstRegistered ?? 0,
            displayValue: `${kpis.gstRegistered ?? 0}`,
            color: '#2535b0',
          },
          {
            label: 'Missing GSTIN',
            value: unregGst,
            displayValue: `${unregGst}`,
            color: '#94a3b8',
          },
          {
            label: 'Inactive Accounts',
            value: kpis.inactiveCustomers ?? 0,
            displayValue: `${kpis.inactiveCustomers ?? 0}`,
            color: '#cbd5e1',
          },
        ]

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Unified Navy Welcome Hero */}
      <div className="rounded-2xl bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950 p-4 sm:p-6 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute top-0 right-0 w-56 h-56 rounded-full bg-white blur-3xl -translate-y-1/2 translate-x-1/2" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-white/15 flex items-center justify-center flex-shrink-0">
              <span className="text-lg sm:text-xl font-bold">{initials}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-2xl font-bold truncate">
                  Welcome back, {displayName.split(' ')[0]}!
                </h2>
                <RoleBadge role={role} />
              </div>
              <p className="text-white/80 text-xs sm:text-sm leading-relaxed mt-1">
                {welcome.message}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-xl px-3 py-2 w-full sm:w-auto max-w-full min-w-0">
            <WelcomeIcon className="h-4 w-4 text-white/90 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-medium truncate">{user?.email}</span>
          </div>
        </div>
      </div>

      {/* Live Overview KPIs */}
      <div className="grid grid-cols-1 min-[410px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map(({ label, value, sub, icon: Icon, action }) => (
          <div
            key={label}
            onClick={action || undefined}
            role={action ? 'button' : undefined}
            tabIndex={action ? 0 : undefined}
            onKeyDown={
              action
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') action()
                  }
                : undefined
            }
            className={`card p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 min-w-0 ${
              action ? 'cursor-pointer hover:border-navy-400 hover:shadow-md transition-all' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-navy-50 text-navy-800 border border-navy-100">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              {action && <ArrowRight className="h-4 w-4 text-navy-600 flex-shrink-0" />}
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-xl xl:text-2xl font-bold text-slate-900 tabular-nums break-words">
                {value}
              </p>
              <p className="text-xs sm:text-sm font-medium text-slate-700 mt-0.5 truncate">{label}</p>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 line-clamp-2">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Visual Dashboard Charts Row (Bar+Trend Chart & Donut Chart) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        <MonthlyBalanceChart
          data={monthlyTrend}
          title="Receivables vs Payables Trend"
          subtitle="6-month balance activity (tap or hover a month)"
        />

        <DonutBreakdownChart
          title={donutMode === 'balances' ? 'Credit & Balance Distribution' : 'Customer GST & Status Mix'}
          subtitle={
            donutMode === 'balances'
              ? 'Exposure vs available credit capacity'
              : 'GSTIN registration & account coverage'
          }
          centerValue={
            donutMode === 'balances'
              ? formatCompact(kpis.netPosition ?? 0)
              : `${kpis.gstComplianceRate ?? 0}%`
          }
          centerLabel={donutMode === 'balances' ? 'Net Balance' : 'GST Ready'}
          segments={donutSegments}
          headerAction={
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg flex-shrink-0">
              <button
                type="button"
                onClick={() => setDonutMode('balances')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  donutMode === 'balances'
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Balances
              </button>
              <button
                type="button"
                onClick={() => setDonutMode('gst')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  donutMode === 'gst'
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                GST Mix
              </button>
            </div>
          }
        />
      </div>

      {/* Middle Analytical Row: Priority Alerts + Setup & Team Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
        {/* Priority Alerts Preview */}
        <div className="card p-4 sm:p-5 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5 text-navy-800 flex-shrink-0" />
                <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                  Priority Business Alerts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSwitchTab('alerts')}
                className="text-xs font-semibold text-navy-800 hover:text-navy-900 flex items-center gap-1 flex-shrink-0"
              >
                Manage All <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {topAlerts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:text-sm text-slate-700 flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-navy-800 flex-shrink-0" />
                <span>No active alerts right now. All monitored accounts look healthy.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {topAlerts.map((alert) => (
                  <div
                    key={alert.alertKey}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-1.5 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border uppercase ${
                          severityPill[alert.severity] || severityPill.info
                        }`}
                      >
                        {alert.severity}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">{alert.category}</span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 break-words">
                      {alert.title}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed break-words">
                      {alert.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Setup Health & Team Distribution */}
        <div className="card p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              Workspace Health & Team
            </h3>
            <span className="text-xs font-semibold text-navy-800 bg-navy-50 border border-navy-200 px-2.5 py-0.5 rounded-full flex-shrink-0">
              {completedSteps}/{checklist.length} Ready
            </span>
          </div>

          <div className="space-y-2">
            {checklist.map((item) => (
              <Link
                key={item.id}
                to={item.actionPath}
                className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-colors min-w-0"
              >
                {item.completed ? (
                  <CheckCircle2 className="h-4 w-4 text-navy-800 flex-shrink-0 mt-0.5" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300 flex-shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-medium text-slate-800">{item.label}</p>
                  <p className="text-[11px] sm:text-xs text-slate-500 break-words">{item.detail}</p>
                </div>
              </Link>
            ))}
          </div>

          {/* Team Role Breakdown */}
          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-600 mb-2">
              Team Accounts ({kpis.activeUsers ?? 0} Active / {kpis.totalUsers ?? 0} Total)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'super_admin', label: 'Super Admin' },
                { key: 'admin', label: 'Admin' },
                { key: 'accountant', label: 'Accountant' },
                { key: 'staff', label: 'Staff' },
              ].map((r) => (
                <div key={r.key} className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-center min-w-0">
                  <p className="text-sm sm:text-base font-bold text-navy-900">{usersByRole[r.key] ?? 0}</p>
                  <p className="text-[11px] text-slate-500 truncate">{r.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Budget & Costing Summary */}
      <div className="card p-4 sm:p-5 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            Budget &amp; Costing Summary
          </h3>
          <Link
            to="/budgeting?tab=analysis"
            className="text-xs font-semibold text-navy-800 hover:text-navy-900 flex items-center gap-1 flex-shrink-0"
          >
            Cost Analysis <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Approved Budget</p>
            <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 tabular-nums">
              {formatINR(data?.budgetSummary?.approvedBudget ?? 0)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Actual Cost</p>
            <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5 tabular-nums">
              {formatINR(data?.budgetSummary?.actualCost ?? 0)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Utilization %</p>
            <p className="text-sm sm:text-base font-bold text-navy-800 mt-0.5 tabular-nums">
              {data?.budgetSummary?.utilizationPct ?? 0}%
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Active / Over-Budget</p>
            <p className="text-sm sm:text-base font-bold text-rose-700 mt-0.5 tabular-nums">
              {data?.budgetSummary?.activeBudgetsCount ?? 0} ({data?.budgetSummary?.overBudgetCount ?? 0} alerts)
            </p>
          </div>
        </div>
      </div>

      {/* Fixed Assets Snapshot */}
      <div className="card p-4 sm:p-5 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            Fixed Assets Summary
          </h3>
          <Link
            to="/fixed-assets"
            className="text-xs font-semibold text-navy-800 hover:text-navy-900 flex items-center gap-1 flex-shrink-0"
          >
            Open Register <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Total Asset Cost</p>
            <p className="text-sm sm:text-base font-bold text-slate-900 mt-0.5 tabular-nums">
              {formatINR(data?.fixedAssetSummary?.totalAssetCost ?? 0)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Accumulated Depreciation</p>
            <p className="text-sm sm:text-base font-bold text-amber-700 mt-0.5 tabular-nums">
              {formatINR(data?.fixedAssetSummary?.accumulatedDepreciation ?? 0)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Net Book Value</p>
            <p className="text-sm sm:text-base font-bold text-emerald-700 mt-0.5 tabular-nums">
              {formatINR(data?.fixedAssetSummary?.currentNetBookValue ?? 0)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
            <p className="text-[11px] text-slate-500 truncate">Assets / Disposed</p>
            <p className="text-sm sm:text-base font-bold text-navy-900 mt-0.5 tabular-nums">
              {data?.fixedAssetSummary?.totalAssetsCount ?? 0} ({data?.fixedAssetSummary?.disposedAssets ?? 0} disposed)
            </p>
          </div>
        </div>
      </div>

      {/* Recent Customers Snapshot */}
      <div className="card p-4 sm:p-5 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            Recent Customers
          </h3>
          <Link
            to="/customers"
            className="text-xs font-semibold text-navy-800 hover:text-navy-900 flex items-center gap-1 flex-shrink-0"
          >
            Open Directory <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentCustomers.length === 0 ? (
          <div className="text-center py-6 text-xs sm:text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            No customers found yet.{' '}
            <Link to="/customers" className="text-navy-800 font-semibold underline">
              Add your first customer
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile Cards (< 768px) */}
            <div className="md:hidden space-y-2.5">
              {recentCustomers.map((c) => (
                <div
                  key={c._id}
                  className="rounded-xl border border-slate-200 p-3 bg-slate-50/50 space-y-1.5 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${
                        c.isActive ? 'bg-navy-50 text-navy-800 border border-navy-200' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="truncate">{c.city || c.state || c.phone}</span>
                    <span className="font-semibold text-slate-900 tabular-nums flex-shrink-0">
                      {formatINR(c.openingBalance)}{' '}
                      <span className="text-[10px] uppercase text-slate-500">
                        ({c.balanceType === 'payable' ? 'Pay' : 'Rec'})
                      </span>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Table (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Customer</th>
                    <th className="py-2.5 px-3">Location</th>
                    <th className="py-2.5 px-3">GSTIN</th>
                    <th className="py-2.5 px-3 text-right">Opening Balance</th>
                    <th className="py-2.5 px-3 text-right">Credit Limit</th>
                    <th className="py-2.5 pl-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentCustomers.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {[c.city, c.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600">
                        {c.gstin || <span className="text-slate-400">Unregistered</span>}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                        {formatINR(c.openingBalance)}
                        <span className="ml-1 text-[10px] uppercase text-slate-500">
                          {c.balanceType === 'payable' ? 'Cr' : 'Dr'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                        {c.creditLimit > 0 ? formatINR(c.creditLimit) : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <span
                          className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${
                            c.isActive ? 'bg-navy-50 text-navy-800 border border-navy-200' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {c.isActive ? 'Active' : 'Inactive'}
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
    </div>
  )
}

export default OverviewTab
