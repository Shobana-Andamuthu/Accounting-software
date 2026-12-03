import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  LayoutDashboard,
  IndianRupee,
  BellRing,
  RefreshCw,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import dashboardService from '../services/dashboardService'
import OverviewTab from '../components/dashboard/OverviewTab'
import FinancialSummaryTab from '../components/dashboard/FinancialSummaryTab'
import AlertsTab from '../components/dashboard/AlertsTab'

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'financial', label: 'Financial Summary', icon: IndianRupee },
  { id: 'alerts', label: 'Alerts', icon: BellRing },
]

const RANGE_OPTIONS = [
  { id: 'all', label: 'All Time' },
  { id: '7d', label: 'Last 7D' },
  { id: '30d', label: 'Last 30D' },
  { id: '90d', label: 'Last 90D' },
  { id: '1y', label: 'Last 1Y' },
]

const DashboardPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validTabIds = useMemo(() => TABS.map((t) => t.id), [])
  const tabParam = searchParams.get('tab')

  const [activeTab, setActiveTab] = useState(
    tabParam && validTabIds.includes(tabParam) ? tabParam : 'overview'
  )

  useEffect(() => {
    if (tabParam && validTabIds.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam, activeTab, validTabIds])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
  }

  // Filter & data states
  const [range, setRange] = useState('all')
  const [balanceFilter, setBalanceFilter] = useState('all')
  const [alertSearch, setAlertSearch] = useState('')
  const [alertSeverity, setAlertSeverity] = useState('all')
  const [alertStatus, setAlertStatus] = useState('active')

  const [overviewData, setOverviewData] = useState(null)
  const [financialData, setFinancialData] = useState(null)
  const [alertsData, setAlertsData] = useState(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyAlertKey, setBusyAlertKey] = useState('')
  const [feedback, setFeedback] = useState(null)

  const fetchOverview = useCallback(async (selectedRange = range) => {
    const res = await dashboardService.getOverview({ range: selectedRange })
    setOverviewData(res.data.data)
  }, [range])

  const fetchFinancial = useCallback(
    async (selectedRange = range, selectedType = balanceFilter) => {
      const res = await dashboardService.getFinancialSummary({
        range: selectedRange,
        balanceType: selectedType,
      })
      setFinancialData(res.data.data)
    },
    [range, balanceFilter]
  )

  const fetchAlerts = useCallback(
    async (
      q = alertSearch,
      sev = alertSeverity,
      st = alertStatus
    ) => {
      const res = await dashboardService.getAlerts({
        search: q,
        severity: sev,
        status: st,
      })
      setAlertsData(res.data.data)
    },
    [alertSearch, alertSeverity, alertStatus]
  )

  const loadAll = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true)
      else setLoading(true)
      setFeedback(null)
      try {
        await Promise.all([
          fetchOverview(range),
          fetchFinancial(range, balanceFilter),
          fetchAlerts(alertSearch, alertSeverity, alertStatus),
        ])
      } catch (err) {
        setFeedback({
          type: 'error',
          message: err?.response?.data?.message || 'Failed to load dashboard metrics.',
        })
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [range, balanceFilter, alertSearch, alertSeverity, alertStatus, fetchOverview, fetchFinancial, fetchAlerts]
  )

  useEffect(() => {
    loadAll(false)
  }, [range, balanceFilter, alertSeverity, alertStatus])

  // Debounce alert search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAlerts(alertSearch, alertSeverity, alertStatus).catch(() => {})
    }, 250)
    return () => clearTimeout(timer)
  }, [alertSearch, alertSeverity, alertStatus, fetchAlerts])

  // Auto-dismiss non-error feedback banners after 3 seconds
  useEffect(() => {
    if (!feedback || feedback.type === 'error') return
    const timer = setTimeout(() => setFeedback(null), 3000)
    return () => clearTimeout(timer)
  }, [feedback])

  const handleAcknowledge = async (alert) => {
    setBusyAlertKey(alert.alertKey)
    try {
      await dashboardService.acknowledgeAlert(alert.alertKey, {
        severity: alert.severity,
        category: alert.category,
        title: alert.title,
      })
      await Promise.all([
        fetchAlerts(alertSearch, alertSeverity, alertStatus),
        fetchOverview(range),
      ])
      setFeedback({ type: 'success', message: 'Alert acknowledged.' })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Failed to acknowledge alert.',
      })
    } finally {
      setBusyAlertKey('')
    }
  }

  const handleReopen = async (alertKey) => {
    setBusyAlertKey(alertKey)
    try {
      await dashboardService.reopenAlert(alertKey)
      await Promise.all([
        fetchAlerts(alertSearch, alertSeverity, alertStatus),
        fetchOverview(range),
      ])
      setFeedback({ type: 'info', message: 'Alert reopened to active queue.' })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Failed to reopen alert.',
      })
    } finally {
      setBusyAlertKey('')
    }
  }

  const handleAcknowledgeAll = async () => {
    setBusyAlertKey('__all__')
    try {
      const res = await dashboardService.acknowledgeAllAlerts()
      await Promise.all([
        fetchAlerts(alertSearch, alertSeverity, alertStatus),
        fetchOverview(range),
      ])
      setFeedback({
        type: 'success',
        message: res?.data?.message || 'All active alerts acknowledged.',
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Failed to acknowledge all alerts.',
      })
    } finally {
      setBusyAlertKey('')
    }
  }

  const activeAlertCount = alertsData?.counts?.active ?? overviewData?.kpis?.activeAlertCount ?? 0

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-6 animate-fade-in pb-6">
        {/* Page Header + Range & Refresh Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Executive Dashboard
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Real-time overview, financial position, and automated alerts
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {activeTab !== 'alerts' && (
              <select
                value={range}
                onChange={(e) => setRange(e.target.value)}
                aria-label="Date range"
                className="px-3 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-300 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-navy-500 flex-1 sm:flex-initial"
              >
                {RANGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={refreshing}
              onClick={() => loadAll(true)}
              className="btn-secondary py-2 px-3.5 text-xs sm:text-sm rounded-xl inline-flex items-center justify-center gap-1.5 flex-shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Scrollable Tab Bar (Safe on 360px - 1280px) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-navy-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{label}</span>
                  {id === 'alerts' && activeAlertCount > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[11px] font-bold ${
                        isActive
                          ? 'bg-white text-navy-900'
                          : 'bg-navy-100 text-navy-800'
                      }`}
                    >
                      {activeAlertCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <Alert
            type={feedback.type}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        {/* Content */}
        {loading && !overviewData ? (
          <div className="card py-14 flex items-center justify-center">
            <LoadingSpinner text="Loading dashboard analytics..." />
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewTab
                data={overviewData}
                user={user}
                onSwitchTab={handleTabChange}
              />
            )}

            {activeTab === 'financial' && (
              <FinancialSummaryTab
                data={financialData}
                balanceFilter={balanceFilter}
                onBalanceFilterChange={setBalanceFilter}
              />
            )}

            {activeTab === 'alerts' && (
              <AlertsTab
                data={alertsData}
                search={alertSearch}
                onSearchChange={setAlertSearch}
                severityFilter={alertSeverity}
                onSeverityChange={setAlertSeverity}
                statusFilter={alertStatus}
                onStatusChange={setAlertStatus}
                onAcknowledge={handleAcknowledge}
                onReopen={handleReopen}
                onAcknowledgeAll={handleAcknowledgeAll}
                busyKey={busyAlertKey}
              />
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

export default DashboardPage
