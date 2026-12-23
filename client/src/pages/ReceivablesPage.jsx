import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  HandCoins,
  Clock,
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
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import receivablesService from '../services/receivablesService'
import {
  CollectPaymentModal,
  FollowUpModal,
  CustomerHistoryModal,
  ReceivablesReportModal,
} from '../components/receivables/ReceivablesModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

const toDateInput = (d) => {
  if (!d) return ''
  try {
    return new Date(d).toISOString().slice(0, 10)
  } catch {
    return ''
  }
}

const TABS = [
  { id: 'outstanding', label: 'Customer Outstanding', icon: HandCoins },
  { id: 'ageing', label: 'Receivables Ageing', icon: Clock },
  { id: 'collections', label: 'Payment Collections', icon: ReceiptText },
  { id: 'followups', label: 'Follow-ups & Reminders', icon: BellRing },
]

const ReceivablesPage = () => {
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

  const [lookups, setLookups] = useState({ customers: [], banks: [], accounts: [], openInvoices: [] })
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [ageingData, setAgeingData] = useState(null)
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [customerFilter, setCustomerFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [bucketFilter, setBucketFilter] = useState('all')
  const [ageingView, setAgeingView] = useState('customer') // 'customer' | 'invoice'
  const [collectionsView, setCollectionsView] = useState('receipts') // 'receipts' | 'invoices'
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10))
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('outstanding')
  const [sortOrder, setSortOrder] = useState('desc')

  // Modals
  const [collectModal, setCollectModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [fuModal, setFuModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [historyModal, setHistoryModal] = useState({ open: false, data: null })
  const [reportState, setReportState] = useState({ open: false, report: null })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await receivablesService.getLookups()
      setLookups(res.data?.data || { customers: [], banks: [], accounts: [], openInvoices: [] })
    } catch {
      // Non-blocking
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
        if (activeTab === 'ageing') {
          const res = await receivablesService.getAgeing({
            asOfDate,
            customerId: customerFilter,
            bucket: bucketFilter,
            search: search.trim(),
          })
          setAgeingData(res.data?.data || null)
          setLoading(false)
          return
        }

        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          customerId: customerFilter,
          filter: statusFilter,
          status: statusFilter,
          fromDate,
          toDate,
          sortBy,
          sortOrder,
        }

        let res
        if (activeTab === 'outstanding') res = await receivablesService.getOutstanding(params)
        else if (activeTab === 'collections') {
          res =
            collectionsView === 'invoices'
              ? await receivablesService.getInvoices(params)
              : await receivablesService.getCollections(params)
        } else {
          res = await receivablesService.getFollowUps(params)
        }

        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setSummary(d.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load receivables data.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, collectionsView, search, customerFilter, statusFilter, bucketFilter, asOfDate, fromDate, toDate, sortBy, sortOrder]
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
    setBucketFilter('all')
    setError('')
  }

  const openCollectModal = (presetCustomerId = '', presetInvoice = null) => {
    loadLookups()
    const defaultBank = lookups.banks?.find((b) => b.isDefault)?._id || lookups.banks?.[0]?._id || ''
    setCollectModal({
      open: true,
      form: {
        customer: presetCustomerId || '',
        bankAccount: defaultBank,
        amount: presetInvoice ? presetInvoice.balanceAmount : '',
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMode: 'Bank Transfer (NEFT/RTGS)',
        reference: '',
        allocatedInvoices: presetInvoice
          ? [{ invoice: presetInvoice._id, invoiceNumber: presetInvoice.invoiceNumber, amountAllocated: presetInvoice.balanceAmount }]
          : [],
        notes: '',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openFollowUpModal = (presetCustomerId = '', presetInvoiceId = '', editing = null) => {
    loadLookups()
    setFuModal({
      open: true,
      editing,
      form: editing
        ? {
            ...editing,
            customer: editing.customer?._id || editing.customer,
            invoice: editing.invoice?._id || editing.invoice || '',
            nextReminderDate: toDateInput(editing.nextReminderDate),
            promisedDate: toDateInput(editing.promisedDate),
          }
        : {
            customer: presetCustomerId || '',
            invoice: presetInvoiceId || '',
            channel: 'Phone Call',
            status: 'Scheduled',
            priority: 'Medium',
            promisedAmount: '',
            nextReminderDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
            promisedDate: '',
            notes: '',
          },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openCustomerHistory = async (custId) => {
    try {
      const res = await receivablesService.getCustomerHistory(custId)
      setHistoryModal({ open: true, data: res.data?.data })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load customer history.')
    }
  }

  const submitCollection = async (e) => {
    e.preventDefault()
    const f = collectModal.form
    const errs = {}
    if (!f.customer) errs.customer = 'Select customer'
    if (!f.amount || Number(f.amount) <= 0) errs.amount = 'Enter collection amount > 0'
    if (Object.keys(errs).length) return setCollectModal((m) => ({ ...m, errors: errs }))

    setCollectModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const res = await receivablesService.createCollection({
        ...f,
        amount: Number(f.amount),
        bankAccount: f.bankAccount || undefined,
        allocatedInvoices: (f.allocatedInvoices || []).map((a) => ({
          invoice: a.invoice,
          amountAllocated: Number(a.amountAllocated),
        })),
      })
      setCollectModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(res.data?.message || 'Payment collection recorded.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setCollectModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to record collection.' }))
    }
  }

  const submitFollowUp = async (e) => {
    e.preventDefault()
    const f = fuModal.form
    const errs = {}
    if (!f.customer) errs.customer = 'Select customer'
    if (Object.keys(errs).length) return setFuModal((m) => ({ ...m, errors: errs }))

    setFuModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = {
        ...f,
        invoice: f.invoice || undefined,
        promisedAmount: Number(f.promisedAmount || 0),
        nextReminderDate: f.nextReminderDate || undefined,
        promisedDate: f.promisedDate || undefined,
      }
      if (fuModal.editing) await receivablesService.updateFollowUp(fuModal.editing._id, payload)
      else await receivablesService.createFollowUp(payload)
      setFuModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(fuModal.editing ? 'Follow-up updated.' : 'Follow-up scheduled.')
      fetchRecords(1)
    } catch (err) {
      setFuModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to save follow-up.' }))
    }
  }

  const openReport = () => {
    if (activeTab === 'ageing' && ageingData) {
      setReportState({
        open: true,
        report: {
          filename: 'Receivables_Ageing_Report',
          title: 'Receivables Ageing Report',
          subtitle: `As of ${formatDate(asOfDate)} · Total Outstanding: ${formatINR(ageingData.totals?.totalOutstanding)} · Overdue: ${formatINR(ageingData.totals?.overdueTotal)}`,
          headers: ['Customer', 'Current', '1–30 Days', '31–60 Days', '61–90 Days', '> 90 Days', 'Total Due'],
          rows: (ageingData.customerBreakdown || []).map((c) => [
            c.customerName,
            formatINR(c.current),
            formatINR(c['1_30']),
            formatINR(c['31_60']),
            formatINR(c['61_90']),
            formatINR(c['90_plus']),
            formatINR(c.totalOutstanding),
          ]),
        },
      })
    } else if (activeTab === 'outstanding') {
      setReportState({
        open: true,
        report: {
          filename: 'Customer_Outstanding_Report',
          title: 'Customer Outstanding Statement',
          subtitle: `Total Billed: ${formatINR(summary.totalBilled)} · Collected: ${formatINR(summary.totalCollected)} · Invoice Outstanding: ${formatINR(summary.totalInvoiceOutstanding)}`,
          headers: ['Customer', 'Invoices', 'Billed', 'Collected', 'Outstanding', 'Overdue Amt'],
          rows: records.map((r) => [
            r.name,
            `${r.unpaidCount}/${r.invoiceCount}`,
            formatINR(r.totalBilled),
            formatINR(r.totalPaid),
            formatINR(r.invoiceOutstanding),
            formatINR(r.overdueAmount),
          ]),
        },
      })
    } else {
      setReportState({
        open: true,
        report: {
          filename: 'Receivables_Collections_Report',
          title: 'Customer Payment Collections Report',
          subtitle: `Total Receipts: ${summary.total || records.length} · Total Collected: ${formatINR(summary.totalCollected)}`,
          headers: ['Receipt #', 'Customer', 'Date', 'Mode', 'Deposit Account', 'Amount'],
          rows: records.map((p) => [
            p.receiptNumber,
            p.customerName,
            formatDate(p.paymentDate),
            p.paymentMode,
            p.depositAccount,
            formatINR(p.amount),
          ]),
        },
      })
    }
  }

  const kpis = useMemo(() => {
    if (activeTab === 'ageing') {
      const t = ageingData?.totals || {}
      return [
        { label: 'Current / Not Due', val: formatINR(t.current || 0) },
        { label: '1–30 Days Overdue', val: formatINR(t['1_30'] || 0) },
        { label: '31–90 Days Overdue', val: formatINR((t['31_60'] || 0) + (t['61_90'] || 0)) },
        { label: 'Above 90 Days', val: formatINR(t['90_plus'] || 0) },
      ]
    }
    if (activeTab === 'collections') {
      return [
        { label: 'Total Receipts', val: summary.total || 0 },
        { label: 'Total Collected', val: formatINR(summary.totalCollected || 0) },
        { label: 'Invoice-Allocated', val: formatINR(summary.allocatedTotal || 0) },
      ]
    }
    if (activeTab === 'followups') {
      return [
        { label: 'Total Follow-ups', val: summary.total || 0 },
        { label: 'Active / Scheduled', val: summary.pendingCount || 0 },
        { label: 'Promised Collections', val: formatINR(summary.promisedTotal || 0) },
      ]
    }
    return [
      { label: 'Total Billed (Sales)', val: formatINR(summary.totalBilled || 0) },
      { label: 'Total Collected', val: formatINR(summary.totalCollected || 0) },
      { label: 'Invoice Outstanding', val: formatINR(summary.totalInvoiceOutstanding || 0) },
      { label: 'Overdue Exposure', val: formatINR(summary.totalOverdue || 0) },
    ]
  }, [activeTab, ageingData, summary])

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Accounts Receivable & Collections
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Sales Invoice → Customer Outstanding → Ageing Analysis → Payment Collection → Updated Balance
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {activeTab !== 'followups' && (
              <button
                type="button"
                onClick={openReport}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" /> Report
              </button>
            )}
            {activeTab === 'followups' ? (
              <button
                type="button"
                onClick={() => openFollowUpModal()}
                className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                <Plus className="h-4 w-4" /> Schedule Follow-Up
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openCollectModal()}
                className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                <Plus className="h-4 w-4" /> Record Collection
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    active ? 'bg-navy-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-slate-400'}`} />
                  <span>{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* KPIs */}
        <div
          className={`grid grid-cols-1 min-[410px]:grid-cols-2 ${
            kpis.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
          } gap-2.5 sm:gap-4`}
        >
          {kpis.map((k) => (
            <div key={k.label} className="card p-3 sm:p-4 min-w-0">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">{k.label}</p>
              <p className="text-base sm:text-xl font-bold text-navy-900 mt-1 tabular-nums truncate">{k.val}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="card p-3 sm:p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
            <div className="relative lg:col-span-2 min-w-0">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, invoice #, receipt #..."
                className="input-field py-2 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            {activeTab !== 'outstanding' && (
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="input-field py-2 px-2.5 text-xs sm:text-sm"
              >
                <option value="all">All Customers</option>
                {(lookups.customers || []).map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            )}

            {activeTab === 'outstanding' && (
              <>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                  <option value="all">All Customers</option>
                  <option value="with_due">With Pending Due</option>
                  <option value="overdue">Overdue Only</option>
                  <option value="over_limit">Credit Limit Exceeded</option>
                </select>
                <select
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [sb, so] = e.target.value.split(':')
                    setSortBy(sb)
                    setSortOrder(so)
                  }}
                  className="input-field py-2 px-2.5 text-xs sm:text-sm"
                >
                  <option value="outstanding:desc">Outstanding High → Low</option>
                  <option value="overdue:desc">Overdue High → Low</option>
                  <option value="billed:desc">Billed High → Low</option>
                  <option value="name:asc">Name A → Z</option>
                </select>
              </>
            )}

            {activeTab === 'ageing' && (
              <>
                <select value={bucketFilter} onChange={(e) => setBucketFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                  <option value="all">All Ageing Buckets</option>
                  <option value="current">Current / Not Due</option>
                  <option value="1_30">1–30 Days</option>
                  <option value="31_60">31–60 Days</option>
                  <option value="61_90">61–90 Days</option>
                  <option value="90_plus">Above 90 Days</option>
                </select>
                <input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} aria-label="As of date" className="input-field py-2 px-2.5 text-xs" />
              </>
            )}

            {activeTab === 'collections' && (
              <>
                <select value={collectionsView} onChange={(e) => setCollectionsView(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm font-semibold">
                  <option value="receipts">Collection Receipts</option>
                  <option value="invoices">Invoice Payment Status</option>
                </select>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" className="input-field py-2 px-2.5 text-xs" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" className="input-field py-2 px-2.5 text-xs" />
              </>
            )}

            {activeTab === 'followups' && (
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                <option value="all">All Follow-Up Status</option>
                {['Scheduled', 'Reminded', 'Promised', 'Completed', 'Escalated', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            )}
          </div>

          {activeTab === 'ageing' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAgeingView('customer')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${ageingView === 'customer' ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Customer-Wise Ageing
              </button>
              <button
                type="button"
                onClick={() => setAgeingView('invoice')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${ageingView === 'invoice' ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
              >
                Invoice-Wise Overdue Ageing
              </button>
            </div>
          )}
        </div>

        {/* Data Card */}
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-10 flex justify-center"><LoadingSpinner /></div>
          ) : activeTab === 'ageing' ? (
            ageingView === 'customer' ? (
              (ageingData?.customerBreakdown || []).length === 0 ? (
                <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                  No open receivable invoices matching the selected ageing filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4 text-right">Current</th>
                        <th className="py-3 px-4 text-right">1–30d</th>
                        <th className="py-3 px-4 text-right">31–60d</th>
                        <th className="py-3 px-4 text-right">61–90d</th>
                        <th className="py-3 px-4 text-right">90+ d</th>
                        <th className="py-3 px-4 text-right">Total Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ageingData.customerBreakdown.map((c) => (
                        <tr key={c.customerId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{c.customerName}</p>
                            <p className="text-[11px] text-slate-500">{c.invoiceCount} open · Max {c.maxOverdueDays}d overdue</p>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">{formatINR(c.current)}</td>
                          <td className="py-3 px-4 text-right tabular-nums">{formatINR(c['1_30'])}</td>
                          <td className="py-3 px-4 text-right tabular-nums">{formatINR(c['31_60'])}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-amber-700">{formatINR(c['61_90'])}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-red-600 font-semibold">{formatINR(c['90_plus'])}</td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{formatINR(c.totalOutstanding)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (ageingData?.invoiceDetails || []).length === 0 ? (
              <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                No open invoices found in this ageing view.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Bucket / Overdue</th>
                      <th className="py-3 px-4 text-right">Balance Due</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ageingData.invoiceDetails.map((inv) => (
                      <tr key={inv._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4 text-slate-700">{inv.customerName}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(inv.dueDate)}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${inv.isOverdue ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-navy-50 text-navy-800 border-navy-200'}`}>
                            {inv.bucketLabel} ({inv.overdueDays}d)
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{formatINR(inv.balanceAmount)}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openCollectModal(inv.customerId, inv)}
                            className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold"
                          >
                            Collect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : records.length === 0 ? (
            <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
              No records found matching your filters.
            </div>
          ) : activeTab === 'outstanding' ? (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {records.map((r) => (
                  <div key={r._id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{r.name}</p>
                        <p className="text-xs text-slate-500">{r.phone} · {r.unpaidCount}/{r.invoiceCount} open</p>
                      </div>
                      <span className="font-bold text-navy-900 text-sm tabular-nums">{formatINR(r.invoiceOutstanding)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Overdue: <strong className={r.overdueAmount > 0 ? 'text-amber-700' : ''}>{formatINR(r.overdueAmount)}</strong></span>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => openCustomerHistory(r._id)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => openCollectModal(r._id)} className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold">
                          Collect
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4 text-right">Billed Total</th>
                      <th className="py-3 px-4 text-right">Collected</th>
                      <th className="py-3 px-4 text-right">Invoice Due</th>
                      <th className="py-3 px-4 text-right">Overdue</th>
                      <th className="py-3 px-4 text-right">Credit Limit</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {records.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{r.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {r.phone} · {r.unpaidCount}/{r.invoiceCount} open
                            {r.openingReceivable > 0 ? ` · Opening Bal: ${formatINR(r.openingReceivable)}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-700">{formatINR(r.totalBilled)}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-emerald-700">{formatINR(r.totalPaid)}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{formatINR(r.invoiceOutstanding)}</td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          {r.overdueAmount > 0 ? (
                            <span className="text-amber-700 font-semibold">
                              {formatINR(r.overdueAmount)} ({r.maxOverdueDays}d)
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-xs tabular-nums text-slate-600">
                          {r.creditLimit > 0 ? `${formatINR(r.creditLimit)} (${r.creditUtilizationPct}%)` : 'No Limit'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button type="button" onClick={() => openCustomerHistory(r._id)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100" title="Invoice & Payment History">
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => openFollowUpModal(r._id)} className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100" title="Schedule Follow-up">
                              <BellRing className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" onClick={() => openCollectModal(r._id)} className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold">
                              Collect
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : activeTab === 'collections' ? (
            collectionsView === 'invoices' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Collect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((inv) => (
                      <tr key={inv._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{inv.invoiceNumber}</td>
                        <td className="py-3 px-4 text-slate-700">{inv.customerName}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(inv.dueDate || inv.invoiceDate)}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{formatINR(inv.grandTotal)}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{formatINR(inv.balanceAmount)}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${inv.displayStatus === 'Paid' ? 'bg-navy-800 text-white border-navy-800' : inv.displayStatus === 'Partially Paid' ? 'bg-navy-50 text-navy-800 border-navy-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                            {inv.displayStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {inv.balanceAmount > 0 && (
                            <button type="button" onClick={() => openCollectModal(inv.customer?._id || inv.customer, inv)} className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold">
                              Collect
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Receipt #</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Date & Mode</th>
                      <th className="py-3 px-4">Invoices Allocated</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((p) => (
                      <tr key={p._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{p.receiptNumber}</td>
                        <td className="py-3 px-4 font-medium text-slate-800">{p.customerName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <p>{formatDate(p.paymentDate)}</p>
                          <p className="text-[11px] text-slate-400">{p.paymentMode} · {p.depositAccount}</p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {(p.allocatedInvoices || []).length > 0
                            ? p.allocatedInvoices.map((a) => `${a.invoiceNumber} (${formatINR(a.amountAllocated)})`).join(', ')
                            : 'On-Account / Unallocated'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-emerald-700">{formatINR(p.amount)}</td>
                        <td className="py-3 px-4 text-right">
                          {canApprove && (
                            <button
                              type="button"
                              disabled={busyId === p._id}
                              onClick={async () => {
                                setBusyId(p._id)
                                try {
                                  const res = await receivablesService.reverseCollection(p._id, { reason: 'Reversed in Receivables' })
                                  setSuccess(res.data?.message || 'Receipt reversed.')
                                  fetchRecords(pagination.page)
                                  loadLookups()
                                } catch (err) {
                                  setError(err?.response?.data?.message || 'Failed to reverse.')
                                } finally {
                                  setBusyId('')
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="h-3 w-3" /> Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Follow-Up #</th>
                    <th className="py-3 px-4">Customer / Invoice</th>
                    <th className="py-3 px-4">Channel & Reminder</th>
                    <th className="py-3 px-4 text-right">Promised Amt</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((f) => (
                    <tr key={f._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{f.followUpNumber}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{f.customerName}</p>
                        <p className="text-[11px] text-slate-500">{f.invoiceNumber || 'General Balance'} · Priority: {f.priority}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <p>{f.channel}</p>
                        <p className="text-[11px] text-slate-400">Next: {formatDate(f.nextReminderDate)}</p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">{f.promisedAmount > 0 ? formatINR(f.promisedAmount) : '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${f.status === 'Completed' ? 'bg-navy-800 text-white border-navy-800' : f.status === 'Escalated' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-navy-50 text-navy-800 border-navy-200'}`}>
                          {f.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === f._id}
                            onClick={async () => {
                              setBusyId(f._id)
                              try {
                                const res = await receivablesService.sendReminder(f._id)
                                setSuccess(res.data?.message || 'Reminder sent.')
                                fetchRecords(pagination.page)
                              } catch (err) {
                                setError(err?.response?.data?.message || 'Reminder failed.')
                              } finally {
                                setBusyId('')
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            title="Send Payment Reminder"
                          >
                            <Send className="h-3 w-3" /> Remind
                          </button>
                          <button
                            type="button"
                            onClick={() => openFollowUpModal('', '', f)}
                            className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={busyId === f._id}
                              onClick={async () => {
                                setBusyId(f._id)
                                try {
                                  const res = await receivablesService.deleteFollowUp(f._id)
                                  setSuccess(res.data?.message || 'Deleted.')
                                  fetchRecords(1)
                                } catch (err) {
                                  setError(err?.response?.data?.message || 'Delete failed.')
                                } finally {
                                  setBusyId('')
                                }
                              }}
                              className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab !== 'ageing' && pagination.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <span>Page {pagination.page} of {pagination.totalPages} · {pagination.total} record(s)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchRecords(pagination.page - 1)}
                  className="btn-secondary py-1 px-2.5 text-xs disabled:opacity-50 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchRecords(pagination.page + 1)}
                  className="btn-secondary py-1 px-2.5 text-xs disabled:opacity-50 inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <CollectPaymentModal
        open={collectModal.open}
        form={collectModal.form}
        setForm={(fn) => setCollectModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={collectModal.errors}
        serverError={collectModal.err}
        onClearError={() => setCollectModal((m) => ({ ...m, err: '' }))}
        saving={collectModal.saving}
        lookups={lookups}
        onSubmit={submitCollection}
        onClose={() => setCollectModal((m) => ({ ...m, open: false }))}
      />

      <FollowUpModal
        open={fuModal.open}
        isEditing={Boolean(fuModal.editing)}
        form={fuModal.form}
        setForm={(fn) => setFuModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={fuModal.errors}
        serverError={fuModal.err}
        onClearError={() => setFuModal((m) => ({ ...m, err: '' }))}
        saving={fuModal.saving}
        lookups={lookups}
        onSubmit={submitFollowUp}
        onClose={() => setFuModal((m) => ({ ...m, open: false }))}
      />

      <CustomerHistoryModal
        open={historyModal.open}
        data={historyModal.data}
        onClose={() => setHistoryModal({ open: false, data: null })}
        onCollect={(cid) => {
          setHistoryModal({ open: false, data: null })
          openCollectModal(cid)
        }}
      />

      <ReceivablesReportModal
        open={reportState.open}
        report={reportState.report}
        onClose={() => setReportState({ open: false, report: null })}
      />
    </DashboardLayout>
  )
}

export default ReceivablesPage
