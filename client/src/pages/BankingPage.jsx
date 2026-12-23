import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building2,
  ArrowLeftRight,
  CheckSquare,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Printer,
  RefreshCw,
  RotateCcw,
  Upload,
  CheckCircle2,
  Link2,
  Unlink,
  Zap,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import bankingService from '../services/bankingService'
import {
  BankAccountModal,
  BankTransactionModal,
  CsvImportModal,
  ManualMatchModal,
  BankingReportModal,
} from '../components/banking/BankingModals'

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

const TABS = [
  { id: 'accounts', label: 'Bank Accounts', icon: Building2 },
  { id: 'transactions', label: 'Bank Transactions', icon: ArrowLeftRight },
  { id: 'reconciliation', label: 'Bank Reconciliation', icon: CheckSquare },
]

const recBadgeClass = (st) => {
  if (st === 'matched' || st === 'reconciled' || st === 'Completed') return 'bg-navy-800 text-white border-navy-800'
  if (st === 'partially_matched' || st === 'In Progress') return 'bg-navy-50 text-navy-800 border-navy-200'
  if (st === 'duplicate' || st === 'Reversed') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

const BankingPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'accounts'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const isAdmin = ['super_admin', 'admin'].includes(user?.role)
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({
    banks: [],
    accounts: [],
    companies: [],
    customers: [],
    suppliers: [],
    openInvoices: [],
    openBills: [],
  })

  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState('')
  const [syncing, setSyncing] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [accountFilter, setAccountFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [recStatusFilter, setRecStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')

  // Active Reconciliation Detail Workspace
  const [activeRec, setActiveRec] = useState(null)
  const [recCandidates, setRecCandidates] = useState([])
  const [lineFilter, setLineFilter] = useState('all')

  // Modals
  const [accModal, setAccModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [txModal, setTxModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [csvModal, setCsvModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [matchModal, setMatchModal] = useState({ open: false, line: null, selectedIds: [], saving: false, err: '' })
  const [reportState, setReportState] = useState({ open: false, report: null })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await bankingService.getLookups()
      setLookups(res.data?.data || { banks: [], accounts: [], companies: [], customers: [], suppliers: [], openInvoices: [], openBills: [] })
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
        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          accountId: accountFilter,
          bankAccount: accountFilter,
          type: typeFilter,
          reconciliationStatus: recStatusFilter,
          fromDate,
          toDate,
          sortBy,
          sortOrder,
        }
        const fetcher = {
          accounts: bankingService.getAccounts,
          transactions: bankingService.getTransactions,
          reconciliation: bankingService.getReconciliations,
        }[activeTab]

        const res = await fetcher(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setSummary(d.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load banking records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, search, accountFilter, typeFilter, recStatusFilter, fromDate, toDate, sortBy, sortOrder]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setSearch('')
    setTypeFilter('all')
    setRecStatusFilter('all')
    setActiveRec(null)
    setError('')
  }

  const openReconciliationWorkspace = async (recId) => {
    setBusyId(recId)
    try {
      const res = await bankingService.getReconciliationById(recId)
      const d = res.data?.data || {}
      setActiveRec(d.record)
      setRecCandidates(d.candidateTransactions || [])
      setLineFilter('all')
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to open reconciliation.')
    } finally {
      setBusyId('')
    }
  }

  const handleSyncModules = async () => {
    setSyncing(true)
    setError('')
    try {
      const res = await bankingService.syncTransactions()
      setSuccess(res.data?.message || 'Synced module bank transactions.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  const openPrimaryAction = () => {
    loadLookups()
    const defaultBank = lookups.banks?.find((b) => b.isDefault)?._id || lookups.banks?.[0]?._id || ''
    if (activeTab === 'accounts') {
      setAccModal({
        open: true,
        editing: null,
        form: {
          accountName: '',
          accountHolderName: '',
          accountKind: 'bank',
          bankName: '',
          accountNumber: '',
          ifscCode: '',
          branchName: '',
          openingBalance: 0,
          ledgerAccount: '',
          company: '',
          isDefault: false,
          isActive: true,
        },
        errors: {},
        saving: false,
        err: '',
      })
    } else if (activeTab === 'transactions') {
      setTxModal({
        open: true,
        form: {
          type: 'deposit',
          account: defaultBank,
          toAccount: '',
          customer: '',
          supplier: '',
          amount: '',
          transactionDate: new Date().toISOString().slice(0, 10),
          paymentMode: 'Bank Transfer (NEFT/RTGS)',
          referenceNumber: '',
          counterAccount: '',
          allocatedInvoices: [],
          allocatedBills: [],
          description: '',
        },
        errors: {},
        saving: false,
        err: '',
      })
    } else {
      setCsvModal({
        open: true,
        form: { bankAccount: defaultBank, fileName: '', csvContent: '', statementClosingBalance: '' },
        errors: {},
        saving: false,
        err: '',
      })
    }
  }

  /* ── Form Submit Handlers ─────────────────────────────────────────────────── */

  const submitBankAccount = async (e) => {
    e.preventDefault()
    const f = accModal.form
    const errs = {}
    if (!(f.accountName || '').trim()) errs.accountName = 'Account label is required'
    if (Object.keys(errs).length) return setAccModal((m) => ({ ...m, errors: errs }))

    setAccModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = {
        ...f,
        openingBalance: Number(f.openingBalance || 0),
        ledgerAccount: f.ledgerAccount || undefined,
        company: f.company || undefined,
      }
      if (accModal.editing) await bankingService.updateAccount(accModal.editing._id, payload)
      else await bankingService.createAccount(payload)
      setAccModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(accModal.editing ? 'Bank account updated.' : 'Bank account created.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setAccModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to save bank account.' }))
    }
  }

  const submitBankTxn = async (e) => {
    e.preventDefault()
    const f = txModal.form
    const errs = {}
    if (!f.account) errs.account = 'Select bank account'
    if (f.type === 'transfer' && (!f.toAccount || f.toAccount === f.account)) {
      errs.toAccount = 'Select a different destination bank'
    }
    if (!f.amount || Number(f.amount) <= 0) errs.amount = 'Enter valid amount > 0'
    if (Object.keys(errs).length) return setTxModal((m) => ({ ...m, errors: errs }))

    setTxModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = {
        ...f,
        amount: Number(f.amount),
        toAccount: f.type === 'transfer' ? f.toAccount : undefined,
        customer: f.type === 'receipt' ? f.customer || undefined : undefined,
        supplier: f.type === 'payment' ? f.supplier || undefined : undefined,
        counterAccount: f.counterAccount || undefined,
      }
      const res = await bankingService.createTransaction(payload)
      setTxModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(res.data?.message || 'Transaction posted.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setTxModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to post transaction.' }))
    }
  }

  const submitCsvImport = async (e) => {
    e.preventDefault()
    const f = csvModal.form
    const errs = {}
    if (!f.bankAccount) errs.bankAccount = 'Select bank account'
    if (!(f.csvContent || '').trim()) errs.csvContent = 'Upload or paste CSV statement content'
    if (Object.keys(errs).length) return setCsvModal((m) => ({ ...m, errors: errs }))

    setCsvModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const res = await bankingService.importCsvStatement({
        ...f,
        statementClosingBalance: f.statementClosingBalance !== '' ? Number(f.statementClosingBalance) : undefined,
      })
      const createdRec = res.data?.data?.record
      setCsvModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(res.data?.message || 'Statement imported.')
      fetchRecords(1)
      if (createdRec?._id) openReconciliationWorkspace(createdRec._id)
    } catch (err) {
      setCsvModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'CSV import failed.' }))
    }
  }

  const submitManualMatch = async (e) => {
    e.preventDefault()
    if (!activeRec || !matchModal.line || matchModal.selectedIds.length === 0) return
    setMatchModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const res = await bankingService.manualMatchLine(activeRec._id, {
        lineId: matchModal.line._id,
        transactionIds: matchModal.selectedIds,
      })
      setMatchModal({ open: false, line: null, selectedIds: [], saving: false, err: '' })
      setSuccess(res.data?.message || 'Line matched.')
      openReconciliationWorkspace(activeRec._id)
    } catch (err) {
      setMatchModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Match failed.' }))
    }
  }

  const handleRecAction = async (fn, msg) => {
    try {
      const res = await fn()
      setSuccess(res.data?.message || msg)
      if (activeRec?._id) openReconciliationWorkspace(activeRec._id)
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Reconciliation operation failed.')
    }
  }

  const openBankStatementReport = () => {
    setReportState({
      open: true,
      report: {
        filename: 'Banking_Transactions_Report',
        title: 'Banking Transactions Statement',
        subtitle: `Total Posted: ${summary.total || records.length} · Inflows: ${formatINR(summary.totalInflows)} · Outflows: ${formatINR(summary.totalOutflows)}`,
        headers: ['Txn #', 'Date', 'Account', 'Type', 'Party / Ref', 'Amount', 'Reconciliation'],
        rows: records.map((t) => [
          t.transactionNumber,
          formatDate(t.transactionDate),
          t.toAccountName ? `${t.accountName} → ${t.toAccountName}` : t.accountName,
          t.type,
          `${t.partyName || '—'} (${t.referenceNumber || 'No Ref'})`,
          formatINR(t.amount),
          t.reconciliationStatus,
        ]),
      },
    })
  }

  const openReconciliationReport = () => {
    if (!activeRec) return
    setReportState({
      open: true,
      report: {
        filename: `${activeRec.reconciliationNumber}_Report`,
        title: `Bank Reconciliation Report — ${activeRec.reconciliationNumber}`,
        subtitle: `${activeRec.bankAccountName} · Statement Closing: ${formatINR(activeRec.statementClosingBalance)} · Book Closing: ${formatINR(activeRec.bookClosingBalance)} · Diff: ${formatINR(activeRec.difference)}`,
        headers: ['Line #', 'Date', 'Description', 'Reference', 'Debit', 'Credit', 'Status', 'Matched Txn'],
        rows: (activeRec.lines || []).map((l) => [
          l.lineNumber,
          formatDate(l.txnDate),
          l.description,
          l.reference || '—',
          l.debit > 0 ? formatINR(l.debit) : '—',
          l.credit > 0 ? formatINR(l.credit) : '—',
          l.matchStatus,
          l.matchedTransactionNumber || '—',
        ]),
      },
    })
  }

  const kpis = useMemo(() => {
    if (activeTab === 'accounts') {
      return [
        { label: 'Total Accounts', val: summary.total || 0 },
        { label: 'Active Accounts', val: summary.activeCount || 0 },
        { label: 'Combined Bank & Cash Balance', val: formatINR(summary.totalBalance || 0) },
      ]
    }
    if (activeTab === 'transactions') {
      return [
        { label: 'Posted Transactions', val: summary.total || 0 },
        { label: 'Total Inflows', val: formatINR(summary.totalInflows || 0) },
        { label: 'Total Outflows', val: formatINR(summary.totalOutflows || 0) },
        { label: 'Unreconciled Entries', val: summary.unreconciledCount || 0 },
      ]
    }
    if (activeRec) {
      return [
        { label: 'Statement Closing', val: formatINR(activeRec.statementClosingBalance) },
        { label: 'Book Closing', val: formatINR(activeRec.bookClosingBalance) },
        { label: 'Difference', val: formatINR(activeRec.difference) },
        {
          label: 'Match Progress',
          val: `${activeRec.summary?.matchedCount || 0} / ${activeRec.summary?.totalLines || 0} Matched`,
        },
      ]
    }
    return [
      { label: 'Reconciliation Sessions', val: pagination.total || 0 },
      { label: 'Completed', val: records.filter((r) => r.status === 'Completed').length },
      { label: 'In Progress', val: records.filter((r) => r.status !== 'Completed').length },
    ]
  }, [activeTab, activeRec, summary, pagination.total, records])

  const filteredLines = useMemo(() => {
    if (!activeRec?.lines) return []
    if (lineFilter === 'all') return activeRec.lines
    return activeRec.lines.filter((l) => l.matchStatus === lineFilter)
  }, [activeRec, lineFilter])

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Banking & Statement Reconciliation
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Bank Accounts → Deposits, Withdrawals & Transfers → CSV Import & Bank Reconciliation
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canApprove && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncModules}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync Sales/Purchase/Contras
              </button>
            )}
            {activeTab === 'transactions' && (
              <button
                type="button"
                onClick={openBankStatementReport}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" /> Report
              </button>
            )}
            {canApprove || activeTab === 'transactions' ? (
              <button
                type="button"
                onClick={openPrimaryAction}
                className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                {activeTab === 'reconciliation' ? <Upload className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {activeTab === 'accounts'
                  ? 'Add Bank Account'
                  : activeTab === 'transactions'
                  ? 'New Transaction'
                  : 'Import CSV Statement'}
              </button>
            ) : null}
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

        {/* KPI Cards */}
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

        {/* Reconciliation Interactive Workspace when an import is opened */}
        {activeTab === 'reconciliation' && activeRec ? (
          <div className="card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {activeRec.reconciliationNumber} — {activeRec.bankAccountName}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${recBadgeClass(activeRec.status)}`}>
                    {activeRec.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  File: {activeRec.fileName} · Period: {formatDate(activeRec.fromDate)} → {formatDate(activeRec.toDate)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={openReconciliationReport} className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1">
                  <Printer className="h-3.5 w-3.5" /> Report
                </button>
                {activeRec.status !== 'Completed' && canApprove && (
                  <button
                    type="button"
                    onClick={() => handleRecAction(() => bankingService.completeReconciliation(activeRec._id), 'Reconciliation completed.')}
                    className="btn-primary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Complete Reconciliation
                  </button>
                )}
                <button type="button" onClick={() => setActiveRec(null)} className="btn-secondary py-1.5 px-3 text-xs">
                  ← Back to List
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['all', 'matched', 'partially_matched', 'unmatched', 'duplicate'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLineFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize border ${
                    lineFilter === f ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {f.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Description / Ref</th>
                    <th className="py-2.5 px-3 text-right">Debit (Out)</th>
                    <th className="py-2.5 px-3 text-right">Credit (In)</th>
                    <th className="py-2.5 px-3">Match Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLines.map((l) => (
                    <tr key={l._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-medium">{l.lineNumber}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{formatDate(l.txnDate)}</td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <p className="font-medium text-slate-900 truncate">{l.description || '—'}</p>
                        <p className="text-[11px] text-slate-500">Ref: {l.reference || '—'} {l.matchedTransactionNumber ? `· Linked: ${l.matchedTransactionNumber}` : ''}</p>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-amber-700 font-semibold">
                        {l.debit > 0 ? formatINR(l.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-semibold">
                        {l.credit > 0 ? formatINR(l.credit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${recBadgeClass(l.matchStatus)}`}>
                          {l.matchStatus.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {activeRec.status !== 'Completed' && canApprove && (
                          <div className="flex items-center justify-end gap-1.5">
                            {['unmatched', 'partially_matched'].includes(l.matchStatus) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const dirCandidates = recCandidates.filter((c) => {
                                      const bid = String(activeRec.bankAccount?._id || activeRec.bankAccount)
                                      const cDir =
                                        c.type === 'transfer'
                                          ? String(c.toAccount) === bid
                                            ? 'credit'
                                            : 'debit'
                                          : ['deposit', 'receipt', 'interest'].includes(c.type)
                                          ? 'credit'
                                          : 'debit'
                                      return cDir === l.direction
                                    })
                                    setMatchModal({ open: true, line: l, selectedIds: l.matchedTransactionIds || [], saving: false, err: '' })
                                    setRecCandidates((prev) => (prev.length ? prev : dirCandidates))
                                  }}
                                  className="px-2 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                  title="Match Manually"
                                >
                                  <Link2 className="h-3 w-3" /> Match
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRecAction(
                                      () =>
                                        bankingService.createAdjustmentFromLine(activeRec._id, {
                                          lineId: l._id,
                                          type: l.direction === 'debit' ? 'bank_charge' : 'interest',
                                        }),
                                      'Bank charge/interest recorded & matched.'
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1"
                                  title={l.direction === 'debit' ? 'Record Bank Charge' : 'Record Interest'}
                                >
                                  <Zap className="h-3 w-3" /> {l.direction === 'debit' ? 'Charge' : 'Interest'}
                                </button>
                              </>
                            )}
                            {['matched', 'partially_matched'].includes(l.matchStatus) && (
                              <button
                                type="button"
                                onClick={() => handleRecAction(() => bankingService.unmatchLine(activeRec._id, { lineId: l._id }), 'Line unmatched.')}
                                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                                title="Unmatch"
                              >
                                <Unlink className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <>
            {/* Search & Filters */}
            <div className="card p-3 sm:p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
                <div className="relative lg:col-span-2 min-w-0">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search bank name, txn #, UTR, party..."
                    className="input-field py-2 pl-9 pr-3 text-xs sm:text-sm"
                  />
                </div>

                {activeTab !== 'accounts' && (
                  <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="input-field py-2 px-2.5 text-xs sm:text-sm"
                  >
                    <option value="all">All Bank Accounts</option>
                    {(lookups.banks || []).map((b) => (
                      <option key={b._id} value={b._id}>{b.accountName}</option>
                    ))}
                  </select>
                )}

                {activeTab === 'transactions' && (
                  <>
                    <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                      <option value="all">All Txn Types</option>
                      {['deposit', 'withdrawal', 'transfer', 'receipt', 'payment', 'bank_charge', 'interest'].map((t) => (
                        <option key={t} value={t}>{t.replace('_', ' ')}</option>
                      ))}
                    </select>
                    <select value={recStatusFilter} onChange={(e) => setRecStatusFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                      <option value="all">All Recon Status</option>
                      <option value="unreconciled">Unreconciled</option>
                      <option value="matched">Matched</option>
                      <option value="partially_matched">Partially Matched</option>
                      <option value="reconciled">Reconciled</option>
                    </select>
                  </>
                )}

                {activeTab === 'transactions' && (
                  <>
                    <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" className="input-field py-2 px-2.5 text-xs" />
                    <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" className="input-field py-2 px-2.5 text-xs" />
                  </>
                )}
              </div>
            </div>

            {/* Data Table Card */}
            <div className="card p-0 overflow-hidden">
              {loading ? (
                <div className="p-10 flex justify-center"><LoadingSpinner /></div>
              ) : records.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700">No records found</p>
                  <p className="text-xs text-slate-500">Create a new entry or sync existing Sales/Purchase entries.</p>
                </div>
              ) : activeTab === 'accounts' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Account / Holder</th>
                        <th className="py-3 px-4">Bank & Account #</th>
                        <th className="py-3 px-4">IFSC / Ledger</th>
                        <th className="py-3 px-4 text-right">Opening</th>
                        <th className="py-3 px-4 text-right">Current Balance</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {records.map((b) => (
                        <tr key={b._id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{b.accountName}</p>
                            <p className="text-[11px] text-slate-500">{b.accountHolderName || b.accountKind}</p>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <p className="font-medium text-slate-800">{b.bankName || 'Cash / Drawer'}</p>
                            <p className="text-[11px] text-slate-500">{b.accountNumber || '—'}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <p>{b.ifscCode || '—'}</p>
                            <p className="text-[11px] text-slate-400">{b.ledgerAccount?.name || 'Auto Control Ledger'}</p>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-slate-600">{formatINR(b.openingBalance)}</td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{formatINR(b.currentBalance)}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${b.isActive !== false ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                              {b.isActive !== false ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAccountFilter(b._id)
                                  handleTabChange('transactions')
                                }}
                                className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                                title="View Transactions"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {canApprove && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAccModal({
                                      open: true,
                                      editing: b,
                                      form: {
                                        ...b,
                                        ledgerAccount: b.ledgerAccount?._id || b.ledgerAccount || '',
                                        company: b.company?._id || b.company || '',
                                      },
                                      errors: {},
                                      saving: false,
                                      err: '',
                                    })
                                  }
                                  className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                                  title="Edit"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  disabled={busyId === b._id}
                                  onClick={async () => {
                                    setBusyId(b._id)
                                    try {
                                      const res = await bankingService.deleteAccount(b._id)
                                      setSuccess(res.data?.message || 'Bank account deleted.')
                                      fetchRecords(1)
                                      loadLookups()
                                    } catch (err) {
                                      setError(err?.response?.data?.message || 'Failed to delete bank account.')
                                    } finally {
                                      setBusyId('')
                                    }
                                  }}
                                  className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                                  title="Delete"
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
              ) : activeTab === 'transactions' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Txn # / Date</th>
                        <th className="py-3 px-4">Bank Account</th>
                        <th className="py-3 px-4">Type / Party</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Recon Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {records.map((t) => {
                        const isInflow = ['deposit', 'receipt', 'interest'].includes(t.type)
                        return (
                          <tr key={t._id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="font-bold text-slate-900">{t.transactionNumber}</p>
                              <p className="text-[11px] text-slate-500">{formatDate(t.transactionDate)}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-medium text-slate-900">
                                {t.toAccountName ? `${t.accountName} → ${t.toAccountName}` : t.accountName}
                              </p>
                              <p className="text-[11px] text-slate-500">{t.paymentMode} {t.referenceNumber ? `· ${t.referenceNumber}` : ''}</p>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <p className="font-medium capitalize text-slate-800">{t.type.replace('_', ' ')}</p>
                              <p className="text-[11px] text-slate-500 truncate max-w-xs">{t.partyName || t.description || '—'}</p>
                            </td>
                            <td className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${t.type === 'transfer' ? 'text-navy-900' : isInflow ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {t.type === 'transfer' ? '' : isInflow ? '+' : '-'}{formatINR(t.amount)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${recBadgeClass(t.status === 'Reversed' ? 'Reversed' : t.reconciliationStatus)}`}>
                                {t.status === 'Reversed' ? 'Reversed' : t.reconciliationStatus.replace('_', ' ')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {t.status === 'Posted' && t.reconciliationStatus !== 'reconciled' && canApprove && (
                                <button
                                  type="button"
                                  disabled={busyId === t._id}
                                  onClick={async () => {
                                    setBusyId(t._id)
                                    try {
                                      const res = await bankingService.reverseTransaction(t._id, { reason: 'Reversed in Banking' })
                                      setSuccess(res.data?.message || 'Transaction reversed.')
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
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Recon #</th>
                        <th className="py-3 px-4">Bank Account / File</th>
                        <th className="py-3 px-4">Match Summary</th>
                        <th className="py-3 px-4 text-right">Stmt / Book Closing</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {records.map((r) => (
                        <tr key={r._id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{r.reconciliationNumber}</td>
                          <td className="py-3 px-4 text-xs">
                            <p className="font-semibold text-slate-900">{r.bankAccountName}</p>
                            <p className="text-[11px] text-slate-500">{r.fileName} · {formatDate(r.fromDate)} → {formatDate(r.toDate)}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            Matched: <strong>{r.summary?.matchedCount || 0}</strong> · Partial: {r.summary?.partialCount || 0} · Unmatched: {r.summary?.unmatchedCount || 0}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-xs">
                            <p className="font-bold text-navy-900">{formatINR(r.statementClosingBalance)}</p>
                            <p className="text-[11px] text-slate-500">Book: {formatINR(r.bookClosingBalance)} (Diff {formatINR(r.difference)})</p>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${recBadgeClass(r.status)}`}>{r.status}</span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === r._id}
                                onClick={() => openReconciliationWorkspace(r._id)}
                                className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Eye className="h-3 w-3" /> Open
                              </button>
                              {isAdmin && r.status !== 'Completed' && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await bankingService.deleteReconciliation(r._id)
                                      setSuccess(res.data?.message || 'Deleted.')
                                      fetchRecords(1)
                                    } catch (err) {
                                      setError(err?.response?.data?.message || 'Failed to delete.')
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

              {pagination.total > 0 && (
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
          </>
        )}
      </div>

      {/* Modals */}
      <BankAccountModal
        open={accModal.open}
        isEditing={Boolean(accModal.editing)}
        form={accModal.form}
        setForm={(fn) => setAccModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={accModal.errors}
        serverError={accModal.err}
        onClearError={() => setAccModal((m) => ({ ...m, err: '' }))}
        saving={accModal.saving}
        lookups={lookups}
        onSubmit={submitBankAccount}
        onClose={() => setAccModal((m) => ({ ...m, open: false }))}
      />

      <BankTransactionModal
        open={txModal.open}
        form={txModal.form}
        setForm={(fn) => setTxModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={txModal.errors}
        serverError={txModal.err}
        onClearError={() => setTxModal((m) => ({ ...m, err: '' }))}
        saving={txModal.saving}
        lookups={lookups}
        onSubmit={submitBankTxn}
        onClose={() => setTxModal((m) => ({ ...m, open: false }))}
      />

      <CsvImportModal
        open={csvModal.open}
        form={csvModal.form}
        setForm={(fn) => setCsvModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={csvModal.errors}
        serverError={csvModal.err}
        onClearError={() => setCsvModal((m) => ({ ...m, err: '' }))}
        saving={csvModal.saving}
        banks={lookups.banks}
        onSubmit={submitCsvImport}
        onClose={() => setCsvModal((m) => ({ ...m, open: false }))}
      />

      <ManualMatchModal
        open={matchModal.open}
        line={matchModal.line}
        candidates={recCandidates.filter((c) => {
          if (!matchModal.line || !activeRec) return false
          const bid = String(activeRec.bankAccount?._id || activeRec.bankAccount)
          const dir =
            c.type === 'transfer'
              ? String(c.toAccount) === bid
                ? 'credit'
                : 'debit'
              : ['deposit', 'receipt', 'interest'].includes(c.type)
              ? 'credit'
              : 'debit'
          return dir === matchModal.line.direction
        })}
        selectedIds={matchModal.selectedIds}
        setSelectedIds={(fn) => setMatchModal((m) => ({ ...m, selectedIds: typeof fn === 'function' ? fn(m.selectedIds) : fn }))}
        saving={matchModal.saving}
        error={matchModal.err}
        onClearError={() => setMatchModal((m) => ({ ...m, err: '' }))}
        onSubmit={submitManualMatch}
        onClose={() => setMatchModal({ open: false, line: null, selectedIds: [], saving: false, err: '' })}
      />

      <BankingReportModal
        open={reportState.open}
        report={reportState.report}
        onClose={() => setReportState({ open: false, report: null })}
      />
    </DashboardLayout>
  )
}

export default BankingPage

