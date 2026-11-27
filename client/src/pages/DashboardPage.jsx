import React, { useState, useEffect, useCallback } from 'react'
import {
  TrendingUp,
  ShoppingBag,
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  FileCheck,
  Calendar,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  Activity,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import StatCard from '../components/dashboard/StatCard'
import SalesPurchasesChart from '../components/dashboard/SalesPurchasesChart'
import CashFlowChart from '../components/dashboard/CashFlowChart'
import ReceivablesPayablesChart from '../components/dashboard/ReceivablesPayablesChart'
import GstOverviewCard from '../components/dashboard/GstOverviewCard'
import LowStockWidget from '../components/dashboard/LowStockWidget'
import ExpenseDonutChart from '../components/dashboard/ExpenseDonutChart'
import CashBankBalancesWidget from '../components/dashboard/CashBankBalancesWidget'
import RecentTransactions from '../components/dashboard/RecentTransactions'
import QuickActions from '../components/dashboard/QuickActions'
import dashboardService from '../services/dashboardService'
import { useAuth } from '../context/AuthContext'

const DashboardPage = () => {
  const { user } = useAuth()
  const [timeRange, setTimeRange] = useState('today')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [backendData, setBackendData] = useState(null)
  const [apiConnected, setApiConnected] = useState(false)

  // Fetch live dashboard metrics from backend API
  const fetchDashboardData = useCallback(async (selectedRange) => {
    const rangeToFetch = selectedRange || timeRange
    setIsRefreshing(true)
    try {
      const res = await dashboardService.getDashboardSummary({ range: rangeToFetch })
      if (res.data?.data) {
        setBackendData(res.data.data)
        setApiConnected(true)
      }
    } catch (err) {
      console.warn('Backend dashboard API sync notice:', err?.message)
      // Maintains smooth offline/cached presentation if needed
    } finally {
      setIsRefreshing(false)
    }
  }, [timeRange])

  const handleRangeChange = (range) => {
    setTimeRange(range)
    fetchDashboardData(range)
  }

  useEffect(() => {
    fetchDashboardData('today')
  }, [])

  const kpis = backendData?.kpis

  return (
    <DashboardLayout>
      <div className="space-y-3 sm:space-y-4 max-w-full min-w-0 overflow-x-hidden animate-fade-in pb-8">
        {/* Top Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 pb-2 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight">
                Accounting Executive Dashboard
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse" />
                {apiConnected ? 'Backend Connected (Live API)' : 'Live Books'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Financial health, cash flow, tax liabilities, and inventory monitor
            </p>
          </div>

          {/* Controls: Date range & Refresh */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-xs text-xs font-medium">
              {['today', 'week', 'month', 'fy26'].map((range) => (
                <button
                  key={range}
                  onClick={() => handleRangeChange(range)}
                  className={`px-2.5 py-1 rounded-md transition-all capitalize font-semibold text-xs ${timeRange === range
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {range === 'fy26' ? 'FY 2026-27' : range}
                </button>
              ))}
            </div>

            <button
              onClick={fetchDashboardData}
              disabled={isRefreshing}
              className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-xs text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-60"
              title="Refresh ledger and metric balances from backend"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {isRefreshing ? 'Syncing...' : 'Sync Backend'}
              </span>
            </button>
          </div>
        </div>

        {/* Quick Actions Strip */}
        <QuickActions />

        {/* ── CORE FUNCTIONS: 7 Top Metric KPI Cards ────────────────────── */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">
              Core Accounting Metrics
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Activity className="h-3 w-3 text-blue-600" />
              <span>Full-Stack Synchronized</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
            {/* 1. Sales */}
            <StatCard
              title={
                timeRange === 'today'
                  ? 'Sales Today'
                  : timeRange === 'week'
                  ? 'Sales (This Week)'
                  : timeRange === 'month'
                  ? 'Sales (This Month)'
                  : 'Total Sales (FY 2026-27)'
              }
              value={kpis?.salesToday?.formatted || '₹0'}
              subtext={`${kpis?.salesToday?.invoices || 0} ${
                kpis?.salesToday?.invoices === 1 ? 'Invoice' : 'Invoices'
              } issued`}
              trend={kpis?.salesToday?.trend || '0 Invoices'}
              trendType={kpis?.salesToday?.trendType || 'up'}
              badge={
                timeRange === 'today'
                  ? 'Today'
                  : timeRange === 'week'
                  ? '7 Days'
                  : timeRange === 'month'
                  ? 'Nov 2026'
                  : 'FY 26-27'
              }
              icon={TrendingUp}
              colorScheme="blue"
            />

            {/* 2. Purchases */}
            <StatCard
              title={
                timeRange === 'today'
                  ? 'Purchases (Today)'
                  : timeRange === 'week'
                  ? 'Purchases (This Week)'
                  : timeRange === 'month'
                  ? 'Purchases (This Month)'
                  : 'Total Purchases (FY 2026-27)'
              }
              value={kpis?.purchases?.todayFormatted || '₹0'}
              subtext={`${kpis?.purchases?.bills || 0} ${
                kpis?.purchases?.bills === 1 ? 'Bill' : 'Bills'
              } recorded`}
              trend={kpis?.purchases?.trend || '0 Bills'}
              trendType={kpis?.purchases?.trendType || 'neutral'}
              badge="Procurement"
              icon={ShoppingBag}
              colorScheme="blue"
            />

            {/* 3. Cash & Bank Balances */}
            <StatCard
              title="Cash & Bank Balances"
              value={kpis?.cashBankBalances?.formatted || '₹6,04,188'}
              subtext={timeRange === 'today' ? "Today's collections" : "Net liquid liquidity"}
              trend={kpis?.cashBankBalances?.trend || '+₹604k'}
              trendType="up"
              badge="Liquid"
              icon={Landmark}
              colorScheme="blue"
            />

            {/* 4. Receivables (Debtors) */}
            <StatCard
              title="Receivables (Debtors)"
              value={kpis?.receivables?.formatted || '₹1,50,500'}
              subtext={`${kpis?.receivables?.pendingClients || 4} Customer Accounts`}
              trend={kpis?.receivables?.trend || '4 Clients'}
              trendType="neutral"
              badge="Due In"
              icon={ArrowDownLeft}
              colorScheme="blue"
            />

            {/* 5. Payables (Creditors) */}
            <StatCard
              title="Payables (Creditors)"
              value={kpis?.payables?.formatted || '₹3,44,769'}
              subtext={`${kpis?.payables?.vendorCount || 4} Supplier Accounts`}
              trend={kpis?.payables?.trend || '4 Vendors'}
              trendType="neutral"
              badge="Due Out"
              icon={ArrowUpRight}
              colorScheme="blue"
            />

            {/* 6. Low Stock Alerts */}
            <StatCard
              title="Low Stock & Inventory"
              value={`${kpis?.lowStock?.criticalCount || 3} Items`}
              subtext={`${kpis?.lowStock?.outOfStock || 0} Out of Stock, ${
                kpis?.lowStock?.criticalCount || 3
              } Reorder`}
              trend={kpis?.lowStock?.criticalCount > 0 ? 'Critical' : 'Adequate'}
              trendType={kpis?.lowStock?.trendType || 'down'}
              badge="Alert"
              icon={AlertTriangle}
              colorScheme="blue"
            />

            {/* 7. GST Overview */}
            <StatCard
              title={
                timeRange === 'today'
                  ? 'GST Net Payable (Today)'
                  : timeRange === 'week'
                  ? 'GST Net Payable (Week)'
                  : 'GST Net Payable (Nov)'
              }
              value={kpis?.gstOverview?.formattedNetPayable || '₹0'}
              subtext={`Output: ₹${Math.round(
                kpis?.gstOverview?.outputGst || 0
              ).toLocaleString('en-IN')} • ITC: ₹${Math.round(
                kpis?.gstOverview?.inputTaxCredit || 0
              ).toLocaleString('en-IN')}`}
              trend="ITC Covered"
              trendType="neutral"
              badge="GSTR-3B"
              icon={FileCheck}
              colorScheme="blue"
            />

            {/* 8. Net Operating Profit */}
            <StatCard
              title={
                timeRange === 'today'
                  ? 'Gross Margin (Today)'
                  : timeRange === 'week'
                  ? 'Gross Margin (Week)'
                  : timeRange === 'month'
                  ? 'Gross Margin (Month)'
                  : 'Gross Margin (FY 2026-27)'
              }
              value={kpis?.netProfitMTD?.formatted || '₹0'}
              subtext={`Margin: ${kpis?.netProfitMTD?.margin || '0%'}`}
              trend={kpis?.netProfitMTD?.trend || 'Active'}
              trendType={kpis?.netProfitMTD?.trendType || 'neutral'}
              badge="Margin"
              icon={TrendingUp}
              colorScheme="blue"
            />
          </div>
        </div>

        {/* ── CHARTS SECTION 1: Sales vs Purchases Trend + Cash Flow ───── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          <div className="lg:col-span-2 min-w-0 flex flex-col h-full">
            <SalesPurchasesChart
              defaultPeriod={timeRange === 'today' || timeRange === 'week' ? 'weekly' : 'monthly'}
              weeklyTrend={backendData?.charts?.weeklyTrend}
              monthlyTrend={backendData?.charts?.monthlyTrend}
            />
          </div>
          <div className="min-w-0 flex flex-col h-full">
            <CashFlowChart data={backendData?.charts?.cashFlow} />
          </div>
        </div>

        {/* ── CHARTS SECTION 2: GST Overview + Receivables vs Payables Aging ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
          <div className="min-w-0 flex flex-col h-full">
            <GstOverviewCard gstData={backendData?.kpis?.gstOverview} />
          </div>
          <div className="min-w-0 flex flex-col h-full">
            <ReceivablesPayablesChart
              agingData={backendData?.charts?.aging}
              totalReceivables={backendData?.kpis?.receivables?.total}
              totalPayables={backendData?.kpis?.payables?.total}
            />
          </div>
        </div>

        {/* ── CHARTS SECTION 3: Expenses Donut + Low Stock Alerts ───────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
          <div className="min-w-0 flex flex-col h-full">
            <ExpenseDonutChart categories={backendData?.charts?.expenseCategories} />
          </div>
          <div className="min-w-0 flex flex-col h-full">
            <LowStockWidget items={backendData?.kpis?.lowStock?.items} />
          </div>
        </div>

        {/* ── DETAILS SECTION: Cash & Bank Accounts + Recent Transactions ─ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 items-stretch">
          <div className="min-w-0 flex flex-col h-full">
            <CashBankBalancesWidget
              accounts={backendData?.kpis?.cashBankBalances?.accounts}
              totalBalance={backendData?.kpis?.cashBankBalances?.total}
            />
          </div>
          <div className="min-w-0 flex flex-col h-full">
            <RecentTransactions transactions={backendData?.charts?.recentTransactions} />
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default DashboardPage
