import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Wallet,
  CalendarClock,
  ReceiptText,
  BellRing,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Printer,
  RotateCcw,
  Send,
  ChevronLeft,
  ChevronRight,
  CreditCard,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import payablesService from '../services/payablesService'
import {
  RecordPaymentModal,
  PaymentVoucherModal,
  PayableFollowUpModal,
  SupplierHistoryModal,
  PayablesReportModal,
} from '../components/payables/PayablesModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const toDateInput = (d) => {
  if (!d) return ''
  try {
    return new Date(d).toISOString().slice(0, 10)
  } catch {
    return ''
  }
}

const TABS = [
  { id: 'outstanding', label: 'Supplier Outstanding', icon: Wallet },
  { id: 'due-payments', label: 'Due Payments', icon: CalendarClock },
]

const STATUS_BADGES = {
  Pending: 'badge badge-warning',
  'Partially Paid': 'badge badge-info',
  'Fully Paid': 'badge badge-success',
  Settled: 'badge badge-success',
  Overdue: 'badge badge-danger',
  'Due Today': 'badge badge-warning',
  Scheduled: 'badge badge-neutral',
  Reminded: 'badge badge-info',
  Promised: 'badge badge-info',
  Completed: 'badge badge-success',
  Escalated: 'badge badge-danger',
  Cancelled: 'badge badge-neutral',
}

const PayablesPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'outstanding'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const isAdmin = ['super_admin', 'admin'].includes(user?.role)
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  // Sub-views
  const [outstandingView, setOutstandingView] = useState('suppliers') // 'suppliers' | 'bills'
  const [dueSubView, setDueSubView] = useState('schedule') // 'schedule' | 'vouchers' | 'followups'

  const [lookups, setLookups] = useState({ suppliers: [], banks: [], accounts: [], openBills: [] })
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dueBucketFilter, setDueBucketFilter] = useState('open')
  const [paymentModeFilter, setPaymentModeFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('outstanding')
  const [sortOrder, setSortOrder] = useState('desc')

  // Modals & Confirmations
  const [payModal, setPayModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [voucherModal, setVoucherModal] = useState({ open: false, voucher: null })
  const [fuModal, setFuModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [historyModal, setHistoryModal] = useState({ open: false, data: null })
  const [reportModal, setReportModal] = useState({ open: false, title: '', rows: [], viewMode: 'suppliers' })
  const [reverseConfirm, setReverseConfirm] = useState({ open: false, payment: null, reason: '', saving: false })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await payablesService.getLookups()
      setLookups(res.data?.data || { suppliers: [], banks: [], accounts: [], openBills: [] })
    } catch {
      // Non-blocking lookup error handled by workspace
    }
  }, [])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  const fetchRecords = useCallback(
    async (pageNum = 1) => {
      setLoading(true)
      setError('')
      try {
        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          supplierId: supplierFilter,
          status: statusFilter,
          dueBucket: dueBucketFilter,
          paymentMode: paymentModeFilter,
          fromDate,
          toDate,
          sortBy,
          sortOrder,
        }

        let res
        if (activeTab === 'outstanding') {
          if (outstandingView === 'bills') {
            res = await payablesService.getDuePayments({ ...params, dueBucket: 'all' })
          } else {
            res = await payablesService.getSupplierOutstanding(params)
          }
        } else if (dueSubView === 'vouchers') {
          res = await payablesService.getPaymentVouchers(params)
        } else if (dueSubView === 'followups') {
          res = await payablesService.getFollowUps(params)
        } else {
          res = await payablesService.getDuePayments(params)
        }

        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setSummary(d.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load payables data.')
      } finally {
        setLoading(false)
      }
    },
    [
      activeTab,
      outstandingView,
      dueSubView,
      search,
      supplierFilter,
      statusFilter,
      dueBucketFilter,
      paymentModeFilter,
      fromDate,
      toDate,
      sortBy,
      sortOrder,
    ]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setSearch('')
    setStatusFilter('all')
    setError('')
    if (tabId === 'due-payments') {
      setSortBy('dueDate')
      setSortOrder('asc')
      setDueBucketFilter('open')
    } else {
      setSortBy('outstanding')
      setSortOrder('desc')
    }
  }

  const openPayModal = (presetSupplierId = '', presetBill = null) => {
    loadLookups()
    const defaultBank = lookups.banks?.find((b) => b.isDefault)?._id || lookups.banks?.[0]?._id || ''
    setPayModal({
      open: true,
      form: {
        supplier: presetSupplierId || '',
        bankAccountId: defaultBank,
        amount: presetBill ? presetBill.balanceAmount : '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMode: 'Bank Transfer (NEFT/RTGS)',
        reference: '',
        allocatedBills: presetBill
          ? [
              {
                purchase: presetBill._id,
                billNumber: presetBill.billNumber,
                amountAllocated: presetBill.balanceAmount,
              },
            ]
          : [],
        notes: '',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openFollowUpModal = (presetSupplierId = '', presetBillId = '', editing = null) => {
    loadLookups()
    setFuModal({
      open: true,
      editing,
      form: editing
        ? {
            ...editing,
            supplier: editing.supplier?._id || editing.supplier,
            purchase: editing.purchase?._id || editing.purchase || '',
            nextReminderDate: toDateInput(editing.nextReminderDate),
            plannedPaymentDate: toDateInput(editing.plannedPaymentDate),
          }
        : {
            supplier: presetSupplierId || '',
            purchase: presetBillId || '',
            channel: 'Phone Call',
            status: 'Scheduled',
            priority: 'Medium',
            plannedAmount: '',
            nextReminderDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
            plannedPaymentDate: '',
            notes: '',
          },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openSupplierHistory = async (supId) => {
    try {
      const res = await payablesService.getSupplierHistory(supId)
      setHistoryModal({ open: true, data: res.data?.data })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load supplier bill history.')
    }
  }

  const validatePaymentForm = () => {
    const f = payModal.form
    const errs = {}
    if (!f.supplier) errs.supplier = 'Supplier is required.'
    if (!f.amount || Number(f.amount) <= 0) errs.amount = 'Enter a valid payment amount greater than ₹0.'
    if (Object.keys(errs).length) {
      setPayModal((p) => ({ ...p, errors: errs }))
      return false
    }
    setPayModal((p) => ({ ...p, errors: {}, err: '' }))
    return true
  }

  const handleConfirmPostPayment = async () => {
    const f = payModal.form
    setPayModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await payablesService.createPayment({
        supplier: f.supplier,
        bankAccountId: f.bankAccountId || null,
        amount: Number(f.amount),
        paymentDate: f.paymentDate,
        paymentMode: f.paymentMode,
        reference: f.reference,
        allocatedBills: (f.allocatedBills || [])
          .filter((a) => Number(a.amountAllocated) > 0)
          .map((a) => ({ purchase: a.purchase, amountAllocated: Number(a.amountAllocated) })),
        notes: f.notes,
      })
      setPayModal({ open: false, form: {}, errors: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'Supplier payment recorded successfully.')
      await Promise.all([loadLookups(), fetchRecords(pagination.page)])
      return true
    } catch (err) {
      setPayModal((p) => ({
        ...p,
        saving: false,
        err: err?.response?.data?.message || 'Failed to post supplier payment.',
      }))
      return false
    }
  }

  const handleFollowUpSubmit = async (e) => {
    e.preventDefault()
    const f = fuModal.form
    if (!f.supplier) {
      setFuModal((p) => ({ ...p, errors: { supplier: 'Supplier is required.' } }))
      return
    }
    setFuModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      if (fuModal.editing) {
        await payablesService.updateFollowUp(fuModal.editing._id, f)
        setSuccess('Follow-up updated successfully.')
      } else {
        await payablesService.createFollowUp(f)
        setSuccess('Payable follow-up scheduled.')
      }
      setFuModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
      await fetchRecords(pagination.page)
    } catch (err) {
      setFuModal((p) => ({
        ...p,
        saving: false,
        err: err?.response?.data?.message || 'Failed to save follow-up.',
      }))
    }
  }

  const handleConfirmReversePayment = async () => {
    if (!reverseConfirm.payment) return
    setReverseConfirm((p) => ({ ...p, saving: true }))
    try {
      const res = await payablesService.reversePayment(reverseConfirm.payment._id, {
        reason: reverseConfirm.reason || 'Reversed from Payables Due Payments',
      })
      setReverseConfirm({ open: false, payment: null, reason: '', saving: false })
      setSuccess(res.data?.message || 'Payment reversed cleanly.')
      await Promise.all([loadLookups(), fetchRecords(pagination.page)])
    } catch (err) {
      setReverseConfirm({ open: false, payment: null, reason: '', saving: false })
      setError(err?.response?.data?.message || 'Failed to reverse payment.')
    }
  }

  const handleSendReminder = async (fu) => {
    setBusyId(fu._id)
    try {
      const res = await payablesService.sendReminder(fu._id)
      setSuccess(res.data?.message || 'Reminder logged.')
      await fetchRecords(pagination.page)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to send reminder.')
    } finally {
      setBusyId('')
    }
  }

  const handleDeleteFollowUp = async (fu) => {
    if (!window.confirm(`Delete follow-up ${fu.followUpNumber}?`)) return
    setBusyId(fu._id)
    try {
      await payablesService.deleteFollowUp(fu._id)
      setSuccess(`Deleted ${fu.followUpNumber}.`)
      await fetchRecords(pagination.page)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete follow-up.')
    } finally {
      setBusyId('')
    }
  }

  const openReportPreview = () => {
    const isBillView = (activeTab === 'outstanding' && outstandingView === 'bills') || activeTab === 'due-payments'
    setReportModal({
      open: true,
      title: isBillView ? 'Payables Bill-Wise Outstanding Report' : 'Supplier-Wise Payables Outstanding Report',
      rows: records,
      viewMode: isBillView ? 'bills' : 'suppliers',
    })
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Payables &amp; Due Payments
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Track supplier outstanding balances, upcoming/overdue due bills, and record synced vendor payments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openReportPreview}
              className="btn-secondary text-xs sm:text-sm py-2 px-3 inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" />
              Print / Export Report
            </button>
            <button
              type="button"
              onClick={() => openFollowUpModal()}
              className="btn-secondary text-xs sm:text-sm py-2 px-3 inline-flex items-center gap-1.5"
            >
              <BellRing className="h-4 w-4" />
              Schedule Reminder
            </button>
            <button
              type="button"
              onClick={() => openPayModal()}
              className="btn-primary text-xs sm:text-sm py-2 px-3.5 inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Record Payment
            </button>
          </div>
        </div>

        {/* Feedback Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Total Supplier Outstanding</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
              {formatINR(summary.totalOutstanding || 0)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {summary.unpaidBillCount ?? summary.pendingCount ?? 0} pending ·{' '}
              {summary.partiallyPaidBillCount ?? summary.partiallyPaidCount ?? 0} partial bill(s)
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Due Today</p>
            <p className="text-xl sm:text-2xl font-bold text-amber-700 mt-1">
              {formatINR(summary.dueTodayAmount || 0)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {summary.dueTodayCount ?? 0} bill(s) maturing today
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Upcoming Payments</p>
            <p className="text-xl sm:text-2xl font-bold text-navy-800 mt-1">
              {formatINR(summary.upcomingAmount || 0)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {summary.upcomingCount ?? 0} future due bill(s)
            </p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Overdue Payable</p>
            <p className="text-xl sm:text-2xl font-bold text-rose-700 mt-1">
              {formatINR(summary.overdueAmount || 0)}
            </p>
            <p className="text-[11px] text-rose-600 mt-1">
              {summary.overdueBillCount ?? summary.overdueCount ?? 0} past-due bill(s)
            </p>
          </div>
        </div>

        {/* Submodule Navigation Tabs */}
        <div className="card p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Sub-view Switcher & Due Bucket Quick Chips */}
        {activeTab === 'outstanding' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
              {[
                { id: 'suppliers', label: 'Supplier-Wise Summary' },
                { id: 'bills', label: 'Bill-Wise Outstanding' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setOutstandingView(v.id)
                    setSortBy(v.id === 'bills' ? 'dueDate' : 'outstanding')
                    setSortOrder(v.id === 'bills' ? 'asc' : 'desc')
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    outstandingView === v.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'due-payments' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 overflow-x-auto max-w-full no-scrollbar">
              {[
                { id: 'schedule', label: 'Due Schedule' },
                { id: 'vouchers', label: 'Payment Vouchers' },
                { id: 'followups', label: 'Reminders & Follow-ups' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setDueSubView(v.id)
                    setStatusFilter('all')
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    dueSubView === v.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            {dueSubView === 'schedule' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'open', label: 'All Open' },
                  { id: 'overdue', label: 'Overdue' },
                  { id: 'due_today', label: 'Due Today' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'all', label: 'Include Settled' },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setDueBucketFilter(b.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      dueBucketFilter === b.id
                        ? 'bg-navy-800 text-white border-navy-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Search, Supplier, Status, Date & Sort Filter Bar */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier, bill #, voucher #, ref..."
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="input-field py-2 text-xs sm:text-sm"
            >
              <option value="all">All Suppliers</option>
              {(lookups.suppliers || []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>

            {activeTab === 'due-payments' && dueSubView === 'vouchers' ? (
              <select
                value={paymentModeFilter}
                onChange={(e) => setPaymentModeFilter(e.target.value)}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="all">All Payment Modes</option>
                {['Bank Transfer (NEFT/RTGS)', 'UPI', 'Cash', 'Cheque', 'Card', 'Demand Draft'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="all">All Statuses</option>
                {activeTab === 'due-payments' && dueSubView === 'followups' ? (
                  <>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Reminded">Reminded</option>
                    <option value="Promised">Promised</option>
                    <option value="Completed">Completed</option>
                    <option value="Escalated">Escalated</option>
                  </>
                ) : (
                  <>
                    <option value="Pending">Pending</option>
                    <option value="Partially Paid">Partially Paid</option>
                    <option value="Fully Paid">Fully Paid</option>
                    <option value="Overdue">Overdue</option>
                    <option value="Due Today">Due Today</option>
                  </>
                )}
              </select>
            )}

            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              title="From Date"
              className="input-field py-2 text-xs sm:text-sm"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                title="To Date"
                className="input-field py-2 text-xs sm:text-sm flex-1 min-w-0"
              />
              {(fromDate || toDate || supplierFilter !== 'all' || statusFilter !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setSupplierFilter('all')
                    setStatusFilter('all')
                    setFromDate('')
                    setToDate('')
                    setPaymentModeFilter('all')
                  }}
                  className="btn-secondary text-xs px-2.5 shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {((activeTab === 'outstanding') || (activeTab === 'due-payments' && dueSubView === 'schedule')) && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="input-field py-1 px-2.5 text-xs w-auto"
              >
                {activeTab === 'outstanding' && outstandingView === 'suppliers' ? (
                  <>
                    <option value="outstanding">Outstanding Balance</option>
                    <option value="overdue">Overdue Amount</option>
                    <option value="billed">Total Billed</option>
                    <option value="name">Supplier Name</option>
                  </>
                ) : (
                  <>
                    <option value="dueDate">Due Date</option>
                    <option value="balance">Pending Amount</option>
                    <option value="amount">Bill Total</option>
                    <option value="billDate">Bill Date</option>
                    <option value="supplier">Supplier</option>
                  </>
                )}
              </select>
              <button
                type="button"
                onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
                className="btn-secondary text-xs py-1 px-2.5"
              >
                {sortOrder === 'asc' ? 'Ascending ↑' : 'Descending ↓'}
              </button>
            </div>
          )}
        </div>

        {/* Main Content Workspace */}
        {loading ? (
          <div className="card p-12 flex flex-col items-center justify-center">
            <LoadingSpinner size="lg" />
            <p className="text-xs text-slate-500 mt-3">Loading Payables records...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="card p-10 text-center space-y-2">
            <Wallet className="h-9 w-9 text-slate-300 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-800">No matching Payables records</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Create supplier purchase bills in Purchase or clear active search/date filters to view payable balances.
            </p>
          </div>
        ) : activeTab === 'outstanding' && outstandingView === 'suppliers' ? (
          /* ── SUPPLIER-WISE OUTSTANDING VIEW ──────────────────────────────── */
          <div className="card overflow-hidden">
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Supplier &amp; Contact</th>
                    <th className="py-3 px-4 text-right">Bills</th>
                    <th className="py-3 px-4 text-right">Total Billed</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Overdue</th>
                    <th className="py-3 px-4 text-right">Net Outstanding</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {s.supplierCode ? `${s.supplierCode} · ` : ''}
                          {s.phone || 'No phone'} {s.gstin ? `· ${s.gstin}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-slate-600">
                        {s.openBills}/{s.totalBills} open
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-slate-700">
                        {formatINR(s.totalBilled)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-emerald-700">
                        {formatINR(s.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-semibold text-rose-700">
                        {formatINR(s.overdueAmount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-slate-900">
                        {formatINR(s.netOutstanding)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={STATUS_BADGES[s.statusLabel] || 'badge badge-neutral'}>
                          {s.statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openSupplierHistory(s._id)}
                            title="View Bill History & Details"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {s.netOutstanding > 0 && (
                            <button
                              type="button"
                              onClick={() => openPayModal(s._id)}
                              className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((s) => (
                <div key={s._id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">{s.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {s.supplierCode ? `${s.supplierCode} · ` : ''}
                        {s.phone || '—'}
                      </p>
                    </div>
                    <span className={STATUS_BADGES[s.statusLabel] || 'badge badge-neutral'}>{s.statusLabel}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-lg p-2.5">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Outstanding</span>
                      <span className="font-bold text-slate-900">{formatINR(s.netOutstanding)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Overdue</span>
                      <span className="font-semibold text-rose-700">{formatINR(s.overdueAmount)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Open Bills</span>
                      <span className="font-semibold text-slate-800">{s.openBills}/{s.totalBills}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openSupplierHistory(s._id)}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      Details
                    </button>
                    {s.netOutstanding > 0 && (
                      <button
                        type="button"
                        onClick={() => openPayModal(s._id)}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        Record Payment
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'due-payments' && dueSubView === 'vouchers' ? (
          /* ── PAYMENT VOUCHERS HISTORY VIEW ───────────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Voucher #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Method &amp; Account</th>
                    <th className="py-3 px-4">Bills Settled</th>
                    <th className="py-3 px-4 text-right">Amount Paid</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-navy-800 whitespace-nowrap">
                        {p.paymentNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(p.paymentDate)}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {p.supplierName || p.supplier?.name}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{p.paymentMode}</span>
                        <span className="block text-[11px] text-slate-400">
                          {p.bankAccount} {p.reference ? `· Ref: ${p.reference}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-600">
                        {(p.allocatedInvoices || []).length > 0
                          ? p.allocatedInvoices.map((a) => `${a.billNumber}`).join(', ')
                          : 'On Account'}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                        {formatINR(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setVoucherModal({ open: true, voucher: p })}
                            title="View / Print Payment Voucher"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          >
                            <ReceiptText className="h-4 w-4" />
                          </button>
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => setReverseConfirm({ open: true, payment: p, reason: '', saving: false })}
                              title="Reverse Supplier Payment"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {records.map((p) => (
                <div key={p._id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-sm text-navy-800">{p.paymentNumber}</p>
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {p.supplierName || p.supplier?.name}
                      </p>
                    </div>
                    <span className="font-bold text-sm text-emerald-700">{formatINR(p.amount)}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {formatDate(p.paymentDate)} · {p.paymentMode} · {p.bankAccount}
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setVoucherModal({ open: true, voucher: p })}
                      className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                    >
                      <Printer className="h-3.5 w-3.5" /> Voucher
                    </button>
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => setReverseConfirm({ open: true, payment: p, reason: '', saving: false })}
                        className="btn-secondary text-xs py-1 px-2.5 text-rose-700 border-rose-200"
                      >
                        Reverse
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'due-payments' && dueSubView === 'followups' ? (
          /* ── FOLLOW-UPS & REMINDERS VIEW ─────────────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Follow-Up #</th>
                    <th className="py-3 px-4">Supplier &amp; Bill</th>
                    <th className="py-3 px-4">Channel &amp; Priority</th>
                    <th className="py-3 px-4">Next Reminder</th>
                    <th className="py-3 px-4 text-right">Planned Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((f) => (
                    <tr key={f._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {f.followUpNumber}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{f.supplierName}</p>
                        <p className="text-[11px] text-slate-500">
                          {f.billNumber ? `Bill: ${f.billNumber}` : 'General Account'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {f.channel} · <span className="font-semibold">{f.priority}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {formatDate(f.nextReminderDate || f.followUpDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800 whitespace-nowrap">
                        {formatINR(f.plannedAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={STATUS_BADGES[f.status] || 'badge badge-neutral'}>{f.status}</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === f._id}
                            onClick={() => handleSendReminder(f)}
                            title="Log Reminder Sent"
                            className="p-1.5 rounded-lg text-navy-700 hover:bg-navy-50"
                          >
                            <Send className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openFollowUpModal('', '', f)}
                            title="Edit Follow-up"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busyId === f._id}
                              onClick={() => handleDeleteFollowUp(f)}
                              title="Delete Follow-up"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {records.map((f) => (
                <div key={f._id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-sm text-slate-900">{f.followUpNumber}</p>
                      <p className="text-xs font-medium text-slate-700 truncate">{f.supplierName}</p>
                    </div>
                    <span className={STATUS_BADGES[f.status] || 'badge badge-neutral'}>{f.status}</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {f.channel} · Next: {formatDate(f.nextReminderDate)} · {formatINR(f.plannedAmount)}
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendReminder(f)}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      Send Reminder
                    </button>
                    <button
                      type="button"
                      onClick={() => openFollowUpModal('', '', f)}
                      className="btn-secondary text-xs py-1 px-2.5"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* ── BILL-WISE DUE SCHEDULE & OUTSTANDING VIEW ───────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Bill # &amp; Supplier</th>
                    <th className="py-3 px-4">Bill Date</th>
                    <th className="py-3 px-4">Due Date</th>
                    <th className="py-3 px-4 text-right">Billed</th>
                    <th className="py-3 px-4 text-right">Paid</th>
                    <th className="py-3 px-4 text-right">Pending</th>
                    <th className="py-3 px-4">Payment / Due Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((b) => (
                    <tr key={b._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-mono font-semibold text-slate-900">{b.billNumber}</p>
                        <p className="text-xs text-slate-600">{b.supplierName}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500">{formatDate(b.billDate)}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={b.isOverdue ? 'font-semibold text-rose-700' : b.isDueToday ? 'font-semibold text-amber-700' : 'text-slate-600'}>
                          {formatDate(b.dueDate || b.billDate)}
                        </span>
                        {b.balanceAmount > 0 && (
                          <span className="block text-[11px] text-slate-500">{b.dueBucketLabel}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-slate-700">
                        {formatINR(b.grandTotal)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-emerald-700">
                        {formatINR(b.paidAmount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-slate-900">
                        {formatINR(b.balanceAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={STATUS_BADGES[b.displayStatus] || 'badge badge-neutral'}>
                            {b.displayStatus}
                          </span>
                          {b.balanceAmount > 0 && b.isOverdue && (
                            <span className="badge badge-danger text-[10px]">Overdue {b.overdueDays}d</span>
                          )}
                          {b.balanceAmount > 0 && b.isDueToday && (
                            <span className="badge badge-warning text-[10px]">Due Today</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openSupplierHistory(b.supplier?._id || b.supplier)}
                            title="Supplier Bill History"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {b.balanceAmount > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => openFollowUpModal(b.supplier?._id || b.supplier, b._id)}
                                title="Schedule Payment Reminder"
                                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                              >
                                <BellRing className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openPayModal(b.supplier?._id || b.supplier, b)}
                                className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                Pay Now
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {records.map((b) => (
                <div key={b._id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-sm text-slate-900">{b.billNumber}</p>
                      <p className="text-xs text-slate-700 truncate">{b.supplierName}</p>
                    </div>
                    <span className={STATUS_BADGES[b.displayStatus] || 'badge badge-neutral'}>
                      {b.displayStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 rounded-lg p-2.5">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Due Date</span>
                      <span className={b.isOverdue ? 'font-semibold text-rose-700' : 'text-slate-800'}>
                        {formatDate(b.dueDate || b.billDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Billed</span>
                      <span className="text-slate-800">{formatINR(b.grandTotal)}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Pending</span>
                      <span className="font-bold text-slate-900">{formatINR(b.balanceAmount)}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {b.balanceAmount > 0 ? b.dueBucketLabel : 'Settled'}
                    </span>
                    {b.balanceAmount > 0 && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openFollowUpModal(b.supplier?._id || b.supplier, b._id)}
                          className="btn-secondary text-xs py-1 px-2.5"
                        >
                          Remind
                        </button>
                        <button
                          type="button"
                          onClick={() => openPayModal(b.supplier?._id || b.supplier, b)}
                          className="btn-primary text-xs py-1 px-3"
                        >
                          Pay Now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-slate-500">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} record(s))
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => fetchRecords(pagination.page - 1)}
                className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchRecords(pagination.page + 1)}
                className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Payment Reversal */}
      {reverseConfirm.open && reverseConfirm.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Confirm Payment Reversal</h3>
            <p className="text-xs text-slate-600">
              Reverse supplier payment <span className="font-mono font-semibold">{reverseConfirm.payment.paymentNumber}</span> ({formatINR(reverseConfirm.payment.amount)})? This will reopen linked bill balances, restore the Cash/Bank balance, and post a reversal journal entry.
            </p>
            <div>
              <label className="label text-xs">Reversal Reason</label>
              <input
                type="text"
                value={reverseConfirm.reason}
                onChange={(e) => setReverseConfirm((p) => ({ ...p, reason: e.target.value }))}
                placeholder="Reason for reversal..."
                className="input-field py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reverseConfirm.saving}
                onClick={() => setReverseConfirm({ open: false, payment: null, reason: '', saving: false })}
                className="btn-secondary text-xs py-2 px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reverseConfirm.saving}
                onClick={handleConfirmReversePayment}
                className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold py-2 px-4 inline-flex items-center gap-1.5"
              >
                {reverseConfirm.saving && <LoadingSpinner size="sm" />}
                Confirm Reverse
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <RecordPaymentModal
        open={payModal.open}
        form={payModal.form}
        setForm={(fn) =>
          setPayModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))
        }
        errors={payModal.errors}
        serverError={payModal.err}
        onClearError={() => setPayModal((p) => ({ ...p, err: '' }))}
        saving={payModal.saving}
        lookups={lookups}
        onValidateBeforeConfirm={validatePaymentForm}
        onConfirmSubmit={handleConfirmPostPayment}
        onClose={() => setPayModal({ open: false, form: {}, errors: {}, saving: false, err: '' })}
      />

      <PaymentVoucherModal
        open={voucherModal.open}
        voucher={voucherModal.voucher}
        onClose={() => setVoucherModal({ open: false, voucher: null })}
      />

      <PayableFollowUpModal
        open={fuModal.open}
        editing={fuModal.editing}
        form={fuModal.form}
        setForm={(fn) =>
          setFuModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))
        }
        errors={fuModal.errors}
        serverError={fuModal.err}
        onClearError={() => setFuModal((p) => ({ ...p, err: '' }))}
        saving={fuModal.saving}
        lookups={lookups}
        onSubmit={handleFollowUpSubmit}
        onClose={() => setFuModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })}
      />

      <SupplierHistoryModal
        open={historyModal.open}
        data={historyModal.data}
        onPayBill={(supId, bill) => openPayModal(supId, bill)}
        onViewVoucher={(voucher) => setVoucherModal({ open: true, voucher })}
        onClose={() => setHistoryModal({ open: false, data: null })}
      />

      <PayablesReportModal
        open={reportModal.open}
        reportTitle={reportModal.title}
        rows={reportModal.rows}
        viewMode={reportModal.viewMode}
        onClose={() => setReportModal({ open: false, title: '', rows: [], viewMode: 'suppliers' })}
      />
    </DashboardLayout>
  )
}

export default PayablesPage
