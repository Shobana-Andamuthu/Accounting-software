import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  PiggyBank,
  Layers,
  BarChart3,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Send,
  CheckCircle2,
  XCircle,
  Lock,
  Play,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  Ban,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import budgetCostingService from '../services/budgetCostingService'
import { BudgetVsActualBarChart, CostDistributionChart } from '../components/budgeting/CostAnalysisCharts'
import {
  BudgetFormModal,
  BudgetDetailModal,
  BudgetActionModal,
  CostCentreFormModal,
  CostCentreDetailModal,
} from '../components/budgeting/BudgetingModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const getCurrentFY = () => {
  const d = new Date()
  const yr = d.getFullYear()
  const mo = d.getMonth() + 1
  const s = mo >= 4 ? yr : yr - 1
  return `${s}-${String((s + 1) % 100).padStart(2, '0')}`
}

const TABS = [
  { id: 'budgets', label: 'Budgets', icon: PiggyBank },
  { id: 'cost-centres', label: 'Cost Centres', icon: Layers },
  { id: 'analysis', label: 'Cost Analysis', icon: BarChart3 },
]

const STATUS_BADGES = {
  Draft: 'badge badge-neutral',
  'Pending Approval': 'badge badge-warning',
  Approved: 'badge badge-info',
  Rejected: 'badge badge-danger',
  Active: 'badge badge-success',
  Closed: 'badge badge-neutral',
}

const BudgetCostingPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'budgets'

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

  const canWrite = ['super_admin', 'admin', 'accountant'].includes(user?.role)
  const canApprove = ['super_admin', 'admin'].includes(user?.role)

  const [lookups, setLookups] = useState({ costCentres: [], accounts: [], companies: [], employees: [] })
  const [budgets, setBudgets] = useState([])
  const [budgetPagination, setBudgetPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [costCentres, setCostCentres] = useState([])
  const [ccPagination, setCcPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Shared & Tab Filters
  const [search, setSearch] = useState('')
  const [fyFilter, setFyFilter] = useState(getCurrentFY())
  const [periodTypeFilter, setPeriodTypeFilter] = useState('yearly')
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7))
  const [quarterFilter, setQuarterFilter] = useState('Q3')
  const [statusFilter, setStatusFilter] = useState('all')
  const [ccFilter, setCcFilter] = useState('all')
  const [accountFilter, setAccountFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState('desc')
  const [ccActiveFilter, setCcActiveFilter] = useState('all')

  // Modals
  const [budgetModal, setBudgetModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [budgetDetail, setBudgetDetail] = useState({ open: false, record: null })
  const [actionModal, setActionModal] = useState({ open: false, mode: 'approve', budget: null, form: {}, saving: false, err: '' })
  const [ccModal, setCcModal] = useState({ open: false, editing: null, form: {}, saving: false, err: '' })
  const [ccDetail, setCcDetail] = useState({ open: false, data: null })
  const [confirmDlg, setConfirmDlg] = useState({ open: false, title: '', message: '', onConfirm: null, saving: false })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3200)
    return () => clearTimeout(t)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await budgetCostingService.getLookups()
      setLookups(res.data?.data || {})
    } catch {
      // non-blocking
    }
  }, [])

  const fetchBudgets = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const res = await budgetCostingService.getBudgets({
          page,
          limit: 15,
          search: search.trim() || undefined,
          financialYear: fyFilter || 'all',
          status: statusFilter,
          costCentreId: ccFilter,
          sortBy,
          sortOrder,
        })
        setBudgets(res.data?.data?.records || [])
        setBudgetPagination(res.data?.data?.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load budgets.')
      } finally {
        setLoading(false)
      }
    },
    [search, fyFilter, statusFilter, ccFilter, sortBy, sortOrder]
  )

  const fetchCostCentres = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const res = await budgetCostingService.getCostCentres({
          page,
          limit: 15,
          search: search.trim() || undefined,
          isActive: ccActiveFilter,
        })
        setCostCentres(res.data?.data?.records || [])
        setCcPagination(res.data?.data?.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load cost centres.')
      } finally {
        setLoading(false)
      }
    },
    [search, ccActiveFilter]
  )

  const fetchCostAnalysis = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await budgetCostingService.getCostAnalysis({
        financialYear: fyFilter || getCurrentFY(),
        periodType: periodTypeFilter,
        month: periodTypeFilter === 'monthly' ? monthFilter : undefined,
        quarter: periodTypeFilter === 'quarterly' ? quarterFilter : undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        costCentreId: ccFilter,
        accountId: accountFilter,
      })
      setAnalysis(res.data?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to compute cost analysis.')
    } finally {
      setLoading(false)
    }
  }, [fyFilter, periodTypeFilter, monthFilter, quarterFilter, fromDate, toDate, ccFilter, accountFilter])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  useEffect(() => {
    if (activeTab === 'budgets') fetchBudgets(1)
    else if (activeTab === 'cost-centres') fetchCostCentres(1)
    else fetchCostAnalysis()
  }, [activeTab, fetchBudgets, fetchCostCentres, fetchCostAnalysis])

  const openCreateBudget = () => {
    const defaultCc = (lookups.costCentres || [])[0]?._id || ''
    const defaultAcc = (lookups.expenseAccounts || lookups.accounts || [])[0]?._id || ''
    setBudgetModal({
      open: true,
      editing: null,
      form: {
        name: '',
        financialYear: getCurrentFY(),
        periodType: 'yearly',
        month: new Date().toISOString().slice(0, 7),
        quarter: 'Q1',
        costCentre: defaultCc,
        company: (lookups.companies || [])[0]?._id || '',
        lines: [{ lineType: 'expense', costCentre: defaultCc, account: defaultAcc, plannedAmount: '' }],
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openEditBudget = (b) => {
    setBudgetModal({
      open: true,
      editing: b,
      form: {
        name: b.name || '',
        description: b.description || '',
        financialYear: b.financialYear || getCurrentFY(),
        periodType: b.periodType || 'yearly',
        costCentre: b.costCentre?._id || b.costCentre || '',
        company: b.company?._id || b.company || '',
        lines: (b.lines || []).map((l) => ({
          lineType: l.lineType || 'expense',
          costCentre: l.costCentre?._id || l.costCentre || '',
          account: l.account?._id || l.account || '',
          plannedAmount: l.plannedAmount,
          notes: l.notes || '',
        })),
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const handleSaveBudget = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!String(budgetModal.form.name || '').trim()) errs.name = 'Budget name is required'
    const lines = budgetModal.form.lines || []
    if (lines.length === 0 || lines.some((l) => !l.costCentre || !l.account || !(Number(l.plannedAmount) > 0))) {
      errs.lines = 'Every line requires Cost Centre, Ledger Account, and Planned Amount > 0'
    }
    if (Object.keys(errs).length) {
      setBudgetModal((p) => ({ ...p, errors: errs }))
      return
    }
    setBudgetModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const payload = {
        ...budgetModal.form,
        lines: lines.map((l) => ({ ...l, plannedAmount: Number(l.plannedAmount) })),
      }
      const res = budgetModal.editing
        ? await budgetCostingService.updateBudget(budgetModal.editing._id, payload)
        : await budgetCostingService.createBudget(payload)
      setBudgetModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'Budget saved.')
      await fetchBudgets(budgetPagination.page)
    } catch (err) {
      setBudgetModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save budget.' }))
    }
  }

  const handleBudgetActionSubmit = async (e) => {
    e.preventDefault()
    setActionModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const { mode, budget, form } = actionModal
      let res
      if (mode === 'approve') res = await budgetCostingService.approveBudget(budget._id, form)
      else if (mode === 'reject') res = await budgetCostingService.rejectBudget(budget._id, form)
      else res = await budgetCostingService.reviseBudget(budget._id, form)

      setActionModal({ open: false, mode: 'approve', budget: null, form: {}, saving: false, err: '' })
      setBudgetDetail({ open: false, record: null })
      setSuccess(res.data?.message || 'Budget updated.')
      await fetchBudgets(budgetPagination.page)
    } catch (err) {
      setActionModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Action failed.' }))
    }
  }

  const handleSaveCostCentre = async (e) => {
    e.preventDefault()
    if (!String(ccModal.form.name || '').trim()) {
      setCcModal((p) => ({ ...p, err: 'Cost Centre name is required.' }))
      return
    }
    setCcModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = ccModal.editing
        ? await budgetCostingService.updateCostCentre(ccModal.editing._id, ccModal.form)
        : await budgetCostingService.createCostCentre(ccModal.form)
      setCcModal({ open: false, editing: null, form: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'Cost Centre saved.')
      await Promise.all([loadLookups(), fetchCostCentres(ccPagination.page)])
    } catch (err) {
      setCcModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save Cost Centre.' }))
    }
  }

  const exportAnalysisCsv = () => {
    if (!analysis) return
    const rows = [
      ['Cost Centre / Account', 'Department', 'Planned Budget', 'Actual Cost', 'Remaining Budget', 'Utilization %', 'Variance', 'Status'],
      ...(analysis.byCostCentre || []).map((c) => [
        `${c.code} - ${c.name}`,
        c.department,
        c.plannedAmount,
        c.actualAmount,
        c.remainingBudget,
        c.utilizationPct,
        c.variance,
        c.budgetState,
      ]),
    ]
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cost-analysis-${analysis.period?.periodKey || 'report'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const summary = analysis?.summary || {}

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Budget &amp; Costing
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Budgets, Cost Centres &amp; Budget vs Actual Variance Analysis across Accounting, Expenses, Purchase &amp; Fixed Assets
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'analysis' && (
              <>
                <button type="button" onClick={exportAnalysisCsv} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
                  <Download className="h-4 w-4" /> Export CSV
                </button>
                <button type="button" onClick={() => window.print()} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
                  <Printer className="h-4 w-4" /> Print PDF
                </button>
              </>
            )}
            {canWrite && activeTab === 'cost-centres' && (
              <button
                type="button"
                onClick={() =>
                  setCcModal({
                    open: true,
                    editing: null,
                    form: { name: '', code: '', department: '', branch: '', manager: '', parentCostCentre: '', mappedAccounts: [] },
                    saving: false,
                    err: '',
                  })
                }
                className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> New Cost Centre
              </button>
            )}
            {canWrite && activeTab !== 'cost-centres' && (
              <button type="button" onClick={openCreateBudget} className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Create Budget
              </button>
            )}
          </div>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Submodule Tabs */}
        <div className="card p-1.5 flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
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

        {/* Filters Bar per Submodule */}
        {activeTab === 'budgets' && (
          <div className="card p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search BUD #, name, cost centre..."
                  className="input-field pl-9 py-2 text-xs sm:text-sm"
                />
              </div>
              <input
                type="text"
                value={fyFilter}
                onChange={(e) => setFyFilter(e.target.value)}
                placeholder="FY (e.g., 2026-27 or all)"
                className="input-field py-2 text-xs sm:text-sm"
              />
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Approved">Approved</option>
                <option value="Active">Active</option>
                <option value="Rejected">Rejected</option>
                <option value="Closed">Closed</option>
              </select>
              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':')
                  setSortBy(sb)
                  setSortOrder(so)
                }}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="createdAt:desc">Newest First</option>
                <option value="totalAllocatedBudget:desc">Highest Budget</option>
                <option value="budgetCode:asc">Budget Code (A-Z)</option>
              </select>
            </div>
          </div>
        )}

        {activeTab === 'cost-centres' && (
          <div className="card p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative sm:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search CC #, name, department, branch, manager..."
                  className="input-field pl-9 py-2 text-xs sm:text-sm"
                />
              </div>
              <select value={ccActiveFilter} onChange={(e) => setCcActiveFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Cost Centres</option>
                <option value="true">Active Only</option>
                <option value="false">Deactivated</option>
              </select>
            </div>
          </div>
        )}

        {activeTab === 'analysis' && (
          <div className="card p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <select value={periodTypeFilter} onChange={(e) => setPeriodTypeFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="yearly">Yearly (FY)</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
              </select>
              <input
                type="text"
                value={fyFilter}
                onChange={(e) => setFyFilter(e.target.value)}
                placeholder="FY (2026-27)"
                className="input-field py-2 text-xs sm:text-sm"
              />
              {periodTypeFilter === 'monthly' && (
                <input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm" />
              )}
              {periodTypeFilter === 'quarterly' && (
                <select value={quarterFilter} onChange={(e) => setQuarterFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                  <option value="Q1">Q1 (Apr-Jun)</option>
                  <option value="Q2">Q2 (Jul-Sep)</option>
                  <option value="Q3">Q3 (Oct-Dec)</option>
                  <option value="Q4">Q4 (Jan-Mar)</option>
                </select>
              )}
              <select value={ccFilter} onChange={(e) => setCcFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Cost Centres</option>
                {(lookups.costCentres || []).map((cc) => (
                  <option key={cc._id} value={cc._id}>{cc.code} — {cc.name}</option>
                ))}
              </select>
              <select value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Accounts</option>
                {(lookups.accounts || []).map((a) => (
                  <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="card py-14 flex items-center justify-center">
            <LoadingSpinner text="Loading Budget & Costing analytics..." />
          </div>
        ) : activeTab === 'budgets' ? (
          <div className="card overflow-hidden">
            {budgets.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                No budgets found for this filter. Create a Draft budget to begin planning and variance tracking.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100">
                  {budgets.map((b) => (
                    <div key={b._id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-navy-800">{b.budgetCode} (v{b.version || 1})</span>
                        <span className={STATUS_BADGES[b.status] || 'badge badge-neutral'}>{b.status}</span>
                      </div>
                      <p className="font-semibold text-slate-900">{b.name}</p>
                      <p className="text-slate-500">{b.periodKey} · {b.costCentreName || 'Multi-Centre'}</p>
                      <div className="flex justify-between text-slate-700">
                        <span>Allocated: <strong>{formatINR(b.totalAllocatedBudget)}</strong></span>
                        <span>Used: <strong>{b.utilizationPct}%</strong></span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await budgetCostingService.getBudgetById(b._id)
                            setBudgetDetail({ open: true, record: res.data?.data?.record })
                          }}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          View
                        </button>
                        {canWrite && ['Draft', 'Rejected'].includes(b.status) && (
                          <>
                            <button type="button" onClick={() => openEditBudget(b)} className="btn-secondary text-[11px] py-1 px-2.5">Edit</button>
                            <button
                              type="button"
                              onClick={async () => {
                                await budgetCostingService.submitBudget(b._id)
                                setSuccess(`${b.budgetCode} submitted for approval.`)
                                await fetchBudgets(budgetPagination.page)
                              }}
                              className="btn-primary text-[11px] py-1 px-2.5"
                            >
                              Submit
                            </button>
                          </>
                        )}
                        {canApprove && b.status === 'Pending Approval' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActionModal({ open: true, mode: 'approve', budget: b, form: { activateImmediately: true }, saving: false, err: '' })}
                              className="btn-primary text-[11px] py-1 px-2.5"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionModal({ open: true, mode: 'reject', budget: b, form: { rejectionReason: '' }, saving: false, err: '' })}
                              className="btn-secondary text-[11px] py-1 px-2.5 text-rose-700"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3">Budget # / Name</th>
                        <th className="p-3">Period / FY</th>
                        <th className="p-3">Cost Centre</th>
                        <th className="p-3 text-right">Allocated</th>
                        <th className="p-3 text-right">Actual Cost</th>
                        <th className="p-3 text-right">Utilization</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {budgets.map((b) => (
                        <tr key={b._id} className="hover:bg-slate-50/70">
                          <td className="p-3">
                            <p className="font-mono font-bold text-navy-800">{b.budgetCode} · v{b.version || 1}</p>
                            <p className="font-semibold text-slate-900">{b.name}</p>
                          </td>
                          <td className="p-3">{b.periodKey}</td>
                          <td className="p-3">{b.costCentreName || 'Multi-Centre'}</td>
                          <td className="p-3 text-right tabular-nums font-semibold">{formatINR(b.totalAllocatedBudget)}</td>
                          <td className="p-3 text-right tabular-nums">{formatINR(b.actualExpense)}</td>
                          <td className="p-3 text-right font-bold">{b.utilizationPct}%</td>
                          <td className="p-3">
                            <span className={STATUS_BADGES[b.status] || 'badge badge-neutral'}>{b.status}</span>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              title="View Details"
                              onClick={async () => {
                                const res = await budgetCostingService.getBudgetById(b._id)
                                setBudgetDetail({ open: true, record: res.data?.data?.record })
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {canWrite && ['Draft', 'Rejected'].includes(b.status) && (
                              <>
                                <button type="button" title="Edit Draft" onClick={() => openEditBudget(b)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100">
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Submit for Approval"
                                  onClick={async () => {
                                    await budgetCostingService.submitBudget(b._id)
                                    setSuccess(`${b.budgetCode} submitted for approval.`)
                                    await fetchBudgets(budgetPagination.page)
                                  }}
                                  className="p-1.5 rounded-lg text-navy-700 hover:bg-navy-50"
                                >
                                  <Send className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            {canWrite && b.status === 'Draft' && (
                              <button
                                type="button"
                                title="Delete Draft"
                                onClick={() =>
                                  setConfirmDlg({
                                    open: true,
                                    title: `Delete Draft ${b.budgetCode}`,
                                    message: `Permanently delete draft budget "${b.name}"?`,
                                    saving: false,
                                    onConfirm: async () => {
                                      await budgetCostingService.deleteBudget(b._id)
                                      setSuccess(`Deleted draft budget ${b.budgetCode}.`)
                                      await fetchBudgets(1)
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            {canApprove && b.status === 'Pending Approval' && (
                              <>
                                <button
                                  type="button"
                                  title="Approve"
                                  onClick={() => setActionModal({ open: true, mode: 'approve', budget: b, form: { activateImmediately: true }, saving: false, err: '' })}
                                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Reject"
                                  onClick={() => setActionModal({ open: true, mode: 'reject', budget: b, form: { rejectionReason: '' }, saving: false, err: '' })}
                                  className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50"
                                >
                                  <XCircle className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            {canApprove && b.status === 'Approved' && (
                              <button
                                type="button"
                                title="Activate"
                                onClick={async () => {
                                  await budgetCostingService.activateBudget(b._id)
                                  setSuccess(`${b.budgetCode} activated.`)
                                  await fetchBudgets(budgetPagination.page)
                                }}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                              >
                                <Play className="h-4 w-4" />
                              </button>
                            )}
                            {canApprove && ['Approved', 'Active'].includes(b.status) && (
                              <button
                                type="button"
                                title="Close Budget"
                                onClick={() =>
                                  setConfirmDlg({
                                    open: true,
                                    title: `Close Budget ${b.budgetCode}`,
                                    message: `Mark ${b.budgetCode} as Closed?`,
                                    saving: false,
                                    onConfirm: async () => {
                                      await budgetCostingService.closeBudget(b._id)
                                      setSuccess(`Budget ${b.budgetCode} closed.`)
                                      await fetchBudgets(budgetPagination.page)
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                <Lock className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Page {budgetPagination.page} of {budgetPagination.totalPages} · {budgetPagination.total} budget(s)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={budgetPagination.page <= 1}
                      onClick={() => fetchBudgets(budgetPagination.page - 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={budgetPagination.page >= budgetPagination.totalPages}
                      onClick={() => fetchBudgets(budgetPagination.page + 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : activeTab === 'cost-centres' ? (
          <div className="card overflow-hidden">
            {costCentres.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                No Cost Centres defined yet. Click <strong>New Cost Centre</strong> to create one and map Ledger Accounts.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100">
                  {costCentres.map((cc) => (
                    <div key={cc._id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-navy-800">{cc.code}</span>
                        <span className={cc.isActive ? 'badge badge-success' : 'badge badge-neutral'}>
                          {cc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900">{cc.name}</p>
                      <p className="text-slate-500">{cc.department || 'General'} · {cc.branch || 'All Branches'}</p>
                      <div className="flex justify-between">
                        <span>Budget: <strong>{formatINR(cc.allocatedBudget)}</strong></span>
                        <span>Actual: <strong>{formatINR(cc.actualSpending)}</strong></span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await budgetCostingService.getCostCentreById(cc._id)
                            setCcDetail({ open: true, data: res.data?.data })
                          }}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          Details
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() =>
                              setCcModal({
                                open: true,
                                editing: cc,
                                form: {
                                  code: cc.code,
                                  name: cc.name,
                                  description: cc.description || '',
                                  department: cc.department || '',
                                  branch: cc.branch || '',
                                  manager: cc.manager?._id || cc.manager || '',
                                  parentCostCentre: cc.parentCostCentre?._id || cc.parentCostCentre || '',
                                  mappedAccounts: (cc.mappedAccounts || []).map((a) => a._id || a),
                                },
                                saving: false,
                                err: '',
                              })
                            }
                            className="btn-secondary text-[11px] py-1 px-2.5"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3">Code / Name</th>
                        <th className="p-3">Department / Branch</th>
                        <th className="p-3">Manager</th>
                        <th className="p-3 text-right">Allocated Budget</th>
                        <th className="p-3 text-right">Actual Spending</th>
                        <th className="p-3 text-right">Remaining</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {costCentres.map((cc) => (
                        <tr key={cc._id} className="hover:bg-slate-50/70">
                          <td className="p-3">
                            <p className="font-mono font-bold text-navy-800">{cc.code}</p>
                            <p className="font-semibold text-slate-900">{cc.name}</p>
                            {cc.parentCostCentreName && <p className="text-[11px] text-slate-500">Parent: {cc.parentCostCentreName}</p>}
                          </td>
                          <td className="p-3">
                            <p>{cc.department || '—'}</p>
                            <p className="text-[11px] text-slate-500">{cc.branch || 'All Branches'}</p>
                          </td>
                          <td className="p-3">{cc.managerName || '—'}</td>
                          <td className="p-3 text-right tabular-nums">{formatINR(cc.allocatedBudget)}</td>
                          <td className="p-3 text-right tabular-nums font-medium">{formatINR(cc.actualSpending)}</td>
                          <td className={`p-3 text-right tabular-nums font-bold ${(cc.remainingBalance || 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {formatINR(cc.remainingBalance)}
                          </td>
                          <td className="p-3">
                            <span className={cc.isActive ? 'badge badge-success' : 'badge badge-neutral'}>
                              {cc.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              title="View Cost Centre Details"
                              onClick={async () => {
                                const res = await budgetCostingService.getCostCentreById(cc._id)
                                setCcDetail({ open: true, data: res.data?.data })
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {canWrite && (
                              <button
                                type="button"
                                title="Edit Cost Centre"
                                onClick={() =>
                                  setCcModal({
                                    open: true,
                                    editing: cc,
                                    form: {
                                      code: cc.code,
                                      name: cc.name,
                                      description: cc.description || '',
                                      department: cc.department || '',
                                      branch: cc.branch || '',
                                      manager: cc.manager?._id || cc.manager || '',
                                      parentCostCentre: cc.parentCostCentre?._id || cc.parentCostCentre || '',
                                      mappedAccounts: (cc.mappedAccounts || []).map((a) => a._id || a),
                                    },
                                    saving: false,
                                    err: '',
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {canApprove && cc.isActive && (
                              <button
                                type="button"
                                title="Deactivate Cost Centre"
                                onClick={() =>
                                  setConfirmDlg({
                                    open: true,
                                    title: `Deactivate ${cc.code}`,
                                    message: `Deactivate Cost Centre "${cc.name}"? Existing financial history remains preserved.`,
                                    saving: false,
                                    onConfirm: async () => {
                                      const res = await budgetCostingService.deleteCostCentre(cc._id, 'deactivate')
                                      setSuccess(res.data?.message)
                                      await Promise.all([loadLookups(), fetchCostCentres(ccPagination.page)])
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Page {ccPagination.page} of {ccPagination.totalPages} · {ccPagination.total} cost centre(s)
                  </span>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={ccPagination.page <= 1} onClick={() => fetchCostCentres(ccPagination.page - 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button type="button" disabled={ccPagination.page >= ccPagination.totalPages} onClick={() => fetchCostCentres(ccPagination.page + 1)} className="btn-secondary py-1 px-2.5 disabled:opacity-40">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          /* Cost Analysis Dashboard */
          <div className="space-y-5">
            {/* 4 Focused KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="card p-4">
                <p className="text-xs text-slate-500 font-medium">Approved Expense Budget</p>
                <p className="text-lg sm:text-xl font-bold text-slate-900 mt-1 tabular-nums">{formatINR(summary.plannedAmount || 0)}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{summary.activeBudgetsCount || 0} approved/active budget(s)</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 font-medium">Actual Cost (Deduplicated)</p>
                <p className="text-lg sm:text-xl font-bold text-amber-700 mt-1 tabular-nums">{formatINR(summary.actualAmount || 0)}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">From Ledger, Expenses &amp; Purchase</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 font-medium">Remaining / Variance</p>
                <p className={`text-lg sm:text-xl font-bold mt-1 tabular-nums ${(summary.remainingBudget || 0) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatINR(summary.remainingBudget || 0)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Variance: {formatINR(summary.variance || 0)} ({summary.variancePct || 0}%)
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 font-medium">Budget Utilization</p>
                <p className="text-lg sm:text-xl font-bold text-navy-800 mt-1 tabular-nums">{summary.utilizationPct || 0}%</p>
                <p className="text-[11px] text-rose-600 mt-0.5">{summary.overBudgetCount || 0} over-budget alert(s)</p>
              </div>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <BudgetVsActualBarChart
                items={(analysis?.byCostCentre || []).length > 0 ? analysis.byCostCentre : analysis?.byAccount || []}
                title="Budget vs Actual Comparison"
                subtitle={`Period: ${analysis?.period?.periodKey || 'FY'}`}
              />
              <CostDistributionChart
                sourceBreakdown={analysis?.sourceBreakdown || {}}
                monthlyTrend={analysis?.monthlyTrend || []}
              />
            </div>

            {/* Cost Analysis by Cost Centre Table */}
            <div className="card p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Cost Analysis by Cost Centre (Highest Spending First)</h3>
              {(analysis?.byCostCentre || []).length === 0 ? (
                <p className="text-xs text-slate-500">No cost centre spend or budget data in this period.</p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="p-2.5">Cost Centre</th>
                        <th className="p-2.5">Department</th>
                        <th className="p-2.5 text-right">Planned</th>
                        <th className="p-2.5 text-right">Actual</th>
                        <th className="p-2.5 text-right">Variance</th>
                        <th className="p-2.5 text-right">Var %</th>
                        <th className="p-2.5 text-right">Util %</th>
                        <th className="p-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analysis.byCostCentre.map((row) => (
                        <tr key={row.costCentreId}>
                          <td className="p-2.5 font-semibold">{row.code} — {row.name}</td>
                          <td className="p-2.5">{row.department}</td>
                          <td className="p-2.5 text-right tabular-nums">{formatINR(row.plannedAmount)}</td>
                          <td className="p-2.5 text-right tabular-nums font-medium">{formatINR(row.actualAmount)}</td>
                          <td className={`p-2.5 text-right tabular-nums font-semibold ${row.variance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {formatINR(row.variance)}
                          </td>
                          <td className="p-2.5 text-right">{row.variancePct}%</td>
                          <td className="p-2.5 text-right font-bold">{row.utilizationPct}%</td>
                          <td className="p-2.5">
                            <span className={row.budgetState === 'Over Budget' ? 'badge badge-danger' : 'badge badge-success'}>
                              {row.budgetState}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Cost Analysis by Account & Department */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="card p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">Cost Breakdown by Account</h3>
                <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 sticky top-0">
                      <tr>
                        <th className="p-2.5">Account</th>
                        <th className="p-2.5 text-right">Planned</th>
                        <th className="p-2.5 text-right">Actual</th>
                        <th className="p-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(analysis?.byAccount || []).map((a) => (
                        <tr key={a.accountId}>
                          <td className="p-2.5 font-medium">{a.accountCode} {a.accountName}</td>
                          <td className="p-2.5 text-right tabular-nums">{formatINR(a.plannedAmount)}</td>
                          <td className="p-2.5 text-right tabular-nums font-semibold">{formatINR(a.actualAmount)}</td>
                          <td className="p-2.5 text-[11px]">{a.budgetState}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900">Department Summary &amp; Over-Budget Alerts</h3>
                {(analysis?.byDepartment || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No departmental allocations found for this filter.</p>
                ) : (
                  <div className="space-y-2">
                    {analysis.byDepartment.map((d) => (
                      <div key={d.department} className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs flex items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">{d.department}</p>
                          <p className="text-[11px] text-slate-500">
                            Planned: {formatINR(d.plannedAmount)} · Actual: {formatINR(d.actualAmount)}
                          </p>
                        </div>
                        <span className={`font-bold ${d.budgetState === 'Over Budget' ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {d.utilizationPct}% ({d.budgetState})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <BudgetFormModal
        open={budgetModal.open}
        editing={budgetModal.editing}
        form={budgetModal.form}
        setForm={(updater) => setBudgetModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))}
        errors={budgetModal.errors}
        errMsg={budgetModal.err}
        saving={budgetModal.saving}
        lookups={lookups}
        onClose={() => setBudgetModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })}
        onSubmit={handleSaveBudget}
      />

      <BudgetDetailModal
        open={budgetDetail.open}
        budget={budgetDetail.record}
        canApprove={canApprove}
        onClose={() => setBudgetDetail({ open: false, record: null })}
        onOpenRevise={(b) =>
          setActionModal({
            open: true,
            mode: 'revise',
            budget: b,
            form: {
              revisionSummary: '',
              lines: (b.lines || []).map((l) => ({
                lineType: l.lineType,
                costCentre: l.costCentre?._id || l.costCentre,
                costCentreCode: l.costCentreCode,
                account: l.account?._id || l.account,
                accountName: l.accountName,
                plannedAmount: l.plannedAmount,
              })),
            },
            saving: false,
            err: '',
          })
        }
      />

      <BudgetActionModal
        open={actionModal.open}
        mode={actionModal.mode}
        budget={actionModal.budget}
        form={actionModal.form}
        setForm={(updater) => setActionModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))}
        saving={actionModal.saving}
        errMsg={actionModal.err}
        onClose={() => setActionModal({ open: false, mode: 'approve', budget: null, form: {}, saving: false, err: '' })}
        onSubmit={handleBudgetActionSubmit}
      />

      <CostCentreFormModal
        open={ccModal.open}
        editing={ccModal.editing}
        form={ccModal.form}
        setForm={(updater) => setCcModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))}
        errMsg={ccModal.err}
        saving={ccModal.saving}
        lookups={lookups}
        onClose={() => setCcModal({ open: false, editing: null, form: {}, saving: false, err: '' })}
        onSubmit={handleSaveCostCentre}
      />

      <CostCentreDetailModal
        open={ccDetail.open}
        detail={ccDetail.data}
        onClose={() => setCcDetail({ open: false, data: null })}
      />

      {confirmDlg.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmDlg.title}</h3>
            <p className="text-xs sm:text-sm text-slate-600">{confirmDlg.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmDlg.saving}
                onClick={() => setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })}
                className="btn-secondary text-xs py-2 px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmDlg.saving}
                onClick={async () => {
                  setConfirmDlg((p) => ({ ...p, saving: true }))
                  try {
                    await confirmDlg.onConfirm()
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  } catch (err) {
                    setError(err?.response?.data?.message || 'Action failed.')
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  }
                }}
                className="btn-primary text-xs py-2 px-4"
              >
                {confirmDlg.saving ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default BudgetCostingPage
