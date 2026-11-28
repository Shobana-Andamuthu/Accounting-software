import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Landmark,
  Wallet,
  Plus,
  Search,
  Filter,
  FileText,
  IndianRupee,
  Calendar,
  Building2,
  Trash2,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  CreditCard,
  Eye,
  Edit2,
  X,
  Loader2,
  ArrowRightLeft,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Check,
  Receipt,
  Scale,
  SlidersHorizontal,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import bankingService from '../services/bankingService'

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const PAYMENT_MODES = ['NEFT/RTGS', 'UPI', 'Cheque', 'Cash', 'Card', 'Net Banking', 'IMPS']

const CashBankPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const validTabs = useMemo(() => ['accounts', 'receipts', 'payments', 'transfers', 'reconciliation'], [])
  const initialTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'accounts'
  const [activeTab, setActiveTab] = useState(initialTab)

  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam, activeTab, validTabs])

  const handleTabChange = (newTab) => {
    setActiveTab(newTab)
    setSearchParams({ tab: newTab })
  }

  // Data states
  const [loading, setLoading] = useState(true)
  const [overview, setOverview] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Filters
  const [search, setSearch] = useState('')
  const [accountFilter, setAccountFilter] = useState('all')
  const [modeFilter, setModeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  // Account Modal State
  const [showAccountModal, setShowAccountModal] = useState(false)
  const [editingAccountId, setEditingAccountId] = useState(null)
  const [savingAccount, setSavingAccount] = useState(false)
  const [accountForm, setAccountForm] = useState({
    accountName: '',
    accountType: 'bank',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branch: '',
    openingBalance: '',
    description: '',
  })

  // Transaction Modal State (Handles Receipt, Payment, Transfer)
  const [showTxnModal, setShowTxnModal] = useState(false)
  const [savingTxn, setSavingTxn] = useState(false)
  const [txnForm, setTxnForm] = useState({
    type: 'receipt', // 'receipt' | 'payment' | 'transfer'
    transactionDate: new Date().toISOString().split('T')[0],
    accountId: '',
    toAccountId: '',
    amount: '',
    partyName: '',
    partyType: 'customer',
    paymentMode: 'NEFT/RTGS',
    referenceNumber: '',
    category: '',
    description: '',
    reconciliationStatus: 'cleared',
  })

  // View Transaction Voucher Modal
  const [viewingTxn, setViewingTxn] = useState(null)

  // Reconciliation State
  const [selectedReconcileAccountId, setSelectedReconcileAccountId] = useState('')
  const [stmtBalanceInput, setStmtBalanceInput] = useState('')
  const [selectedClearedIds, setSelectedClearedIds] = useState([])
  const [savingReconciliation, setSavingReconciliation] = useState(false)
  const [reconciliationResult, setReconciliationResult] = useState(null)

  // Fetch all banking data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      let typeFilter = undefined
      if (activeTab === 'receipts') typeFilter = 'receipt'
      else if (activeTab === 'payments') typeFilter = 'payment'
      else if (activeTab === 'transfers') typeFilter = 'transfer'

      const [ovRes, accRes, txnRes] = await Promise.all([
        bankingService.getBankingOverview(),
        bankingService.getAccounts(),
        bankingService.getTransactions({
          type: typeFilter,
          accountId: accountFilter !== 'all' ? accountFilter : undefined,
          paymentMode: modeFilter !== 'all' ? modeFilter : undefined,
          reconciliationStatus: statusFilter !== 'all' ? statusFilter : undefined,
          search: search || undefined,
        }),
      ])

      setOverview(ovRes.data?.data || null)
      const fetchedAccounts = accRes.data?.data || []
      setAccounts(fetchedAccounts)
      setTransactions(txnRes.data?.data || [])

      if (!selectedReconcileAccountId && fetchedAccounts.length > 0) {
        const firstBank = fetchedAccounts.find((a) => a.accountType !== 'cash') || fetchedAccounts[0]
        setSelectedReconcileAccountId(firstBank._id)
        setStmtBalanceInput(firstBank.statementBalance !== undefined ? String(firstBank.statementBalance) : '')
      }
    } catch (err) {
      console.error('Failed to fetch banking data:', err)
      setError(err.response?.data?.message || 'Failed to load cash & bank records.')
    } finally {
      setLoading(false)
    }
  }, [activeTab, accountFilter, modeFilter, statusFilter, search, selectedReconcileAccountId])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Open Create Account Modal
  const handleOpenCreateAccount = () => {
    setEditingAccountId(null)
    setAccountForm({
      accountName: '',
      accountType: 'bank',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branch: '',
      openingBalance: '',
      description: '',
    })
    setShowAccountModal(true)
  }

  // Open Edit Account Modal
  const handleOpenEditAccount = (acc) => {
    setEditingAccountId(acc._id)
    setAccountForm({
      accountName: acc.accountName || '',
      accountType: acc.accountType || 'bank',
      bankName: acc.bankName || '',
      accountNumber: acc.accountNumber || '',
      ifscCode: acc.ifscCode || '',
      branch: acc.branch || '',
      openingBalance: acc.openingBalance || 0,
      description: acc.description || '',
    })
    setShowAccountModal(true)
  }

  // Open Transaction Modal
  const handleOpenCreateTxn = (defaultType = 'receipt', defaultAccId = '') => {
    const accId = defaultAccId || accounts[0]?._id || ''
    const otherAcc = accounts.find((a) => a._id !== accId)?._id || ''

    setTxnForm({
      type: defaultType,
      transactionDate: new Date().toISOString().split('T')[0],
      accountId: accId,
      toAccountId: otherAcc,
      amount: '',
      partyName: defaultType === 'transfer' ? 'Internal Transfer' : '',
      partyType: defaultType === 'receipt' ? 'customer' : defaultType === 'payment' ? 'supplier' : 'internal',
      paymentMode: defaultType === 'transfer' ? 'Cash' : 'NEFT/RTGS',
      referenceNumber: '',
      category: defaultType === 'receipt' ? 'Customer Collection' : defaultType === 'payment' ? 'Vendor Payment' : 'Contra Transfer',
      description: '',
      reconciliationStatus: 'cleared',
    })
    setShowTxnModal(true)
  }

  // Save Account
  const handleSaveAccount = async (e) => {
    e.preventDefault()
    if (!accountForm.accountName.trim()) {
      setError('Account name is required')
      return
    }

    try {
      setSavingAccount(true)
      setError(null)

      if (editingAccountId) {
        await bankingService.updateAccount(editingAccountId, accountForm)
        setSuccess('Account updated successfully!')
      } else {
        await bankingService.createAccount(accountForm)
        setSuccess(`Account "${accountForm.accountName}" created successfully!`)
      }

      setShowAccountModal(false)
      fetchData()
    } catch (err) {
      console.error('Failed to save account:', err)
      setError(err.response?.data?.message || 'Failed to save account.')
    } finally {
      setSavingAccount(false)
    }
  }

  // Delete Account
  const handleDeleteAccount = async (acc) => {
    if (!window.confirm(`Are you sure you want to delete account "${acc.accountName}"?`)) {
      return
    }

    try {
      setError(null)
      await bankingService.deleteAccount(acc._id)
      setSuccess(`Account "${acc.accountName}" deleted.`)
      fetchData()
    } catch (err) {
      console.error('Failed to delete account:', err)
      setError(err.response?.data?.message || 'Failed to delete account.')
    }
  }

  // Save Transaction
  const handleSaveTxn = async (e) => {
    e.preventDefault()
    if (!txnForm.amount || parseFloat(txnForm.amount) <= 0) {
      setError('Please enter a valid transaction amount')
      return
    }
    if (!txnForm.accountId) {
      setError('Please select an account')
      return
    }
    if (txnForm.type === 'transfer' && (!txnForm.toAccountId || txnForm.toAccountId === txnForm.accountId)) {
      setError('Please select a distinct destination account for transfer')
      return
    }

    try {
      setSavingTxn(true)
      setError(null)

      await bankingService.createTransaction(txnForm)
      setSuccess(`${txnForm.type.toUpperCase()} recorded successfully!`)
      setShowTxnModal(false)
      fetchData()
    } catch (err) {
      console.error('Failed to record transaction:', err)
      setError(err.response?.data?.message || 'Failed to record transaction.')
    } finally {
      setSavingTxn(false)
    }
  }

  // Delete Transaction
  const handleDeleteTxn = async (t) => {
    if (!window.confirm(`Are you sure you want to delete transaction ${t.transactionNumber} (${formatINR(t.amount)})? Account balance will be reversed.`)) {
      return
    }

    try {
      setError(null)
      await bankingService.deleteTransaction(t._id)
      setSuccess(`Transaction ${t.transactionNumber} deleted and balance reverted.`)
      fetchData()
    } catch (err) {
      console.error('Failed to delete transaction:', err)
      setError(err.response?.data?.message || 'Failed to delete transaction.')
    }
  }

  // Active account being reconciled
  const activeReconcileAccount = useMemo(() => {
    return accounts.find((a) => a._id === selectedReconcileAccountId) || null
  }, [accounts, selectedReconcileAccountId])

  // Transactions belonging to the active reconcile account
  const reconcileAccountTxns = useMemo(() => {
    if (!selectedReconcileAccountId) return []
    return transactions.filter(
      (t) =>
        t.account?._id === selectedReconcileAccountId ||
        t.account === selectedReconcileAccountId ||
        t.toAccount?._id === selectedReconcileAccountId ||
        t.toAccount === selectedReconcileAccountId
    )
  }, [transactions, selectedReconcileAccountId])

  // Uncleared transactions for BRS
  const unclearedBRSTxns = useMemo(() => {
    return reconcileAccountTxns.filter((t) => t.reconciliationStatus === 'uncleared')
  }, [reconcileAccountTxns])

  // Execute Reconciliation
  const handleExecuteReconciliation = async (e) => {
    e.preventDefault()
    if (!selectedReconcileAccountId) return

    try {
      setSavingReconciliation(true)
      setError(null)

      const res = await bankingService.reconcileAccount({
        accountId: selectedReconcileAccountId,
        statementBalance: parseFloat(stmtBalanceInput) || 0,
        clearedTransactionIds: selectedClearedIds,
        reconciliationDate: new Date().toISOString(),
      })

      setReconciliationResult(res.data?.data)
      setSuccess('Bank reconciliation updated successfully!')
      setSelectedClearedIds([])
      fetchData()
    } catch (err) {
      console.error('Reconciliation error:', err)
      setError(err.response?.data?.message || 'Failed to update reconciliation.')
    } finally {
      setSavingReconciliation(false)
    }
  }

  // Toggle selection for clearing in BRS
  const handleToggleClearedSelection = (id) => {
    setSelectedClearedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  return (
    <DashboardLayout>
      <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError(null)} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess(null)} />}

        {/* ── Page Header (Consistent with Inventory & Purchases) ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-blue-50 text-blue-700 rounded-xl flex-shrink-0">
              <Landmark className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Cash & Bank Management
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 truncate mt-0.5">
                Manage bank & cash drawers, customer receipts, vendor payments, contra fund transfers & bank reconciliation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap flex-shrink-0">
            <button
              onClick={() => handleOpenCreateTxn('transfer')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs sm:text-sm font-semibold transition active:scale-[0.98]"
            >
              <ArrowRightLeft className="h-4 w-4" />
              <span>⇄ Fund Transfer</span>
            </button>

            <button
              onClick={() => handleOpenCreateTxn('payment')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs sm:text-sm font-semibold transition active:scale-[0.98]"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>- Record Payment</span>
            </button>

            <button
              onClick={() => handleOpenCreateTxn('receipt')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition active:scale-[0.98]"
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span>+ Record Receipt</span>
            </button>
          </div>
        </div>

        {/* ── KPI Summary Cards (Responsive: 2 cols on mobile, 4 cols on desktop) ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {/* Card 1: Total Liquid Funds */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-blue-50 text-blue-700 rounded-lg flex-shrink-0">
              <Landmark className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Total Liquid Funds
              </span>
              <span className="text-sm sm:text-lg font-bold text-slate-900 truncate block">
                {formatINR(overview?.totalLiquidBalance || 0)}
              </span>
              <span className="text-[10px] text-blue-600 font-semibold block truncate">
                {accounts.length} Active Accounts
              </span>
            </div>
          </div>

          {/* Card 2: In Bank Accounts */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-indigo-50 text-indigo-700 rounded-lg flex-shrink-0">
              <CreditCard className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Bank Deposits & OD
              </span>
              <span className="text-sm sm:text-lg font-bold text-indigo-700 truncate block">
                {formatINR(overview?.totalBankBalance || 0)}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                Cheques & Digital Funds
              </span>
            </div>
          </div>

          {/* Card 3: In Cash in Hand */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-emerald-50 text-emerald-700 rounded-lg flex-shrink-0">
              <Wallet className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Cash in Drawers
              </span>
              <span className="text-sm sm:text-lg font-bold text-emerald-700 truncate block">
                {formatINR(overview?.totalCashBalance || 0)}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                Petty Cash & Counter
              </span>
            </div>
          </div>

          {/* Card 4: Uncleared for BRS */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-amber-50 text-amber-700 rounded-lg flex-shrink-0">
              <Scale className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Uncleared BRS Items
              </span>
              <span className="text-sm sm:text-lg font-bold text-amber-700 truncate block">
                {formatINR(overview?.unclearedAmount || 0)}
              </span>
              <span className="text-[10px] text-amber-600 block truncate font-semibold">
                {overview?.unclearedCount || 0} In-Transit Cheques
              </span>
            </div>
          </div>
        </div>

        {/* ── Navigation Tabs ── */}
        <div className="border-b border-slate-200 overflow-x-auto">
          <nav className="flex space-x-4 sm:space-x-8 min-w-max pb-0.5">
            <button
              onClick={() => handleTabChange('accounts')}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'accounts'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Landmark className="h-4 w-4" />
              <span>Accounts & Balances</span>
              <span className="px-1.5 py-0.2 bg-blue-50 text-blue-700 rounded-full text-[11px] font-bold">
                {accounts.length}
              </span>
            </button>

            <button
              onClick={() => handleTabChange('receipts')}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'receipts'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
              <span>Receipts (Inward)</span>
            </button>

            <button
              onClick={() => handleTabChange('payments')}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'payments'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <ArrowUpRight className="h-4 w-4 text-rose-600" />
              <span>Payments (Outward)</span>
            </button>

            <button
              onClick={() => handleTabChange('transfers')}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'transfers'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <ArrowRightLeft className="h-4 w-4 text-indigo-600" />
              <span>Contra Transfers</span>
            </button>

            <button
              onClick={() => handleTabChange('reconciliation')}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'reconciliation'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Scale className="h-4 w-4 text-amber-600" />
              <span>Bank Reconciliation (BRS)</span>
            </button>
          </nav>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: CASH & BANK ACCOUNTS & BALANCES
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'accounts' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">Configured Accounts</h3>
                <p className="text-xs sm:text-sm text-slate-500">Live ledger balances across banks, credit lines, and cash drawers</p>
              </div>
              <button
                onClick={handleOpenCreateAccount}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition active:scale-[0.98] self-start sm:self-auto"
              >
                <Plus className="h-4 w-4" />
                <span>+ Add Account</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {accounts.map((acc) => (
                <div
                  key={acc._id}
                  className="bg-white p-4 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-4 hover:border-blue-200 hover:shadow-sm transition"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`p-2.5 rounded-xl flex-shrink-0 ${
                            acc.accountType === 'cash'
                              ? 'bg-emerald-50 text-emerald-700'
                              : acc.accountType === 'overdraft'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {acc.accountType === 'cash' ? (
                            <Wallet className="h-5 w-5" />
                          ) : (
                            <Landmark className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-slate-900 text-sm sm:text-base leading-tight truncate">
                            {acc.accountName}
                          </h4>
                          <span className="text-xs text-slate-500 block truncate mt-0.5">
                            {acc.bankName || 'Cash in Hand'}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase flex-shrink-0 tracking-wide ${
                          acc.accountType === 'cash'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : acc.accountType === 'overdraft'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {acc.accountType}
                      </span>
                    </div>

                    {/* Account Meta details with clean padding and zero overlap */}
                    <div className="grid grid-cols-2 gap-3 bg-slate-50/90 p-3 rounded-xl border border-slate-200/60">
                      <div className="min-w-0">
                        <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider mb-1">
                          Account / Ref #
                        </span>
                        <span className="font-mono text-xs sm:text-sm font-bold text-slate-800 tracking-wide block truncate">
                          {acc.accountNumber || '—'}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-slate-500 block text-[11px] font-semibold uppercase tracking-wider mb-1">
                          IFSC / Branch
                        </span>
                        <span className="font-mono text-xs sm:text-sm font-bold text-slate-800 tracking-wide block truncate">
                          {acc.ifscCode || acc.branch || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Balance Display */}
                    <div className="pt-1">
                      <span className="text-xs text-slate-500 block font-medium">Current Book Balance</span>
                      <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 block tracking-tight mt-0.5">
                        {formatINR(acc.currentBalance)}
                      </span>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-between pt-3.5 border-t border-slate-100 gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenCreateTxn('receipt', acc._id)}
                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold transition active:scale-95"
                        title="Deposit money into this account"
                      >
                        + Deposit
                      </button>
                      <button
                        onClick={() => handleOpenCreateTxn('transfer', acc._id)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold transition active:scale-95"
                        title="Transfer to another account"
                      >
                        ⇄ Transfer
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenEditAccount(acc)}
                        className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition active:scale-95"
                        title="Edit Account Details"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteAccount(acc)}
                        className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition active:scale-95"
                        title="Delete Account"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2, 3, 4: TRANSACTIONS LIST (RECEIPTS, PAYMENTS, TRANSFERS)
            ══════════════════════════════════════════════════════════════ */}
        {(activeTab === 'receipts' || activeTab === 'payments' || activeTab === 'transfers') && (
          <div className="space-y-4">
            {/* Filter Bar (Responsive for 360px - 1280px) */}
            <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                {/* Search */}
                <div className="relative sm:col-span-2">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search transaction #, party, cheque/UTR #..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Account Filter */}
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="all">All Cash & Bank Accounts</option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.accountName}
                    </option>
                  ))}
                </select>

                {/* Payment Mode Filter */}
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="all">All Payment Modes</option>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs sm:text-sm text-slate-500">Loading banking entries...</p>
              </div>
            ) : transactions.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-800">No {activeTab} recorded yet</h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                  {activeTab === 'receipts'
                    ? 'Record customer receipts, cheque deposits, and inward funds.'
                    : activeTab === 'payments'
                    ? 'Record vendor payouts, bank charges, and outward transfers.'
                    : 'Record contra cash deposits, cash withdrawals and account transfers.'}
                </p>
                <button
                  onClick={() => handleOpenCreateTxn(activeTab === 'transfers' ? 'transfer' : activeTab === 'payments' ? 'payment' : 'receipt')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
                >
                  <Plus className="h-4 w-4" />
                  <span>Record {activeTab.slice(0, -1)}</span>
                </button>
              </div>
            ) : (
              <>
                {/* ── Mobile Cards View (< 768px: 360, 375, 393, 412, 427, 440px) ── */}
                <div className="md:hidden space-y-3">
                  {transactions.map((t) => (
                    <div
                      key={t._id}
                      className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 block truncate">
                            {t.partyName || t.category}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                            <span className="font-mono text-blue-700 bg-blue-50 px-1 rounded">
                              {t.transactionNumber}
                            </span>
                            <span>•</span>
                            <span>{new Date(t.transactionDate).toLocaleDateString('en-IN')}</span>
                          </div>
                        </div>

                        <div className="text-right flex-shrink-0">
                          <span
                            className={`font-bold text-sm sm:text-base block ${
                              t.type === 'receipt'
                                ? 'text-emerald-600'
                                : t.type === 'payment'
                                ? 'text-rose-600'
                                : 'text-indigo-600'
                            }`}
                          >
                            {t.type === 'receipt' ? '+' : t.type === 'payment' ? '-' : '⇄'}{' '}
                            {formatINR(t.amount)}
                          </span>
                          <span
                            className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                              t.reconciliationStatus === 'uncleared'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {t.reconciliationStatus}
                          </span>
                        </div>
                      </div>

                      {/* Details Strip */}
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Account</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {t.account?.accountName || 'Primary Account'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Mode / Ref</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {t.paymentMode} {t.referenceNumber ? `(${t.referenceNumber})` : ''}
                          </span>
                        </div>
                        {t.type === 'transfer' && t.toAccount && (
                          <div className="col-span-2">
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Transferred To</span>
                            <span className="font-medium text-indigo-700 truncate block">
                              {t.toAccount.accountName}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <button
                          onClick={() => setViewingTxn(t)}
                          className="px-2.5 py-1 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg font-semibold flex items-center gap-1 transition shadow-2xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Voucher</span>
                        </button>
                        <button
                          onClick={() => handleDeleteTxn(t)}
                          className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shadow-2xs"
                          title="Delete Transaction"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ── Desktop Table View (>= 768px: 768, 960, 1032, 1280px) ── */}
                <div className="hidden md:block bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-4 whitespace-nowrap">Txn # / Date</th>
                          <th className="py-3 px-4 min-w-[180px] whitespace-nowrap">Party / Description</th>
                          <th className="py-3 px-4 min-w-[160px] whitespace-nowrap">Account Affected</th>
                          <th className="py-3 px-4 whitespace-nowrap">Mode & Reference</th>
                          <th className="py-3 px-4 text-center whitespace-nowrap">BRS Status</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Amount (₹)</th>
                          <th className="py-3 px-4 text-center whitespace-nowrap min-w-[110px]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {transactions.map((t) => (
                          <tr key={t._id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3 px-4 whitespace-nowrap align-middle">
                              <div className="font-semibold text-slate-900 font-mono">
                                {t.transactionNumber}
                              </div>
                              <span className="text-xs text-slate-400 block">
                                {new Date(t.transactionDate).toLocaleDateString('en-IN')}
                              </span>
                            </td>

                            <td className="py-3 px-4 align-middle">
                              <div className="font-semibold text-slate-800 whitespace-nowrap">
                                {t.partyName || t.category}
                              </div>
                              <div className="text-xs text-slate-500 truncate max-w-[220px]">
                                {t.description || t.category}
                              </div>
                            </td>

                            <td className="py-3 px-4 align-middle">
                              <div className="font-medium text-slate-900 whitespace-nowrap">
                                {t.account?.accountName || 'Primary Account'}
                              </div>
                              {t.type === 'transfer' && t.toAccount && (
                                <div className="text-xs text-indigo-700 flex items-center gap-1 font-semibold">
                                  <span>⇄ To:</span>
                                  <span>{t.toAccount.accountName}</span>
                                </div>
                              )}
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap align-middle">
                              <div className="text-slate-800 font-medium">{t.paymentMode}</div>
                              {t.referenceNumber && (
                                <span className="font-mono text-[11px] text-slate-400 block">
                                  Ref: {t.referenceNumber}
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  t.reconciliationStatus === 'cleared' || t.reconciliationStatus === 'reconciled'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {t.reconciliationStatus === 'reconciled'
                                  ? 'Reconciled'
                                  : t.reconciliationStatus === 'cleared'
                                  ? 'Cleared'
                                  : 'Uncleared'}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-right align-middle whitespace-nowrap">
                              <span
                                className={`font-bold text-sm ${
                                  t.type === 'receipt'
                                    ? 'text-emerald-700'
                                    : t.type === 'payment'
                                    ? 'text-rose-700'
                                    : 'text-indigo-700'
                                }`}
                              >
                                {t.type === 'receipt' ? '+' : t.type === 'payment' ? '-' : '⇄'}{' '}
                                {formatINR(t.amount)}
                              </span>
                            </td>

                            <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => setViewingTxn(t)}
                                  className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                  title="View Voucher"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTxn(t)}
                                  className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                  title="Delete & Reverse Balance"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: BANK RECONCILIATION STATEMENT (BRS)
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'reconciliation' && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Bank Reconciliation Statement (BRS)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Reconcile company book ledger balance with official bank passbook / statement
                  </p>
                </div>

                {/* Account Picker */}
                <div className="w-full sm:w-72">
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                    Select Bank Account
                  </label>
                  <select
                    value={selectedReconcileAccountId}
                    onChange={(e) => {
                      setSelectedReconcileAccountId(e.target.value)
                      const acc = accounts.find((a) => a._id === e.target.value)
                      setStmtBalanceInput(acc?.statementBalance !== undefined ? String(acc.statementBalance) : '')
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-semibold focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    {accounts
                      .filter((a) => a.accountType !== 'cash')
                      .map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.accountName} ({formatINR(a.currentBalance)})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {activeReconcileAccount && (
                <>
                  {/* BRS Comparison Metric Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <span className="text-xs text-slate-500 font-semibold block">Company Book Balance</span>
                      <span className="text-lg sm:text-xl font-bold text-slate-900 block mt-1">
                        {formatINR(activeReconcileAccount.currentBalance)}
                      </span>
                      <span className="text-[11px] text-slate-400 mt-0.5 block">As per AccuBooks ledger</span>
                    </div>

                    <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl">
                      <label className="text-xs text-blue-700 font-semibold block mb-1">Bank Statement Balance</label>
                      <input
                        type="number"
                        step="0.01"
                        value={stmtBalanceInput}
                        onChange={(e) => setStmtBalanceInput(e.target.value)}
                        placeholder="Enter statement balance"
                        className="w-full px-2 py-1 text-sm font-bold border border-blue-300 rounded bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <span className="text-[10px] text-blue-600 mt-1 block">From your bank portal/statement</span>
                    </div>

                    <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl">
                      <span className="text-xs text-amber-700 font-semibold block">Uncleared In-Transit</span>
                      <span className="text-lg sm:text-xl font-bold text-amber-900 block mt-1">
                        {formatINR(
                          unclearedBRSTxns.reduce(
                            (acc, t) => (t.type === 'receipt' ? acc + t.amount : acc - t.amount),
                            0
                          )
                        )}
                      </span>
                      <span className="text-[11px] text-amber-700 mt-0.5 block">
                        {unclearedBRSTxns.length} pending cheques/deposits
                      </span>
                    </div>

                    <div
                      className={`p-3.5 rounded-xl border ${
                        Math.abs(
                          (activeReconcileAccount.currentBalance || 0) -
                            (parseFloat(stmtBalanceInput) || 0)
                        ) === 0
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-rose-50 border-rose-200'
                      }`}
                    >
                      <span
                        className={`text-xs font-semibold block ${
                          Math.abs(
                            (activeReconcileAccount.currentBalance || 0) -
                              (parseFloat(stmtBalanceInput) || 0)
                          ) === 0
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        Reconciliation Status
                      </span>
                      <span
                        className={`text-base sm:text-lg font-bold block mt-1 ${
                          Math.abs(
                            (activeReconcileAccount.currentBalance || 0) -
                              (parseFloat(stmtBalanceInput) || 0)
                          ) === 0
                            ? 'text-emerald-900'
                            : 'text-rose-900'
                        }`}
                      >
                        {Math.abs(
                          (activeReconcileAccount.currentBalance || 0) -
                            (parseFloat(stmtBalanceInput) || 0)
                        ) === 0
                          ? '✓ Fully Reconciled'
                          : `Diff: ${formatINR(
                              Math.abs(
                                (activeReconcileAccount.currentBalance || 0) -
                                  (parseFloat(stmtBalanceInput) || 0)
                              )
                            )}`}
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5 block">
                        Last synced:{' '}
                        {activeReconcileAccount.lastReconciledDate
                          ? new Date(activeReconcileAccount.lastReconciledDate).toLocaleDateString('en-IN')
                          : 'Pending'}
                      </span>
                    </div>
                  </div>

                  {/* Uncleared Transactions Clearance Checklist */}
                  <div className="pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-800 text-xs sm:text-sm">
                          Uncleared Transactions ({unclearedBRSTxns.length})
                        </h4>
                        <p className="text-xs text-slate-500">
                          Select transactions that have appeared on your bank statement to mark them cleared/reconciled
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleExecuteReconciliation}
                        disabled={savingReconciliation}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition active:scale-95 disabled:opacity-50"
                      >
                        {savingReconciliation ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-4 w-4" />
                        )}
                        <span>Save & Reconcile Account</span>
                      </button>
                    </div>

                    {unclearedBRSTxns.length === 0 ? (
                      <div className="p-6 bg-slate-50 rounded-xl text-center text-xs text-slate-500">
                        <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                        <span className="font-semibold text-slate-700 block">No uncleared transactions!</span>
                        All cheques, NEFT payments, and customer receipts for this account are marked cleared.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead className="bg-slate-50 text-slate-500 font-semibold text-[11px] uppercase">
                            <tr>
                              <th className="py-2.5 px-3 text-center w-10">Select</th>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3">Type</th>
                              <th className="py-2.5 px-3">Party & Description</th>
                              <th className="py-2.5 px-3">Cheque / UTR #</th>
                              <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {unclearedBRSTxns.map((t) => {
                              const isChecked = selectedClearedIds.includes(t._id)
                              return (
                                <tr
                                  key={t._id}
                                  onClick={() => handleToggleClearedSelection(t._id)}
                                  className={`cursor-pointer transition ${
                                    isChecked ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                                  }`}
                                >
                                  <td className="py-2.5 px-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => {}}
                                      className="h-4 w-4 text-blue-600 rounded border-slate-300"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                                    {new Date(t.transactionDate).toLocaleDateString('en-IN')}
                                  </td>
                                  <td className="py-2.5 px-3 whitespace-nowrap">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                        t.type === 'receipt'
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-rose-50 text-rose-700'
                                      }`}
                                    >
                                      {t.type}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className="font-semibold text-slate-800 block">{t.partyName}</span>
                                    <span className="text-xs text-slate-400 block">{t.description}</span>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                    {t.referenceNumber || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                                    {formatINR(t.amount)}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 1: ADD / EDIT ACCOUNT
            (Responsive 360px - 1280px)
            ══════════════════════════════════════════════════════════════ */}
        {showAccountModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 flex-shrink-0">
                <h3 className="font-bold text-slate-900 text-base">
                  {editingAccountId ? 'Edit Cash / Bank Account' : 'Add Cash / Bank Account'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveAccount} className="p-4 space-y-3.5 text-xs sm:text-sm overflow-y-auto flex-1">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. HDFC Operating A/c, Main Cash Drawer..."
                    value={accountForm.accountName}
                    onChange={(e) => setAccountForm({ ...accountForm, accountName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Account Type</label>
                    <select
                      value={accountForm.accountType}
                      onChange={(e) => setAccountForm({ ...accountForm, accountType: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                    >
                      <option value="bank">Bank Account</option>
                      <option value="cash">Cash in Hand</option>
                      <option value="overdraft">Overdraft / CC</option>
                      <option value="credit_card">Corporate Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Bank Name</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC, SBI, ICICI..."
                      value={accountForm.bankName}
                      onChange={(e) => setAccountForm({ ...accountForm, bankName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Account Number</label>
                    <input
                      type="text"
                      placeholder="e.g. 50200054218890"
                      value={accountForm.accountNumber}
                      onChange={(e) => setAccountForm({ ...accountForm, accountNumber: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">IFSC Code</label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC0000240"
                      value={accountForm.ifscCode}
                      onChange={(e) => setAccountForm({ ...accountForm, ifscCode: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-xs uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Branch</label>
                    <input
                      type="text"
                      placeholder="e.g. R.S. Puram, Coimbatore"
                      value={accountForm.branch}
                      onChange={(e) => setAccountForm({ ...accountForm, branch: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Opening Balance (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={Boolean(editingAccountId)}
                      placeholder="0.00"
                      value={accountForm.openingBalance}
                      onChange={(e) => setAccountForm({ ...accountForm, openingBalance: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Description</label>
                  <textarea
                    rows={2}
                    placeholder="Account purpose or operating guidelines..."
                    value={accountForm.description}
                    onChange={(e) => setAccountForm({ ...accountForm, description: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAccountModal(false)}
                    className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition disabled:opacity-50"
                  >
                    {savingAccount ? 'Saving...' : editingAccountId ? 'Update Account' : 'Save Account'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 2: RECORD TRANSACTION (RECEIPT, PAYMENT, CONTRA TRANSFER)
            (Responsive 360px - 1280px)
            ══════════════════════════════════════════════════════════════ */}
        {showTxnModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden my-auto">
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-1.5 rounded-lg ${
                      txnForm.type === 'receipt'
                        ? 'bg-emerald-100 text-emerald-700'
                        : txnForm.type === 'payment'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {txnForm.type === 'receipt' ? (
                      <ArrowDownLeft className="h-5 w-5" />
                    ) : txnForm.type === 'payment' ? (
                      <ArrowUpRight className="h-5 w-5" />
                    ) : (
                      <ArrowRightLeft className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      {txnForm.type === 'receipt'
                        ? 'Record Inward Receipt'
                        : txnForm.type === 'payment'
                        ? 'Record Outward Payment'
                        : 'Record Contra Fund Transfer'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {txnForm.type === 'transfer'
                        ? 'Move money between internal bank accounts and cash drawers'
                        : 'Update live balances and customer/supplier settlement accounts'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowTxnModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Type Switcher Pills */}
              <div className="p-3 bg-slate-50/80 border-b border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTxnForm({ ...txnForm, type: 'receipt', partyName: '', partyType: 'customer' })}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                    txnForm.type === 'receipt'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  + Receipt (Inward)
                </button>
                <button
                  type="button"
                  onClick={() => setTxnForm({ ...txnForm, type: 'payment', partyName: '', partyType: 'supplier' })}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                    txnForm.type === 'payment'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  - Payment (Outward)
                </button>
                <button
                  type="button"
                  onClick={() => setTxnForm({ ...txnForm, type: 'transfer', partyName: 'Internal Transfer', partyType: 'internal' })}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                    txnForm.type === 'transfer'
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  ⇄ Transfer
                </button>
              </div>

              <form onSubmit={handleSaveTxn} className="p-4 space-y-3.5 text-xs sm:text-sm overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={txnForm.transactionDate}
                      onChange={(e) => setTxnForm({ ...txnForm, transactionDate: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Amount (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={txnForm.amount}
                      onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Account Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {txnForm.type === 'transfer' ? 'From Account' : 'Account Affected'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={txnForm.accountId}
                      onChange={(e) => setTxnForm({ ...txnForm, accountId: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium"
                    >
                      <option value="">Select Account</option>
                      {accounts.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.accountName} ({formatINR(a.currentBalance)})
                        </option>
                      ))}
                    </select>
                  </div>

                  {txnForm.type === 'transfer' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        To Destination Account <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={txnForm.toAccountId}
                        onChange={(e) => setTxnForm({ ...txnForm, toAccountId: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white font-medium text-indigo-700"
                      >
                        <option value="">Select Destination</option>
                        {accounts
                          .filter((a) => a._id !== txnForm.accountId)
                          .map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.accountName} ({formatINR(a.currentBalance)})
                            </option>
                          ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {txnForm.type === 'receipt' ? 'Customer / Received From' : 'Supplier / Paid To'}
                      </label>
                      <input
                        type="text"
                        placeholder="Party name or payee"
                        value={txnForm.partyName}
                        onChange={(e) => setTxnForm({ ...txnForm, partyName: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
                    <select
                      value={txnForm.paymentMode}
                      onChange={(e) => setTxnForm({ ...txnForm, paymentMode: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Cheque # / UTR / Reference
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. CHQ-99120, UTR-881244"
                      value={txnForm.referenceNumber}
                      onChange={(e) => setTxnForm({ ...txnForm, referenceNumber: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Category / Reason</label>
                    <input
                      type="text"
                      placeholder="e.g. Advance, Final Settlement, Petty Cash..."
                      value={txnForm.category}
                      onChange={(e) => setTxnForm({ ...txnForm, category: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">BRS Status</label>
                    <select
                      value={txnForm.reconciliationStatus}
                      onChange={(e) => setTxnForm({ ...txnForm, reconciliationStatus: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                    >
                      <option value="cleared">Cleared (Already posted in passbook)</option>
                      <option value="uncleared">Uncleared / In-Transit (Cheque deposited)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description / Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Reference invoice numbers, purpose of fund transfer..."
                    value={txnForm.description}
                    onChange={(e) => setTxnForm({ ...txnForm, description: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowTxnModal(false)}
                    className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingTxn}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition active:scale-95 disabled:opacity-50"
                  >
                    {savingTxn ? 'Recording...' : `Record ${txnForm.type.toUpperCase()}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 3: VIEW TRANSACTION VOUCHER
            ══════════════════════════════════════════════════════════════ */}
        {viewingTxn && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-600" />
                  <span className="font-bold text-slate-900 text-sm sm:text-base">
                    Banking Voucher: {viewingTxn.transactionNumber}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => window.print()}
                    className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-200 transition"
                    title="Print Voucher"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                  <button onClick={() => setViewingTxn(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded">
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                  <span className="text-slate-400 font-medium">Date</span>
                  <span className="font-semibold text-slate-800">
                    {new Date(viewingTxn.transactionDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                  <span className="text-slate-400 font-medium">Transaction Type</span>
                  <span
                    className={`font-bold uppercase px-2 py-0.5 rounded text-xs ${
                      viewingTxn.type === 'receipt'
                        ? 'bg-emerald-50 text-emerald-700'
                        : viewingTxn.type === 'payment'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    {viewingTxn.type}
                  </span>
                </div>

                <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                  <span className="text-slate-400 font-medium">Party / Counterparty</span>
                  <span className="font-bold text-slate-900">{viewingTxn.partyName || 'Self / Internal'}</span>
                </div>

                <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                  <span className="text-slate-400 font-medium">Account</span>
                  <span className="font-semibold text-slate-800">
                    {viewingTxn.account?.accountName || 'Primary Account'}
                  </span>
                </div>

                {viewingTxn.type === 'transfer' && viewingTxn.toAccount && (
                  <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                    <span className="text-slate-400 font-medium">Destination Account</span>
                    <span className="font-semibold text-indigo-700">{viewingTxn.toAccount.accountName}</span>
                  </div>
                )}

                <div className="flex items-center justify-between border-b pb-2 border-slate-100">
                  <span className="text-slate-400 font-medium">Mode & Reference</span>
                  <span className="font-mono text-slate-700">
                    {viewingTxn.paymentMode} {viewingTxn.referenceNumber ? `(${viewingTxn.referenceNumber})` : ''}
                  </span>
                </div>

                {viewingTxn.description && (
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <span className="text-[10px] text-slate-400 block uppercase font-semibold">Notes / Narration</span>
                    <p className="text-slate-700 text-xs mt-0.5">{viewingTxn.description}</p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-900 text-sm">Settlement Amount</span>
                  <span
                    className={`font-bold text-base sm:text-lg ${
                      viewingTxn.type === 'receipt'
                        ? 'text-emerald-700'
                        : viewingTxn.type === 'payment'
                        ? 'text-rose-700'
                        : 'text-indigo-700'
                    }`}
                  >
                    {formatINR(viewingTxn.amount)}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setViewingTxn(null)}
                  className="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

export default CashBankPage
