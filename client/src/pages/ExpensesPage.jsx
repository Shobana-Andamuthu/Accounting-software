import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  WalletCards,
  Receipt,
  CheckSquare,
  Plus,
  Search,
  Eye,
  Pencil,
  Send,
  CheckCircle2,
  XCircle,
  CreditCard,
  SlidersHorizontal,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Ban,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import expenseService from '../services/expenseService'
import {
  ExpenseFormModal,
  ExpenseDetailModal,
  ApprovalActionModal,
  PayExpenseModal,
  CategoryConfigModal,
  ExpenseReportsModal,
} from '../components/expenses/ExpensesModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const TABS = [
  { id: 'expenses', label: 'Expenses Management', icon: WalletCards },
  { id: 'reimbursements', label: 'Reimbursements', icon: Receipt },
  { id: 'approvals', label: 'Approvals', icon: CheckSquare },
]

const STATUS_BADGES = {
  Draft: 'badge badge-neutral',
  Submitted: 'badge badge-info',
  'Pending Approval': 'badge badge-warning',
  Approved: 'badge badge-info',
  Rejected: 'badge badge-danger',
  Paid: 'badge badge-success',
  Cancelled: 'badge badge-neutral',
}

const ExpensesPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'expenses'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({ categories: [], accounts: [], expenseAccounts: [], banks: [], employees: [] })
  const [kpis, setKpis] = useState({})
  const [records, setRecords] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [employeeFilter, setEmployeeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [sortBy, setSortBy] = useState('expenseDate')
  const [sortOrder, setSortOrder] = useState('desc')

  // Modals
  const [formModal, setFormModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [detailModal, setDetailModal] = useState({ open: false, record: null })
  const [approvalModal, setApprovalModal] = useState({ open: false, record: null, mode: 'approve', form: {}, saving: false, err: '' })
  const [payModal, setPayModal] = useState({ open: false, record: null, form: {}, saving: false, err: '' })
  const [catModal, setCatModal] = useState({ open: false, form: {}, saving: false, err: '' })
  const [reportsModal, setReportsModal] = useState({ open: false, data: null })
  const [confirmDlg, setConfirmDlg] = useState({ open: false, title: '', message: '', onConfirm: null, saving: false })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookupsAndKpis = useCallback(async () => {
    try {
      const [lk, kp] = await Promise.all([expenseService.getLookups(), expenseService.getKpis()])
      setLookups(lk.data?.data || {})
      setKpis(kp.data?.data?.kpis || {})
    } catch {
      // Non-blocking
    }
  }, [])

  useEffect(() => {
    loadLookupsAndKpis()
  }, [loadLookupsAndKpis])

  const fetchRecords = useCallback(
    async (pageNum = 1) => {
      setLoading(true)
      setError('')
      try {
        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          category: categoryFilter,
          employeeId: employeeFilter,
          status: activeTab === 'approvals' && statusFilter === 'all' ? 'pending_queue' : statusFilter,
          recordType: activeTab === 'reimbursements' ? 'reimbursement' : activeTab === 'expenses' ? 'expense' : 'all',
          fromDate,
          toDate,
          minAmount,
          sortBy,
          sortOrder,
        }
        const res = await expenseService.getExpenses(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load expense records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, search, categoryFilter, employeeFilter, statusFilter, fromDate, toDate, minAmount, sortBy, sortOrder]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setStatusFilter('all')
    setError('')
  }

  const openCreateModal = (recordType) => {
    setFormModal({
      open: true,
      editing: null,
      form: {
        recordType,
        title: '',
        category: lookups.categories?.[0]?.name || 'Office Rent',
        expenseDate: new Date().toISOString().slice(0, 10),
        amount: '',
        items: recordType === 'reimbursement' ? [{ title: '', category: 'Travel', description: '', amount: '' }] : [],
        preferredPaymentMode: 'Bank Transfer (NEFT/RTGS)',
        description: '',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openEditModal = (rec) => {
    setFormModal({
      open: true,
      editing: rec,
      form: {
        ...rec,
        expenseDate: rec.expenseDate ? new Date(rec.expenseDate).toISOString().slice(0, 10) : '',
        expenseAccount: rec.expenseAccount?._id || rec.expenseAccount || '',
        employee: rec.employee?._id || rec.employee || '',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const handleSaveExpense = async (submitNow) => {
    const f = formModal.form
    const errs = {}
    if (!String(f.title || '').trim()) errs.title = 'Title is required.'
    if (!String(f.category || '').trim()) errs.category = 'Category is required.'
    if ((!f.items || f.items.length === 0) && (!f.amount || Number(f.amount) <= 0)) {
      errs.amount = 'Amount must be > 0.'
    }
    if (Object.keys(errs).length) {
      setFormModal((p) => ({ ...p, errors: errs }))
      return
    }

    setFormModal((p) => ({ ...p, saving: true, errors: {}, err: '' }))
    try {
      let savedRecord
      if (formModal.editing) {
        const res = await expenseService.updateExpense(formModal.editing._id, f)
        savedRecord = res.data?.data?.record
        if (submitNow) {
          await expenseService.submitForApproval(formModal.editing._id)
        }
      } else {
        const res = await expenseService.createExpense({ ...f, submitNow })
        savedRecord = res.data?.data?.record
      }

      if (f.pendingReceipt && savedRecord?._id) {
        await expenseService.uploadReceipt(savedRecord._id, f.pendingReceipt)
      }

      setFormModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
      setSuccess(submitNow ? `${savedRecord?.expenseNumber} submitted for approval.` : `${savedRecord?.expenseNumber} saved as Draft.`)
      await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
    } catch (err) {
      setFormModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save expense.' }))
    }
  }

  const handleApprovalSubmit = async (e) => {
    e.preventDefault()
    setApprovalModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res =
        approvalModal.mode === 'reject'
          ? await expenseService.rejectExpense(approvalModal.record._id, approvalModal.form)
          : await expenseService.approveExpense(approvalModal.record._id, approvalModal.form)
      setApprovalModal({ open: false, record: null, mode: 'approve', form: {}, saving: false, err: '' })
      setSuccess(res.data?.message)
      await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
    } catch (err) {
      setApprovalModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Action failed.' }))
    }
  }

  const handleConfirmPay = async () => {
    setPayModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await expenseService.payExpense(payModal.record._id, {
        ...payModal.form,
        amount: Number(payModal.form.amount),
      })
      setPayModal({ open: false, record: null, form: {}, saving: false, err: '' })
      setSuccess(res.data?.message)
      await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
      return true
    } catch (err) {
      setPayModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Payment failed.' }))
      return false
    }
  }

  const handleOpenDetail = async (id) => {
    try {
      const res = await expenseService.getExpenseById(id)
      setDetailModal({ open: true, record: res.data?.data?.record })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load details.')
    }
  }

  const handleOpenReports = async () => {
    try {
      const res = await expenseService.getReports({ fromDate, toDate, category: categoryFilter })
      setReportsModal({ open: true, data: res.data?.data })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to generate expense reports.')
    }
  }

  const recentNotification = records.find((r) => r.employeeNotified && r.lastNotificationMessage)

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Expenses &amp; Reimbursements
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Expense tracking, employee reimbursements, multi-stage approvals &amp; synced Accounting/Banking payments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleOpenReports} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4" /> Expense Reports
            </button>
            {canApprove && (
              <button
                type="button"
                onClick={() => setCatModal({ open: true, form: {}, saving: false, err: '' })}
                className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="h-4 w-4" /> Categories
              </button>
            )}
            <button
              type="button"
              onClick={() => openCreateModal(activeTab === 'reimbursements' ? 'reimbursement' : 'expense')}
              className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              {activeTab === 'reimbursements' ? 'Submit Reimbursement' : 'New Expense'}
            </button>
          </div>
        </div>

        {recentNotification && (
          <div className="bg-navy-50/60 border border-navy-200 rounded-xl px-4 py-2 text-xs text-navy-900">
            <strong>Notification:</strong> {recentNotification.lastNotificationMessage}
          </div>
        )}

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* 6 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Total Expenses</p>
            <p className="text-lg font-bold text-slate-900 mt-1">{formatINR(kpis.totalExpenses || 0)}</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Monthly Expenses</p>
            <p className="text-lg font-bold text-navy-800 mt-1">{formatINR(kpis.monthlyExpenses || 0)}</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Pending Approvals</p>
            <p className="text-lg font-bold text-amber-700 mt-1">{kpis.pendingApprovals || 0}</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Approved Expenses</p>
            <p className="text-lg font-bold text-emerald-700 mt-1">{formatINR(kpis.approvedExpenses || 0)}</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Pending Reimbursements</p>
            <p className="text-lg font-bold text-rose-700 mt-1">{formatINR(kpis.pendingReimbursements || 0)}</p>
          </div>
          <div className="card p-3.5">
            <p className="text-[11px] text-slate-500 font-medium">Paid Reimbursements</p>
            <p className="text-lg font-bold text-emerald-700 mt-1">{formatINR(kpis.paidReimbursements || 0)}</p>
          </div>
        </div>

        {/* 3 Submodule Tabs */}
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

        {/* Search & Filter Bar */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search #, title, category, employee..."
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>

            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
              <option value="all">All Categories</option>
              {(lookups.categories || []).map((c) => (
                <option key={c._id} value={c.name}>{c.name}</option>
              ))}
            </select>

            {canApprove && (
              <select value={employeeFilter} onChange={(e) => setEmployeeFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Employees</option>
                {(lookups.employees || []).map((emp) => (
                  <option key={emp._id} value={emp._id}>{emp.name}</option>
                ))}
              </select>
            )}

            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
              <option value="all">{activeTab === 'approvals' ? 'Pending Queue' : 'All Statuses'}</option>
              {['Draft', 'Submitted', 'Pending Approval', 'Approved', 'Rejected', 'Paid', 'Cancelled'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="Min ₹"
                className="input-field py-2 text-xs sm:text-sm w-24"
              />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="input-field py-2 text-xs sm:text-sm flex-1 min-w-0"
              />
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Sort:</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="input-field py-1 px-2 text-xs w-auto">
              <option value="expenseDate">Expense Date</option>
              <option value="amount">Amount</option>
              <option value="status">Status</option>
            </select>
            <button type="button" onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))} className="btn-secondary text-xs py-1 px-2.5">
              {sortOrder === 'asc' ? 'Ascending ↑' : 'Descending ↓'}
            </button>
          </div>
        </div>

        {/* Table / Mobile Cards */}
        {loading ? (
          <div className="card p-12 flex flex-col items-center justify-center">
            <LoadingSpinner size="lg" />
            <p className="text-xs text-slate-500 mt-3">Loading expenses...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="card p-10 text-center space-y-2">
            <WalletCards className="h-9 w-9 text-slate-300 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-800">No records found</h3>
            <p className="text-xs text-slate-500">Create a new expense/reimbursement or adjust filters.</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3"># &amp; Date</th>
                    <th className="py-2.5 px-3">Title &amp; Category</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900">{r.expenseNumber}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(r.expenseDate)}</p>
                      </td>
                      <td className="py-2.5 px-3 max-w-[200px] truncate">
                        <p className="font-semibold text-slate-900 truncate">{r.title}</p>
                        <p className="text-[11px] text-slate-500">{r.category} {r.attachments?.length ? `· ${r.attachments.length} file(s)` : ''}</p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{r.employeeName}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-semibold">{formatINR(r.amount)}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-amber-700">{formatINR(r.balanceAmount)}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={STATUS_BADGES[r.status] || 'badge badge-neutral'}>{r.status}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                        <button type="button" onClick={() => handleOpenDetail(r._id)} title="View Details & Receipts" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 inline-flex items-center">
                          <Eye className="h-4 w-4" />
                        </button>
                        {['Draft', 'Rejected'].includes(r.status) && (
                          <>
                            <button type="button" onClick={() => openEditModal(r)} title="Edit" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 inline-flex items-center">
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDlg({
                                  open: true,
                                  title: `Submit ${r.expenseNumber}`,
                                  message: 'Send this request for Manager/Admin approval?',
                                  onConfirm: async () => {
                                    const res = await expenseService.submitForApproval(r._id)
                                    setSuccess(res.data?.message)
                                    await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
                                  },
                                })
                              }
                              title="Submit for Approval"
                              className="p-1.5 rounded-lg text-navy-700 hover:bg-navy-50 inline-flex items-center"
                            >
                              <Send className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {canApprove && ['Submitted', 'Pending Approval'].includes(r.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setApprovalModal({ open: true, record: r, mode: 'approve', form: { approvalNotes: '', postAccrual: false }, saving: false, err: '' })}
                              title="Approve"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 inline-flex items-center"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setApprovalModal({ open: true, record: r, mode: 'reject', form: { rejectionReason: '' }, saving: false, err: '' })}
                              title="Reject"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {canApprove && r.status === 'Approved' && Number(r.balanceAmount || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayModal({
                                open: true,
                                record: r,
                                form: {
                                  amount: r.balanceAmount,
                                  paymentDate: new Date().toISOString().slice(0, 10),
                                  paymentMode: r.preferredPaymentMode || 'Bank Transfer (NEFT/RTGS)',
                                  bankAccountId: r.preferredBankAccountId || lookups.banks?.[0]?._id || '',
                                  reference: '',
                                  notes: '',
                                },
                                saving: false,
                                err: '',
                              })
                            }
                            className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                          >
                            <CreditCard className="h-3.5 w-3.5" /> Pay
                          </button>
                        )}
                        {!['Paid', 'Cancelled'].includes(r.status) && Number(r.paidAmount || 0) === 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDlg({
                                open: true,
                                title: `Cancel ${r.expenseNumber}`,
                                message: 'Cancel this expense/reimbursement request?',
                                onConfirm: async () => {
                                  const res = await expenseService.cancelExpense(r._id, { reason: 'Cancelled by user' })
                                  setSuccess(res.data?.message)
                                  await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
                                },
                              })
                            }
                            title="Cancel Request"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center"
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r._id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-sm">{r.expenseNumber}</p>
                      <p className="font-medium text-slate-900 truncate">{r.title}</p>
                      <p className="text-[11px] text-slate-500">{r.category} · {r.employeeName}</p>
                    </div>
                    <span className={STATUS_BADGES[r.status]}>{r.status}</span>
                  </div>
                  <div className="flex justify-between items-center bg-slate-50 rounded-lg p-2.5">
                    <span>Amount: <strong>{formatINR(r.amount)}</strong></span>
                    <button type="button" onClick={() => handleOpenDetail(r._id)} className="btn-secondary text-xs py-1 px-2.5">Details</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-slate-500">Page {pagination.page} of {pagination.totalPages} ({pagination.total} record(s))</p>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={pagination.page <= 1} onClick={() => fetchRecords(pagination.page - 1)} className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50"><ChevronLeft className="h-3.5 w-3.5" /> Prev</button>
              <button type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => fetchRecords(pagination.page + 1)} className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50">Next <ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmDlg.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmDlg.title}</h3>
            <p className="text-xs text-slate-600">{confirmDlg.message}</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={confirmDlg.saving} onClick={() => setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })} className="btn-secondary text-xs py-2 px-4">Cancel</button>
              <button
                type="button"
                disabled={confirmDlg.saving}
                onClick={async () => {
                  setConfirmDlg((p) => ({ ...p, saving: true }))
                  try {
                    if (confirmDlg.onConfirm) await confirmDlg.onConfirm()
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  } catch (err) {
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                    setError(err?.response?.data?.message || 'Action failed.')
                  }
                }}
                className="btn-primary text-xs py-2 px-4"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ExpenseFormModal
        open={formModal.open}
        editing={formModal.editing}
        form={formModal.form}
        setForm={(fn) => setFormModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        errors={formModal.errors}
        serverError={formModal.err}
        onClearError={() => setFormModal((p) => ({ ...p, err: '' }))}
        saving={formModal.saving}
        lookups={lookups}
        canManageOthers={canApprove}
        onSave={handleSaveExpense}
        onClose={() => setFormModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })}
      />

      <ExpenseDetailModal
        open={detailModal.open}
        record={detailModal.record}
        canApprove={canApprove}
        onUploadReceipt={async (id, payload) => {
          const res = await expenseService.uploadReceipt(id, payload)
          setDetailModal({ open: true, record: res.data?.data?.record })
          setSuccess('Receipt uploaded cleanly.')
          await fetchRecords(pagination.page)
        }}
        onReversePayment={(expId, pmt) =>
          setConfirmDlg({
            open: true,
            title: `Reverse ${pmt.paymentNumber}`,
            message: `Reverse ₹${pmt.amount} payment and restore bank/ledger balances?`,
            onConfirm: async () => {
              const res = await expenseService.reversePayment(expId, pmt._id, { reason: 'Reversed in Expenses UI' })
              setDetailModal({ open: true, record: res.data?.data?.record })
              setSuccess('Payment reversed cleanly.')
              await Promise.all([loadLookupsAndKpis(), fetchRecords(pagination.page)])
            },
          })
        }
        onClose={() => setDetailModal({ open: false, record: null })}
      />

      <ApprovalActionModal
        open={approvalModal.open}
        record={approvalModal.record}
        mode={approvalModal.mode}
        form={approvalModal.form}
        setForm={(fn) => setApprovalModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={approvalModal.saving}
        err={approvalModal.err}
        onClearErr={() => setApprovalModal((p) => ({ ...p, err: '' }))}
        onSubmit={handleApprovalSubmit}
        onClose={() => setApprovalModal({ open: false, record: null, mode: 'approve', form: {}, saving: false, err: '' })}
      />

      <PayExpenseModal
        open={payModal.open}
        record={payModal.record}
        form={payModal.form}
        setForm={(fn) => setPayModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={payModal.saving}
        err={payModal.err}
        onClearErr={() => setPayModal((p) => ({ ...p, err: '' }))}
        lookups={lookups}
        onConfirmPost={handleConfirmPay}
        onClose={() => setPayModal({ open: false, record: null, form: {}, saving: false, err: '' })}
      />

      <CategoryConfigModal
        open={catModal.open}
        form={catModal.form}
        setForm={(fn) => setCatModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        categories={lookups.categories}
        expenseAccounts={lookups.expenseAccounts?.length ? lookups.expenseAccounts : lookups.accounts || []}
        saving={catModal.saving}
        err={catModal.err}
        onClearErr={() => setCatModal((p) => ({ ...p, err: '' }))}
        onCreate={async (e) => {
          e.preventDefault()
          setCatModal((p) => ({ ...p, saving: true, err: '' }))
          try {
            await expenseService.createCategory(catModal.form)
            setCatModal((p) => ({ ...p, form: {}, saving: false }))
            setSuccess('Expense category added.')
            await loadLookupsAndKpis()
          } catch (err) {
            setCatModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to add category.' }))
          }
        }}
        onClose={() => setCatModal({ open: false, form: {}, saving: false, err: '' })}
      />

      <ExpenseReportsModal
        open={reportsModal.open}
        reportData={reportsModal.data}
        onClose={() => setReportsModal({ open: false, data: null })}
      />
    </DashboardLayout>
  )
}

export default ExpensesPage
