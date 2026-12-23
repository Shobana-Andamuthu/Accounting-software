import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BarChart2,
  Landmark,
  TrendingUp,
  ShoppingCart,
  RefreshCw,
  RotateCcw,
  Download,
  Printer,
  FileSpreadsheet,
  Search,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import reportsService from '../services/reportsService'
import { DualMetricBarChart, HorizontalComparisonList } from '../components/reports/ReportsCharts'
import FinancialReportsPanel from '../components/reports/FinancialReportsPanel'
import { SalesReportsPanel, PurchaseReportsPanel } from '../components/reports/CommercialReportsPanels'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const getCurrentFY = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  const sy = m >= 4 ? y : y - 1
  return `${sy}-${String((sy + 1) % 100).padStart(2, '0')}`
}

const TABS = [
  { id: 'overview', label: 'Analytics Overview', icon: BarChart2 },
  { id: 'financial', label: 'Financial Reports', icon: Landmark },
  { id: 'sales', label: 'Sales Reports', icon: TrendingUp },
  { id: 'purchase', label: 'Purchase Reports', icon: ShoppingCart },
]

const DATE_PRESETS = [
  { id: 'this_year', label: 'This Financial Year' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'this_quarter', label: 'This Quarter' },
  { id: 'prev_year', label: 'Previous FY' },
  { id: 'all_time', label: 'All Time' },
  { id: 'custom', label: 'Custom Range' },
]

const ReportsPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'overview'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const handleTabChange = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id })
  }

  const isFinanceAuthorized = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({ customers: [], suppliers: [], accounts: [], companies: [], costCentres: [] })
  const [finSubTab, setFinSubTab] = useState('profit-loss')

  // Reusable Filters
  const [preset, setPreset] = useState('this_year')
  const [financialYear, setFinancialYear] = useState(getCurrentFY())
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [customerId, setCustomerId] = useState('all')
  const [supplierId, setSupplierId] = useState('all')
  const [accountId, setAccountId] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [regPage, setRegPage] = useState(1)

  const [overviewData, setOverviewData] = useState(null)
  const [finData, setFinData] = useState(null)
  const [salesData, setSalesData] = useState(null)
  const [purchaseData, setPurchaseData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  useEffect(() => {
    reportsService
      .getLookups()
      .then((res) => setLookups(res.data?.data || {}))
      .catch(() => {})
  }, [])

  const buildFilterParams = useCallback(() => {
    const params = { preset, financialYear }
    if (preset === 'custom' && fromDate) params.fromDate = fromDate
    if (preset === 'custom' && toDate) params.toDate = toDate
    if (search.trim()) params.search = search.trim()
    return params
  }, [preset, financialYear, fromDate, toDate, search])

  const loadCurrentReport = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const base = buildFilterParams()
      if (activeTab === 'overview') {
        if (!isFinanceAuthorized) {
          const sRes = await reportsService.getSalesReports(base)
          setSalesData(sRes.data?.data || null)
          setOverviewData(null)
        } else {
          const res = await reportsService.getOverview(base)
          setOverviewData(res.data?.data || null)
        }
      } else if (activeTab === 'financial') {
        if (!isFinanceAuthorized) {
          setError('Financial statements require Accountant or Administrator permissions.')
          setFinData(null)
        } else if (finSubTab === 'profit-loss') {
          const res = await reportsService.getProfitAndLoss(base)
          setFinData(res.data?.data || null)
        } else if (finSubTab === 'balance-sheet') {
          const res = await reportsService.getBalanceSheet(base)
          setFinData(res.data?.data || null)
        } else if (finSubTab === 'cash-flow') {
          const res = await reportsService.getCashFlow(base)
          setFinData(res.data?.data || null)
        } else if (finSubTab === 'trial-balance') {
          const res = await reportsService.getTrialBalance(base)
          setFinData(res.data?.data || null)
        } else if (finSubTab === 'general-ledger') {
          const res = await reportsService.getGeneralLedger({ ...base, accountId })
          setFinData(res.data?.data || null)
        } else if (finSubTab === 'day-book') {
          const res = await reportsService.getDayBook({ ...base, status: statusFilter })
          setFinData(res.data?.data || null)
        } else {
          const res = await reportsService.getOtherFinancials(base)
          setFinData(res.data?.data || null)
        }
      } else if (activeTab === 'sales') {
        const res = await reportsService.getSalesReports({
          ...base,
          customerId,
          status: statusFilter,
          page: regPage,
        })
        setSalesData(res.data?.data || null)
      } else if (activeTab === 'purchase') {
        const res = await reportsService.getPurchaseReports({
          ...base,
          supplierId,
          status: statusFilter,
          page: regPage,
        })
        setPurchaseData(res.data?.data || null)
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to generate report.')
    } finally {
      setLoading(false)
    }
  }, [activeTab, finSubTab, buildFilterParams, isFinanceAuthorized, accountId, customerId, supplierId, statusFilter, regPage])

  useEffect(() => {
    loadCurrentReport()
  }, [loadCurrentReport])

  const handleResetFilters = () => {
    setPreset('this_year')
    setFinancialYear(getCurrentFY())
    setFromDate('')
    setToDate('')
    setCustomerId('all')
    setSupplierId('all')
    setAccountId('all')
    setStatusFilter('all')
    setSearch('')
    setRegPage(1)
  }

  const getExportReportType = () => {
    if (activeTab === 'sales') return 'sales-register'
    if (activeTab === 'purchase') return 'purchase-register'
    if (activeTab === 'financial') {
      if (['profit-loss', 'balance-sheet', 'cash-flow', 'trial-balance', 'general-ledger', 'day-book'].includes(finSubTab)) {
        return finSubTab
      }
    }
    return 'profit-loss'
  }

  const handleExport = async (format) => {
    setExporting(true)
    setError('')
    try {
      const base = buildFilterParams()
      const fname = await reportsService.downloadExport({
        reportType: getExportReportType(),
        format,
        ...base,
        accountId,
        customerId,
        supplierId,
        status: statusFilter,
      })
      setSuccess(`Exported ${fname}`)
    } catch (err) {
      setError(err?.response?.data?.message || 'Export failed (requires Accountant or Admin role).')
    } finally {
      setExporting(false)
    }
  }

  const ovKpis = overviewData?.kpis || {}

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Header & Export Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Reports &amp; Analytics
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Financial Statements, Sales &amp; Purchase Intelligence reconciled directly with MongoDB Ledgers
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button type="button" onClick={loadCurrentReport} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            {isFinanceAuthorized && (
              <>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport('excel')}
                  className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" /> Export Excel
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => handleExport('csv')}
                  className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </>
            )}
            <button type="button" onClick={() => window.print()} className="btn-primary text-xs py-2 px-3 inline-flex items-center gap-1.5">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
          </div>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Main 4 Tabs */}
        <div className="card p-1.5 flex flex-wrap items-center gap-1 print:hidden">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setRegPage(1)
                  handleTabChange(t.id)
                }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active ? 'bg-navy-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Reusable Smart Filter Bar */}
        <div className="card p-3 sm:p-4 space-y-2.5 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              value={preset}
              onChange={(e) => {
                setRegPage(1)
                setPreset(e.target.value)
              }}
              className="input-field py-2 text-xs sm:text-sm"
            >
              {DATE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>

            <input
              type="text"
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              placeholder="FY (e.g., 2026-27)"
              className="input-field py-2 text-xs sm:text-sm"
            />

            {preset === 'custom' && (
              <>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="input-field py-2 text-xs sm:text-sm" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="input-field py-2 text-xs sm:text-sm" />
              </>
            )}

            {activeTab === 'financial' && finSubTab === 'general-ledger' && (
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">Select Ledger Account</option>
                {(lookups.accounts || []).map((a) => (
                  <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
                ))}
              </select>
            )}

            {activeTab === 'sales' && (
              <select
                value={customerId}
                onChange={(e) => {
                  setRegPage(1)
                  setCustomerId(e.target.value)
                }}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="all">All Customers</option>
                {(lookups.customers || []).map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            )}

            {activeTab === 'purchase' && (
              <select
                value={supplierId}
                onChange={(e) => {
                  setRegPage(1)
                  setSupplierId(e.target.value)
                }}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="all">All Suppliers</option>
                {(lookups.suppliers || []).map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            )}

            {(activeTab === 'sales' || activeTab === 'purchase') && (
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setRegPage(1)
                    setSearch(e.target.value)
                  }}
                  placeholder="Search #, party..."
                  className="input-field pl-9 py-2 text-xs sm:text-sm"
                />
              </div>
            )}

            <div className="flex items-center">
              <button type="button" onClick={handleResetFilters} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
              </button>
            </div>
          </div>
        </div>

        {/* Active Tab View */}
        {loading ? (
          <div className="card py-14 flex items-center justify-center">
            <LoadingSpinner text="Aggregating MongoDB reports & ledger statements..." />
          </div>
        ) : activeTab === 'overview' ? (
          <div className="space-y-5">
            {!isFinanceAuthorized ? (
              <Alert type="info" message="Financial Overview requires Accountant or Administrator access. Use Sales Reports or Purchase Reports tabs." />
            ) : (
              <>
                {/* 8 KPI Cards across 2 compact responsive rows */}
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="card p-4"><p className="text-xs text-slate-500">Total Income</p><p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(ovKpis.totalIncome)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Total Expenses</p><p className="text-lg font-bold text-rose-700 mt-1 tabular-nums">{formatINR(ovKpis.totalExpenses)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Net Profit / Loss</p><p className={`text-lg font-bold mt-1 tabular-nums ${(ovKpis.netProfit || 0) >= 0 ? 'text-navy-800' : 'text-rose-700'}`}>{formatINR(ovKpis.netProfit)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Cash &amp; Bank Balance</p><p className="text-lg font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(ovKpis.cashAndBankBalance)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Net Sales</p><p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(ovKpis.totalSales)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Net Purchases</p><p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(ovKpis.totalPurchases)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Receivables</p><p className="text-lg font-bold text-amber-700 mt-1 tabular-nums">{formatINR(ovKpis.receivables)}</p></div>
                  <div className="card p-4"><p className="text-xs text-slate-500">Payables</p><p className="text-lg font-bold text-rose-700 mt-1 tabular-nums">{formatINR(ovKpis.payables)}</p></div>
                </div>

                {/* Primary Charts */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <DualMetricBarChart
                    data={overviewData?.charts?.monthlyIncomeVsExpenses || []}
                    leftKey="income"
                    rightKey="expenses"
                    leftLabel="Income"
                    rightLabel="Expenses"
                    title="Monthly Income vs Expenses (Ledger)"
                    subtitle="Posted Income vs Expense trends"
                    leftColor="#047857"
                    rightColor="#e11d48"
                  />
                  <DualMetricBarChart
                    data={overviewData?.charts?.monthlySalesVsPurchases || []}
                    leftKey="sales"
                    rightKey="purchases"
                    leftLabel="Net Sales"
                    rightLabel="Net Purchases"
                    title="Monthly Sales vs Purchases"
                    subtitle="Commercial performance (net of returns)"
                    leftColor="#1e3a8a"
                    rightColor="#f59e0b"
                  />
                </div>

                {/* Distribution & Party Comparisons */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <HorizontalComparisonList
                    title="Expense Distribution"
                    subtitle="Approved & paid expenses by category"
                    items={overviewData?.charts?.expenseDistribution || []}
                    labelKey="category"
                    valueKey="amount"
                    barClass="bg-rose-600"
                  />
                  <HorizontalComparisonList
                    title="Customer Sales Comparison"
                    subtitle="Top billed customers"
                    items={overviewData?.charts?.topCustomers || []}
                    labelKey="customerName"
                    valueKey="totalSales"
                    barClass="bg-navy-800"
                  />
                  <HorizontalComparisonList
                    title="Supplier Purchase Comparison"
                    subtitle="Top billed suppliers"
                    items={overviewData?.charts?.topSuppliers || []}
                    labelKey="supplierName"
                    valueKey="totalPurchaseValue"
                    barClass="bg-amber-600"
                  />
                </div>
              </>
            )}
          </div>
        ) : activeTab === 'financial' ? (
          <FinancialReportsPanel
            subTab={finSubTab}
            setSubTab={(st) => setFinSubTab(st)}
            data={finData}
            accounts={lookups.accounts || []}
          />
        ) : activeTab === 'sales' ? (
          <SalesReportsPanel data={salesData} page={regPage} onPageChange={(p) => setRegPage(p)} />
        ) : (
          <PurchaseReportsPanel data={purchaseData} page={regPage} onPageChange={(p) => setRegPage(p)} />
        )}
      </div>
    </DashboardLayout>
  )
}

export default ReportsPage
