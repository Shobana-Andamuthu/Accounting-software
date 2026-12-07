import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BookText,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  BookOpenCheck,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Printer,
  CheckCircle2,
  RotateCcw,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import accountingService from '../services/accountingService'
import AccountingVoucherModal, {
  createEmptyJournalLine,
} from '../components/accounting/AccountingVoucherModal'
import AccountingDetailModal from '../components/accounting/AccountingDetailModal'
import AccountingPrintModal from '../components/accounting/AccountingPrintModal'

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
  { id: 'journals', label: 'Journal Entries', icon: BookText },
  { id: 'payments', label: 'Payments', icon: ArrowUpRight },
  { id: 'receipts', label: 'Receipts', icon: ArrowDownLeft },
  { id: 'contras', label: 'Contra Transfers', icon: ArrowLeftRight },
  { id: 'ledger', label: 'Ledger & Trial', icon: BookOpenCheck },
]

const STATUS_OPTIONS = ['Draft', 'Posted', 'Reversed', 'Cancelled']

const statusBadgeClass = (status) => {
  const s = String(status || '').toLowerCase()
  if (s === 'posted') return 'bg-navy-800 text-white border-navy-800'
  if (s === 'reversed') return 'bg-amber-50 text-amber-700 border-amber-200'
  if (s === 'cancelled') return 'bg-slate-200 text-slate-700 border-slate-300'
  return 'bg-navy-50 text-navy-800 border-navy-200'
}

const buildInitialForm = (stage) => {
  const today = new Date().toISOString().slice(0, 10)
  if (stage === 'journals') {
    return {
      entryDate: today,
      reference: '',
      company: '',
      status: 'Posted',
      narration: '',
      lines: [createEmptyJournalLine(), createEmptyJournalLine()],
    }
  }
  if (stage === 'payments') {
    return {
      entryDate: today,
      reference: '',
      company: '',
      status: 'Posted',
      partyType: 'supplier',
      supplier: '',
      customer: '',
      partyName: '',
      bankAccount: '',
      counterAccount: '',
      paymentMode: 'Bank Transfer (NEFT/RTGS)',
      amount: '',
      allocatedBills: [],
      narration: '',
    }
  }
  if (stage === 'receipts') {
    return {
      entryDate: today,
      reference: '',
      company: '',
      status: 'Posted',
      partyType: 'customer',
      customer: '',
      supplier: '',
      partyName: '',
      bankAccount: '',
      counterAccount: '',
      paymentMode: 'Bank Transfer (NEFT/RTGS)',
      amount: '',
      allocatedInvoices: [],
      narration: '',
    }
  }
  return {
    entryDate: today,
    reference: '',
    company: '',
    status: 'Posted',
    contraType: 'cash_to_bank',
    bankAccount: '',
    toBankAccount: '',
    amount: '',
    narration: '',
  }
}

const AccountingPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'journals'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const isAdmin = ['super_admin', 'admin'].includes(user?.role)
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({
    accounts: [],
    banks: [],
    companies: [],
    customers: [],
    suppliers: [],
    openInvoices: [],
    openBills: [],
  })

  // Voucher List State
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
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')

  // Ledger Tab State
  const [ledgerMode, setLedgerMode] = useState('account') // 'account' | 'summary'
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [ledgerVoucherType, setLedgerVoucherType] = useState('all')
  const [ledgerReport, setLedgerReport] = useState(null)
  const [ledgerSummary, setLedgerSummary] = useState(null)

  // Form Modal State
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState(null)
  const [form, setForm] = useState(buildInitialForm('journals'))
  const [formErrors, setFormErrors] = useState({})
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)

  // View / Print / Reverse Modals
  const [detailState, setDetailState] = useState({ open: false, doc: null, auditLogs: [] })
  const [printState, setPrintState] = useState({ open: false, mode: 'voucher', doc: null })
  const [reverseModal, setReverseModal] = useState({ open: false, doc: null, reason: '', saving: false, error: '' })

  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(timer)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await accountingService.getLookups()
      const data = res.data?.data || {}
      setLookups(data)
      if (!selectedAccountId && Array.isArray(data.accounts) && data.accounts.length > 0) {
        setSelectedAccountId(data.accounts[0]._id)
      }
    } catch {
      // Non-blocking
    }
  }, [selectedAccountId])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  const fetchRecords = useCallback(
    async (pageNum = 1) => {
      setLoading(true)
      setError('')
      try {
        if (activeTab === 'ledger') {
          if (ledgerMode === 'summary') {
            const res = await accountingService.getLedgerSummary({ fromDate, toDate })
            setLedgerSummary(res.data?.data || null)
          } else if (selectedAccountId) {
            const res = await accountingService.getAccountLedger({
              accountId: selectedAccountId,
              fromDate,
              toDate,
              voucherType: ledgerVoucherType,
              search,
            })
            setLedgerReport(res.data?.data || null)
          } else {
            setLedgerReport(null)
          }
          setLoading(false)
          return
        }

        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          status: statusFilter,
          fromDate,
          toDate,
          sortBy,
          sortOrder,
        }
        const fetcher = {
          journals: accountingService.getJournals,
          payments: accountingService.getPayments,
          receipts: accountingService.getReceipts,
          contras: accountingService.getContras,
        }[activeTab]

        const res = await fetcher(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setSummary(d.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load accounting records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, ledgerMode, selectedAccountId, ledgerVoucherType, search, statusFilter, fromDate, toDate, sortBy, sortOrder]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setStatusFilter('all')
    setSearch('')
    setError('')
  }

  const openCreateModal = () => {
    loadLookups()
    setEditingDoc(null)
    setForm(buildInitialForm(activeTab))
    setFormErrors({})
    setModalError('')
    setDocModalOpen(true)
  }

  const openEditModal = (doc) => {
    loadLookups()
    setEditingDoc(doc)
    setFormErrors({})
    setModalError('')
    setForm({
      entryDate: toDateInput(doc.entryDate),
      reference: doc.reference || '',
      company: doc.company?._id || doc.company || '',
      status: doc.status === 'Draft' ? 'Draft' : 'Posted',
      narration: doc.narration || '',
      lines:
        (doc.lines || []).length > 0
          ? doc.lines.map((l) => ({
              account: l.account?._id || l.account || '',
              debit: l.debit > 0 ? l.debit : '',
              credit: l.credit > 0 ? l.credit : '',
              lineNarration: l.lineNarration || '',
            }))
          : [createEmptyJournalLine(), createEmptyJournalLine()],
      partyType: doc.partyType || (activeTab === 'payments' ? 'supplier' : 'customer'),
      customer: doc.customer?._id || doc.customer || '',
      supplier: doc.supplier?._id || doc.supplier || '',
      partyName: doc.partyName || '',
      bankAccount: doc.bankAccount?._id || doc.bankAccount || '',
      toBankAccount: doc.toBankAccount?._id || doc.toBankAccount || '',
      contraType: doc.contraType || 'cash_to_bank',
      counterAccount: doc.counterAccount || '',
      paymentMode: doc.paymentMode || 'Bank Transfer (NEFT/RTGS)',
      amount: doc.amount || doc.totalDebit || '',
      allocatedInvoices: doc.allocatedInvoices || [],
      allocatedBills: doc.allocatedBills || [],
    })
    setDocModalOpen(true)
  }

  const validateVoucherForm = () => {
    const errs = {}
    if (activeTab === 'journals') {
      const lines = form.lines || []
      if (lines.length < 2) {
        errs.lines = 'At least two lines (Debit & Credit) are required.'
      } else {
        let sumDr = 0
        let sumCr = 0
        for (let i = 0; i < lines.length; i += 1) {
          const l = lines[i]
          const dr = Number(l.debit || 0)
          const cr = Number(l.credit || 0)
          if (!l.account) {
            errs.lines = `Line ${i + 1}: Select a Chart of Account.`
            break
          }
          if ((dr <= 0 && cr <= 0) || (dr > 0 && cr > 0)) {
            errs.lines = `Line ${i + 1}: Enter either Debit or Credit amount.`
            break
          }
          sumDr += dr
          sumCr += cr
        }
        if (!errs.lines && Math.abs(sumDr - sumCr) > 0.005) {
          errs.lines = `Total Debit (${formatINR(sumDr)}) must equal Total Credit (${formatINR(sumCr)}).`
        }
      }
    } else if (activeTab === 'contras') {
      if (!form.bankAccount) errs.bankAccount = 'Select Source account'
      if (!form.toBankAccount) errs.toBankAccount = 'Select Destination account'
      if (form.bankAccount && form.toBankAccount && form.bankAccount === form.toBankAccount) {
        errs.toBankAccount = 'Destination must differ from Source account'
      }
      if (!form.amount || Number(form.amount) <= 0) errs.amount = 'Enter transfer amount > 0'
    } else {
      if (!form.bankAccount) errs.bankAccount = 'Select Cash/Bank account'
      if (!form.amount || Number(form.amount) <= 0) errs.amount = 'Enter amount > 0'
      if (activeTab === 'payments' && form.partyType === 'supplier' && !form.supplier) {
        errs.supplier = 'Select a supplier'
      }
      if (activeTab === 'receipts' && form.partyType === 'customer' && !form.customer) {
        errs.customer = 'Select a customer'
      }
      if (form.partyType === 'other' && !(form.partyName || '').trim()) {
        errs.partyName = 'Enter party/payee name'
      }
    }

    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    if (!validateVoucherForm()) return

    setSaving(true)
    setModalError('')
    try {
      if (activeTab === 'journals') {
        const payload = {
          entryDate: form.entryDate || undefined,
          reference: form.reference || '',
          company: form.company || undefined,
          status: form.status,
          narration: form.narration || '',
          lines: (form.lines || []).map((l) => ({
            account: l.account,
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            lineNarration: l.lineNarration || '',
          })),
        }
        if (editingDoc) await accountingService.updateJournal(editingDoc._id, payload)
        else await accountingService.createJournal(payload)
      } else if (activeTab === 'payments') {
        const payload = {
          entryDate: form.entryDate || undefined,
          reference: form.reference || '',
          company: form.company || undefined,
          status: form.status,
          partyType: form.partyType,
          supplier: form.partyType === 'supplier' ? form.supplier : undefined,
          partyName: form.partyName || '',
          bankAccount: form.bankAccount,
          counterAccount: form.counterAccount || undefined,
          paymentMode: form.paymentMode,
          amount: Number(form.amount),
          allocatedBills: (form.allocatedBills || []).map((b) => ({
            purchase: b.purchase,
            amountAllocated: Number(b.amountAllocated),
          })),
          narration: form.narration || '',
        }
        if (editingDoc) await accountingService.updatePayment(editingDoc._id, payload)
        else await accountingService.createPayment(payload)
      } else if (activeTab === 'receipts') {
        const payload = {
          entryDate: form.entryDate || undefined,
          reference: form.reference || '',
          company: form.company || undefined,
          status: form.status,
          partyType: form.partyType,
          customer: form.partyType === 'customer' ? form.customer : undefined,
          partyName: form.partyName || '',
          bankAccount: form.bankAccount,
          counterAccount: form.counterAccount || undefined,
          paymentMode: form.paymentMode,
          amount: Number(form.amount),
          allocatedInvoices: (form.allocatedInvoices || []).map((inv) => ({
            invoice: inv.invoice,
            amountAllocated: Number(inv.amountAllocated),
          })),
          narration: form.narration || '',
        }
        if (editingDoc) await accountingService.updateReceipt(editingDoc._id, payload)
        else await accountingService.createReceipt(payload)
      } else if (activeTab === 'contras') {
        const payload = {
          entryDate: form.entryDate || undefined,
          reference: form.reference || '',
          company: form.company || undefined,
          status: form.status,
          contraType: form.contraType,
          bankAccount: form.bankAccount,
          toBankAccount: form.toBankAccount,
          amount: Number(form.amount),
          narration: form.narration || '',
        }
        if (editingDoc) await accountingService.updateContra(editingDoc._id, payload)
        else await accountingService.createContra(payload)
      }

      setDocModalOpen(false)
      setSuccess(editingDoc ? 'Voucher updated successfully.' : 'Accounting voucher saved.')
      fetchRecords(editingDoc ? pagination.page : 1)
      loadLookups()
    } catch (err) {
      setModalError(err?.response?.data?.message || 'Failed to save accounting voucher.')
    } finally {
      setSaving(false)
    }
  }

  const handleOpenView = async (doc) => {
    try {
      const res = await accountingService.getVoucherById(doc._id)
      const d = res.data?.data || {}
      setDetailState({ open: true, doc: d.record || doc, auditLogs: d.auditLogs || [] })
    } catch {
      setDetailState({ open: true, doc, auditLogs: [] })
    }
  }

  const handlePostDraft = async (doc) => {
    setBusyId(doc._id)
    setError('')
    try {
      const res = await accountingService.postVoucher(doc._id)
      setSuccess(res.data?.message || `Voucher ${doc.entryNumber} posted.`)
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to post voucher.')
    } finally {
      setBusyId('')
    }
  }

  const handleDeleteDraft = async (doc) => {
    setBusyId(doc._id)
    setError('')
    try {
      const fn = {
        journals: accountingService.deleteJournal,
        payments: accountingService.deletePayment,
        receipts: accountingService.deleteReceipt,
        contras: accountingService.deleteContra,
      }[activeTab]
      const res = await fn(doc._id)
      setSuccess(res.data?.message || 'Draft deleted.')
      fetchRecords(pagination.page)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete draft.')
    } finally {
      setBusyId('')
    }
  }

  const handleConfirmReverse = async (e) => {
    e.preventDefault()
    if (!reverseModal.doc) return
    setReverseModal((m) => ({ ...m, saving: true, error: '' }))
    try {
      const res = await accountingService.reverseVoucher(reverseModal.doc._id, {
        reason: reverseModal.reason.trim() || `Reversal of ${reverseModal.doc.entryNumber}`,
      })
      setReverseModal({ open: false, doc: null, reason: '', saving: false, error: '' })
      setSuccess(res.data?.message || 'Reversal entry posted.')
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setReverseModal((m) => ({
        ...m,
        saving: false,
        error: err?.response?.data?.message || 'Failed to reverse voucher.',
      }))
    }
  }

  const handleSyncModulePayments = async () => {
    setSyncing(true)
    setError('')
    try {
      const res = await accountingService.syncModulePayments()
      setSuccess(res.data?.message || 'Synced module payments with Accounting.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to sync Sales & Purchase payments.')
    } finally {
      setSyncing(false)
    }
  }

  const kpis = useMemo(() => {
    if (activeTab === 'ledger') {
      if (ledgerMode === 'summary' && ledgerSummary) {
        return [
          { label: 'Total Ledgers', val: ledgerSummary.accounts?.length || 0 },
          { label: 'Period Debits', val: formatINR(ledgerSummary.totals?.totalDebit) },
          { label: 'Period Credits', val: formatINR(ledgerSummary.totals?.totalCredit) },
        ]
      }
      return [
        {
          label: 'Opening Balance',
          val: ledgerReport ? `${formatINR(ledgerReport.openingBalance)} ${ledgerReport.openingType}` : '—',
        },
        { label: 'Total Debit', val: ledgerReport ? formatINR(ledgerReport.totalDebit) : '—' },
        { label: 'Total Credit', val: ledgerReport ? formatINR(ledgerReport.totalCredit) : '—' },
        {
          label: 'Closing Balance',
          val: ledgerReport ? `${formatINR(ledgerReport.closingBalance)} ${ledgerReport.closingType}` : '—',
        },
      ]
    }
    return [
      { label: 'Total Vouchers', val: summary.total || 0 },
      { label: 'Posted Entries', val: summary.postedCount || 0 },
      { label: 'Drafts Pending', val: summary.draftCount || 0 },
      { label: 'Posted Value', val: formatINR(summary.totalAmount || 0) },
    ]
  }, [activeTab, ledgerMode, ledgerReport, ledgerSummary, summary])

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Accounting & Double-Entry Ledger
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Journal Entries → Payments, Receipts & Contra → Real-Time Chart of Accounts Ledger
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canApprove && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSyncModulePayments}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                title="Sync unlinked Sales receipts and Purchase payments cleanly without duplicates"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync Sales & Purchase
              </button>
            )}
            {activeTab !== 'ledger' ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                {activeTab === 'journals'
                  ? 'New Journal'
                  : activeTab === 'payments'
                  ? 'New Payment'
                  : activeTab === 'receipts'
                  ? 'New Receipt'
                  : 'New Contra'}
              </button>
            ) : (
              ledgerReport && (
                <button
                  type="button"
                  onClick={() => setPrintState({ open: true, mode: 'ledger', doc: null })}
                  className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
                >
                  <Printer className="h-4 w-4" />
                  Print / Export Ledger
                </button>
              )
            )}
          </div>
        </div>

        {/* Scrollable Tabs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 min-w-max">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-navy-800 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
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
              <p className="text-base sm:text-xl font-bold text-navy-900 mt-1 tabular-nums truncate">
                {k.val}
              </p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="card p-3 sm:p-4 space-y-3">
          {activeTab === 'ledger' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
              <div className="lg:col-span-2 min-w-0">
                <label className="text-[11px] font-medium text-slate-500 block mb-1">
                  Ledger View & Account (Masters)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={ledgerMode}
                    onChange={(e) => setLedgerMode(e.target.value)}
                    className="input-field py-2 px-3 text-xs sm:w-44"
                  >
                    <option value="account">Account Statement</option>
                    <option value="summary">All Ledgers Summary</option>
                  </select>
                  {ledgerMode === 'account' && (
                    <select
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="input-field py-2 px-3 text-xs flex-1 min-w-0"
                    >
                      <option value="">Select Ledger Account...</option>
                      {(lookups.accounts || []).map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.code} — {a.name} ({a.accountType})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-500 block mb-1">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="input-field py-2 px-2.5 text-xs"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-500 block mb-1">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="input-field py-2 px-2.5 text-xs"
                />
              </div>

              {ledgerMode === 'account' && (
                <div>
                  <label className="text-[11px] font-medium text-slate-500 block mb-1">
                    Voucher Filter
                  </label>
                  <select
                    value={ledgerVoucherType}
                    onChange={(e) => setLedgerVoucherType(e.target.value)}
                    className="input-field py-2 px-2.5 text-xs"
                  >
                    <option value="all">All Types</option>
                    <option value="journal">Journal</option>
                    <option value="payment">Payment</option>
                    <option value="receipt">Receipt</option>
                    <option value="contra">Contra</option>
                    <option value="reversal">Reversal</option>
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center">
              <div className="relative lg:col-span-2 min-w-0">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search voucher #, party, ref, narration..."
                  className="input-field py-2 pl-9 pr-3 text-xs sm:text-sm"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field py-2 px-2.5 text-xs sm:text-sm"
              >
                <option value="all">All Status</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                className="input-field py-2 px-2.5 text-xs"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                className="input-field py-2 px-2.5 text-xs"
              />
              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':')
                  setSortBy(sb)
                  setSortOrder(so)
                }}
                className="input-field py-2 px-2.5 text-xs sm:text-sm"
              >
                <option value="date:desc">Newest First</option>
                <option value="date:asc">Oldest First</option>
                <option value="amount:desc">Amount High → Low</option>
                <option value="amount:asc">Amount Low → High</option>
                <option value="number:asc">Voucher # A → Z</option>
              </select>
            </div>
          )}
        </div>

        {/* Main Data Card */}
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-10 flex justify-center">
              <LoadingSpinner />
            </div>
          ) : activeTab === 'ledger' ? (
            ledgerMode === 'summary' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Code / Account</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4 text-right">Opening</th>
                      <th className="py-3 px-4 text-right">Debit</th>
                      <th className="py-3 px-4 text-right">Credit</th>
                      <th className="py-3 px-4 text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {(ledgerSummary?.accounts || []).map((a) => (
                      <tr
                        key={a._id}
                        className="hover:bg-slate-50/70 cursor-pointer"
                        onClick={() => {
                          setSelectedAccountId(a._id)
                          setLedgerMode('account')
                        }}
                      >
                        <td className="py-3 px-4 font-semibold text-navy-900">
                          {a.code} — {a.name}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{a.accountType}</td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          {formatINR(a.openingBalance)} {a.openingType}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{formatINR(a.totalDebit)}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{formatINR(a.totalCredit)}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">
                          {formatINR(a.closingBalance)} {a.closingType}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : !ledgerReport || (ledgerReport.entries || []).length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                No posted ledger movements for this account in the selected date range.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100">
                  {ledgerReport.entries.map((row) => (
                    <div key={row._id} className="p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900">{row.entryNumber}</span>
                        <span className="text-[11px] text-slate-500">{formatDate(row.entryDate)}</span>
                      </div>
                      <p className="text-xs text-slate-600">{row.narration || row.reference || row.voucherType}</p>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span>
                          {Number(row.debit) > 0
                            ? `Dr ${formatINR(row.debit)}`
                            : `Cr ${formatINR(row.credit)}`}
                        </span>
                        <span className="font-bold text-navy-900 tabular-nums">
                          Bal: {formatINR(row.runningBalance)} {row.runningType}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Voucher #</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Particulars / Narration</th>
                        <th className="py-3 px-4 text-right">Debit (₹)</th>
                        <th className="py-3 px-4 text-right">Credit (₹)</th>
                        <th className="py-3 px-4 text-right">Running Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {ledgerReport.entries.map((row) => (
                        <tr key={row._id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(row.entryDate)}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{row.entryNumber}</td>
                          <td className="py-3 px-4 capitalize text-slate-600">{row.voucherType}</td>
                          <td className="py-3 px-4 text-slate-700 max-w-xs truncate">
                            {row.narration || row.reference || row.partyName || '—'}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-medium">
                            {Number(row.debit) > 0 ? formatINR(row.debit) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-medium">
                            {Number(row.credit) > 0 ? formatINR(row.credit) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-bold text-navy-900 whitespace-nowrap">
                            {formatINR(row.runningBalance)} {row.runningType}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : records.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">No vouchers found</p>
              <p className="text-xs text-slate-500">
                Click the primary action button above to create a new {activeTab.slice(0, -1)} voucher.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-slate-100">
                {records.map((doc) => (
                  <div key={doc._id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{doc.entryNumber}</p>
                        <p className="text-xs text-slate-600 truncate">
                          {doc.partyName || doc.narration || 'General Double-Entry'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${statusBadgeClass(
                          doc.status
                        )}`}
                      >
                        {doc.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{formatDate(doc.entryDate)}</span>
                      <span className="font-bold text-navy-900 tabular-nums">{formatINR(doc.totalDebit)}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {doc.status === 'Draft' && canApprove && (
                          <button
                            type="button"
                            disabled={busyId === doc._id}
                            onClick={() => handlePostDraft(doc)}
                            className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Post
                          </button>
                        )}
                        {doc.status === 'Posted' && doc.voucherType !== 'reversal' && canApprove && (
                          <button
                            type="button"
                            onClick={() =>
                              setReverseModal({ open: true, doc, reason: '', saving: false, error: '' })
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="h-3 w-3" /> Reverse
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenView(doc)}
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintState({ open: true, mode: 'voucher', doc })}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                          title="Print / Download"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {doc.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                            title="Edit Draft"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {doc.status !== 'Posted' && doc.status !== 'Reversed' && isAdmin && (
                          <button
                            type="button"
                            disabled={busyId === doc._id}
                            onClick={() => handleDeleteDraft(doc)}
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                            title="Delete Draft"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Voucher #</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Party / Particulars</th>
                      <th className="py-3 px-4">Account / Mode</th>
                      <th className="py-3 px-4 text-right">Amount (₹)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {records.map((doc) => (
                      <tr key={doc._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="font-bold text-slate-900">{doc.entryNumber}</p>
                          {doc.reference && (
                            <p className="text-[11px] text-slate-500">Ref: {doc.reference}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                          {formatDate(doc.entryDate)}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <p className="font-medium text-slate-900 truncate">
                            {doc.partyName || `${doc.lines?.length || 0} Ledger Lines`}
                          </p>
                          {doc.narration && (
                            <p className="text-[11px] text-slate-500 truncate">{doc.narration}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <p className="truncate">{doc.bankAccountName || 'Double-Entry Journal'}</p>
                          {doc.paymentMode && (
                            <p className="text-[11px] text-slate-400">{doc.paymentMode}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900 whitespace-nowrap">
                          {formatINR(doc.totalDebit)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass(
                              doc.status
                            )}`}
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {doc.status === 'Draft' && canApprove && (
                              <button
                                type="button"
                                disabled={busyId === doc._id}
                                onClick={() => handlePostDraft(doc)}
                                className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Post
                              </button>
                            )}
                            {doc.status === 'Posted' && doc.voucherType !== 'reversal' && canApprove && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReverseModal({ open: true, doc, reason: '', saving: false, error: '' })
                                }
                                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                title="Create Reversal Entry"
                              >
                                <RotateCcw className="h-3 w-3" /> Reverse
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenView(doc)}
                              className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100"
                              title="View"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintState({ open: true, mode: 'voucher', doc })}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                              title="Print"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            {doc.status === 'Draft' && (
                              <button
                                type="button"
                                onClick={() => openEditModal(doc)}
                                className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                                title="Edit Draft"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {doc.status !== 'Posted' && doc.status !== 'Reversed' && isAdmin && (
                              <button
                                type="button"
                                disabled={busyId === doc._id}
                                onClick={() => handleDeleteDraft(doc)}
                                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
                                title="Delete Draft"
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
            </>
          )}

          {/* Pagination */}
          {activeTab !== 'ledger' && pagination.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} · {pagination.total} record(s)
              </span>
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

      {/* Create / Edit Voucher Modal */}
      <AccountingVoucherModal
        open={docModalOpen}
        stage={activeTab}
        isEditing={Boolean(editingDoc)}
        form={form}
        setForm={setForm}
        errors={formErrors}
        serverError={modalError}
        onClearServerError={() => setModalError('')}
        saving={saving}
        lookups={lookups}
        onSubmit={handleFormSubmit}
        onClose={() => setDocModalOpen(false)}
      />

      {/* View Detail & Audit Modal */}
      <AccountingDetailModal
        open={detailState.open}
        doc={detailState.doc}
        auditLogs={detailState.auditLogs}
        onClose={() => setDetailState({ open: false, doc: null, auditLogs: [] })}
        onPrint={(doc) => {
          setDetailState({ open: false, doc: null, auditLogs: [] })
          setPrintState({ open: true, mode: 'voucher', doc })
        }}
      />

      {/* Print / Export Modal */}
      <AccountingPrintModal
        open={printState.open}
        mode={printState.mode}
        doc={printState.doc}
        ledgerReport={ledgerReport}
        defaultCompany={lookups.companies?.[0]}
        onClose={() => setPrintState({ open: false, mode: 'voucher', doc: null })}
      />

      {/* Reversal Entry Confirmation Modal */}
      {reverseModal.open && reverseModal.doc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-base font-bold text-slate-900">
                Reverse Voucher {reverseModal.doc.entryNumber}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Creates an offsetting REV entry without deleting posted financial history.
              </p>
            </div>
            <form onSubmit={handleConfirmReverse} className="p-5 space-y-4">
              {reverseModal.error && (
                <Alert
                  type="error"
                  message={reverseModal.error}
                  onClose={() => setReverseModal((m) => ({ ...m, error: '' }))}
                />
              )}
              <div>
                <label className="label text-xs sm:text-sm">Reversal Reason</label>
                <input
                  type="text"
                  value={reverseModal.reason}
                  onChange={(e) => setReverseModal((m) => ({ ...m, reason: e.target.value }))}
                  placeholder={`Reversal of ${reverseModal.doc.entryNumber}`}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReverseModal({ open: false, doc: null, reason: '', saving: false, error: '' })}
                  className="btn-secondary py-2 px-4 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={reverseModal.saving} className="btn-primary py-2 px-4 text-xs">
                  {reverseModal.saving ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default AccountingPage
