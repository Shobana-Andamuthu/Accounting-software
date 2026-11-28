import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  WalletCards,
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
  Layers,
  Paperclip,
  Upload,
  Download,
  Percent,
  TrendingDown,
  ShieldCheck,
  Check,
  Receipt,
  FileCheck,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import expenseService from '../services/expenseService'

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const GST_RATES = [0, 5, 12, 18, 28]

const PAYMENT_METHODS = ['Bank Transfer', 'Cash', 'UPI', 'Cheque', 'Credit Card']

const TAX_TREATMENTS = [
  { value: 'taxable', label: 'Taxable Goods / Services' },
  { value: 'exempt', label: 'Exempted from GST' },
  { value: 'non_gst', label: 'Non-GST Outlay' },
  { value: 'reverse_charge', label: 'Reverse Charge (RCM)' },
]

const ExpensesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') || 'vouchers'

  const [loading, setLoading] = useState(true)
  const [expenses, setExpenses] = useState([])
  const [categories, setCategories] = useState([])
  const [overview, setOverview] = useState(null)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  // Filters
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all')
  const [taxTreatmentFilter, setTaxTreatmentFilter] = useState('all')

  // Expense Create/Edit Modal State
  const [showExpenseModal, setShowExpenseModal] = useState(false)
  const [editingExpenseId, setEditingExpenseId] = useState(null)
  const [savingExpense, setSavingExpense] = useState(false)

  // New Category Modal State
  const [showCategoryModal, setShowCategoryModal] = useState(false)
  const [savingCategory, setSavingCategory] = useState(false)
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    color: '#3b82f6',
    monthlyBudget: '',
  })

  // View Voucher Modal State
  const [viewingExpense, setViewingExpense] = useState(null)

  // Expense Form State
  const [expenseForm, setExpenseForm] = useState({
    expenseDate: new Date().toISOString().split('T')[0],
    payee: '',
    category: '',
    description: '',
    billNumber: '',
    paymentMethod: 'Bank Transfer',
    paymentStatus: 'Paid',
    paymentAccount: 'Primary Bank Account',
    transactionReference: '',
    taxTreatment: 'taxable',
    gstRate: 18,
    isItcEligible: true,
    isInterstate: false,
    taxableAmount: '',
    notes: '',
    attachments: [],
  })

  // Fetch all expense data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      const [expRes, catRes, ovRes] = await Promise.all([
        expenseService.getExpenses({
          search: search || undefined,
          category: categoryFilter !== 'all' ? categoryFilter : undefined,
          paymentMethod: paymentMethodFilter !== 'all' ? paymentMethodFilter : undefined,
          paymentStatus: paymentStatusFilter !== 'all' ? paymentStatusFilter : undefined,
          taxTreatment: taxTreatmentFilter !== 'all' ? taxTreatmentFilter : undefined,
        }),
        expenseService.getCategories(),
        expenseService.getExpenseOverview(),
      ])

      setExpenses(expRes.data?.data || [])
      setCategories(catRes.data?.data || [])
      setOverview(ovRes.data?.data || null)
    } catch (err) {
      console.error('Failed to fetch expense data:', err)
      setError(err.response?.data?.message || 'Failed to load expense records.')
    } finally {
      setLoading(false)
    }
  }, [search, categoryFilter, paymentMethodFilter, paymentStatusFilter, taxTreatmentFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Live Tax Calculation in Form
  const liveTaxCalculation = useMemo(() => {
    const taxable = parseFloat(expenseForm.taxableAmount) || 0
    const rate = parseFloat(expenseForm.gstRate) || 0

    if (expenseForm.taxTreatment === 'exempt' || expenseForm.taxTreatment === 'non_gst') {
      return {
        taxableAmount: taxable,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
        grandTotal: taxable,
      }
    }

    const totalTax = Math.round(((taxable * rate) / 100) * 100) / 100

    if (expenseForm.isInterstate) {
      return {
        taxableAmount: taxable,
        cgst: 0,
        sgst: 0,
        igst: totalTax,
        totalTax,
        grandTotal: taxable + totalTax,
      }
    } else {
      const half = Math.round((totalTax / 2) * 100) / 100
      return {
        taxableAmount: taxable,
        cgst: half,
        sgst: totalTax - half,
        igst: 0,
        totalTax,
        grandTotal: taxable + totalTax,
      }
    }
  }, [expenseForm.taxableAmount, expenseForm.gstRate, expenseForm.taxTreatment, expenseForm.isInterstate])

  // Open Create Expense Modal
  const handleOpenCreateExpense = () => {
    setEditingExpenseId(null)
    setExpenseForm({
      expenseDate: new Date().toISOString().split('T')[0],
      payee: '',
      category: categories[0]?.name || 'Rent & Facilities',
      description: '',
      billNumber: '',
      paymentMethod: 'Bank Transfer',
      paymentStatus: 'Paid',
      paymentAccount: 'Primary Bank Account',
      transactionReference: '',
      taxTreatment: 'taxable',
      gstRate: 18,
      isItcEligible: true,
      isInterstate: false,
      taxableAmount: '',
      notes: '',
      attachments: [],
    })
    setShowExpenseModal(true)
  }

  // Open Edit Expense Modal
  const handleOpenEditExpense = (exp) => {
    setEditingExpenseId(exp._id)
    setExpenseForm({
      expenseDate: exp.expenseDate ? new Date(exp.expenseDate).toISOString().split('T')[0] : '',
      payee: exp.payee || '',
      category: exp.category || '',
      description: exp.description || '',
      billNumber: exp.billNumber || '',
      paymentMethod: exp.paymentMethod || 'Bank Transfer',
      paymentStatus: exp.paymentStatus || 'Paid',
      paymentAccount: exp.paymentAccount || '',
      transactionReference: exp.transactionReference || '',
      taxTreatment: exp.taxTreatment || 'taxable',
      gstRate: exp.gstRate || 0,
      isItcEligible: exp.isItcEligible !== undefined ? exp.isItcEligible : true,
      isInterstate: Boolean(exp.isInterstate),
      taxableAmount: exp.taxableAmount || '',
      notes: exp.notes || '',
      attachments: exp.attachments || [],
    })
    setShowExpenseModal(true)
  }

  // Handle File Upload Attachment
  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || [])
    files.forEach((file) => {
      if (file.size > 5 * 1024 * 1024) {
        alert(`File ${file.name} exceeds maximum 5MB size limit.`)
        return
      }

      const reader = new FileReader()
      reader.onload = (event) => {
        const newAttachment = {
          name: file.name,
          dataUrl: event.target.result,
          size: file.size,
          fileType: file.type || 'application/pdf',
        }
        setExpenseForm((prev) => ({
          ...prev,
          attachments: [...prev.attachments, newAttachment],
        }))
      }
      reader.readAsDataURL(file)
    })
  }

  // Remove Attachment
  const handleRemoveAttachment = (idx) => {
    setExpenseForm((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== idx),
    }))
  }

  // Save Expense (Create or Update)
  const handleSaveExpense = async (e) => {
    e.preventDefault()
    if (!expenseForm.payee.trim()) {
      setError('Please provide a payee or vendor name.')
      return
    }
    if (!expenseForm.taxableAmount || parseFloat(expenseForm.taxableAmount) < 0) {
      setError('Please enter a valid taxable amount.')
      return
    }

    try {
      setSavingExpense(true)
      setError(null)

      if (editingExpenseId) {
        await expenseService.updateExpense(editingExpenseId, expenseForm)
        setSuccess('Expense voucher updated successfully!')
      } else {
        await expenseService.createExpense(expenseForm)
        setSuccess('Expense voucher recorded successfully!')
      }

      setShowExpenseModal(false)
      fetchData()
    } catch (err) {
      console.error('Failed to save expense:', err)
      setError(err.response?.data?.message || 'Failed to save expense voucher.')
    } finally {
      setSavingExpense(false)
    }
  }

  // Delete Expense
  const handleDeleteExpense = async (exp) => {
    if (!window.confirm(`Are you sure you want to delete expense voucher ${exp.expenseNumber} (${formatINR(exp.totalAmount)})?`)) {
      return
    }

    try {
      setError(null)
      await expenseService.deleteExpense(exp._id)
      setSuccess(`Expense voucher ${exp.expenseNumber} deleted.`)
      fetchData()
    } catch (err) {
      console.error('Failed to delete expense:', err)
      setError(err.response?.data?.message || 'Failed to delete expense voucher.')
    }
  }

  // Save New Category
  const handleSaveCategory = async (e) => {
    e.preventDefault()
    if (!categoryForm.name.trim()) {
      setError('Category name is required.')
      return
    }

    try {
      setSavingCategory(true)
      setError(null)
      await expenseService.createCategory(categoryForm)
      setSuccess(`Category "${categoryForm.name}" created!`)
      setShowCategoryModal(false)
      setCategoryForm({ name: '', description: '', color: '#3b82f6', monthlyBudget: '' })
      fetchData()
    } catch (err) {
      console.error('Failed to create category:', err)
      setError(err.response?.data?.message || 'Failed to create category.')
    } finally {
      setSavingCategory(false)
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        {/* Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError(null)} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess(null)} />}

        {/* ── Page Header ── */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 text-blue-700 rounded-lg flex-shrink-0">
                <WalletCards className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  Expenses & Operating Costs
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 truncate">
                  Record expense vouchers, manage categories, track payment methods, tax treatments & attachments
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-nowrap flex-shrink-0 overflow-x-auto pb-1 xl:pb-0">
            <button
              onClick={() => setShowCategoryModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs sm:text-sm font-semibold transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Layers className="h-4 w-4" />
              <span>+ New Category</span>
            </button>

            <button
              onClick={handleOpenCreateExpense}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Record Expense</span>
            </button>
          </div>
        </div>

        {/* ── KPI Summary Stat Cards (Responsive: 2 cols on mobile, 4 cols on desktop) ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {/* Card 1: Total Expenses */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-blue-50 text-blue-700 rounded-lg flex-shrink-0">
              <IndianRupee className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Total Expenses
              </span>
              <span className="text-sm sm:text-lg font-bold text-slate-900 truncate block">
                {formatINR(overview?.totalExpenses || 0)}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                {overview?.expenseCount || 0} vouchers
              </span>
            </div>
          </div>

          {/* Card 2: This Month's Spend */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-emerald-50 text-emerald-600 rounded-lg flex-shrink-0">
              <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                This Month's Spend
              </span>
              <span className="text-sm sm:text-lg font-bold text-slate-900 truncate block">
                {formatINR(overview?.thisMonthExpenses || 0)}
              </span>
              <span className="text-[10px] text-emerald-600 font-semibold block truncate">
                Operational Outflow
              </span>
            </div>
          </div>

          {/* Card 3: GST ITC Claimed */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-purple-50 text-purple-700 rounded-lg flex-shrink-0">
              <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                GST Input Tax (ITC)
              </span>
              <span className="text-sm sm:text-lg font-bold text-purple-700 truncate block">
                {formatINR(overview?.totalItcClaimed || 0)}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                Tax Offsets Claimed
              </span>
            </div>
          </div>

          {/* Card 4: Pending Settlements */}
          <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-2.5 sm:gap-3">
            <div className="p-2 sm:p-3 bg-rose-50 text-rose-700 rounded-lg flex-shrink-0">
              <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-xs text-slate-500 font-medium block truncate">
                Pending Settlements
              </span>
              <span className="text-sm sm:text-lg font-bold text-rose-700 truncate block">
                {formatINR(overview?.pendingAmount || 0)}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                Unsettled Vouchers
              </span>
            </div>
          </div>
        </div>

        {/* ── Navigation Tabs ── */}
        <div className="border-b border-slate-200 overflow-x-auto">
          <nav className="flex space-x-4 sm:space-x-8 min-w-max pb-0.5">
            <button
              onClick={() => setSearchParams({ tab: 'vouchers' })}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'vouchers'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>Expense Vouchers & Bills</span>
              <span className="px-1.5 py-0.2 bg-blue-50 text-blue-700 rounded-full text-[11px] font-bold">
                {expenses.length}
              </span>
            </button>

            <button
              onClick={() => setSearchParams({ tab: 'categories' })}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'categories'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Layers className="h-4 w-4" />
              <span>Categories & Budgets</span>
              <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[11px] font-bold">
                {categories.length}
              </span>
            </button>

            <button
              onClick={() => setSearchParams({ tab: 'tax' })}
              className={`py-2 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-1.5 transition ${
                activeTab === 'tax'
                  ? 'border-blue-600 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Percent className="h-4 w-4" />
              <span>Tax & ITC Summary</span>
            </button>
          </nav>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: EXPENSE VOUCHERS & BILLS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'vouchers' && (
          <div className="space-y-4">
            {/* Filter Bar (Responsive for all screens: 360px - 1280px) */}
            <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-3">
                {/* Search */}
                <div className="relative sm:col-span-2">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search voucher #, payee, bill #, category..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Category Filter */}
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id || c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Payment Method Filter */}
                <select
                  value={paymentMethodFilter}
                  onChange={(e) => setPaymentMethodFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="all">All Payment Methods</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                {/* Payment Status Filter */}
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="all">All Payment Status</option>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Partially Paid">Partially Paid</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-blue-600 mb-2" />
                <p className="text-xs sm:text-sm text-slate-500">Loading expense vouchers...</p>
              </div>
            ) : expenses.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                <WalletCards className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-slate-800">No expense vouchers found</h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                  Record operational costs, utility bills, rent, professional services, and track GST tax credits.
                </p>
                <button
                  onClick={handleOpenCreateExpense}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
                >
                  <Plus className="h-4 w-4" />
                  Record Expense
                </button>
              </div>
            ) : (
              <>
                {/* ── Mobile Cards View (< 768px: 360, 375, 393, 412, 427, 440px) ── */}
                <div className="md:hidden space-y-3">
                  {expenses.map((exp) => (
                    <div
                      key={exp._id}
                      className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 block truncate">
                            {exp.payee}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                            <span className="font-mono text-blue-700 bg-blue-50 px-1 rounded">
                              {exp.expenseNumber}
                            </span>
                            <span>•</span>
                            <span>{new Date(exp.expenseDate).toLocaleDateString('en-IN')}</span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 flex-shrink-0">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              exp.paymentStatus === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {exp.paymentStatus}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] bg-slate-100 text-slate-700 rounded-md">
                            {exp.category}
                          </span>
                        </div>
                      </div>

                      {/* Financial metrics grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Payment Method
                          </span>
                          <span className="font-medium text-slate-800 truncate block">
                            {exp.paymentMethod}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Tax Treatment
                          </span>
                          <span className="font-medium text-slate-800 truncate block">
                            {exp.taxTreatment === 'taxable' ? `${exp.gstRate}% GST` : exp.taxTreatment}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Total Tax
                          </span>
                          <span className="font-semibold text-purple-700">
                            {formatINR(exp.totalTax)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                            Grand Total
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatINR(exp.totalAmount)}
                          </span>
                        </div>
                      </div>

                      {/* Attachments preview pill if any */}
                      {exp.attachments && exp.attachments.length > 0 && (
                        <div className="text-[11px] text-blue-700 bg-blue-50/70 px-2 py-1 rounded flex items-center gap-1.5">
                          <Paperclip className="h-3 w-3" />
                          <span>{exp.attachments.length} Attachment(s) uploaded</span>
                        </div>
                      )}

                      {/* Action buttons with distinct colors */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                        <button
                          onClick={() => setViewingExpense(exp)}
                          className="px-2.5 py-1 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg font-semibold flex items-center gap-1 transition shadow-2xs"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Voucher</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenEditExpense(exp)}
                            className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition shadow-2xs"
                            title="Edit Expense"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(exp)}
                            className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shadow-2xs"
                            title="Delete Expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
                          <th className="py-3 px-4 whitespace-nowrap">Voucher # / Date</th>
                          <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">Payee & Category</th>
                          <th className="py-3 px-4 whitespace-nowrap">Bill / Ref #</th>
                          <th className="py-3 px-4 whitespace-nowrap">Payment Method</th>
                          <th className="py-3 px-4 whitespace-nowrap">Tax & ITC</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Taxable (₹)</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Tax (₹)</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Total (₹)</th>
                          <th className="py-3 px-4 text-center whitespace-nowrap min-w-[140px]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.map((exp) => (
                          <tr key={exp._id} className="hover:bg-slate-50/70 transition">
                            {/* Voucher & Date */}
                            <td className="py-3 px-4 whitespace-nowrap align-middle">
                              <div className="font-semibold text-slate-900 font-mono">
                                {exp.expenseNumber}
                              </div>
                              <span className="text-xs text-slate-400 block">
                                {new Date(exp.expenseDate).toLocaleDateString('en-IN')}
                              </span>
                            </td>

                            {/* Payee & Category */}
                            <td className="py-3 px-4 align-middle">
                              <div className="font-semibold text-slate-800 whitespace-nowrap">
                                {exp.payee}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="inline-block px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded">
                                  {exp.category}
                                </span>
                                {exp.attachments && exp.attachments.length > 0 && (
                                  <span className="text-[10px] text-blue-600 bg-blue-50 px-1 py-0.5 rounded flex items-center gap-0.5" title="Has bill attachments">
                                    <Paperclip className="h-3 w-3" />
                                    {exp.attachments.length}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Bill / Ref # */}
                            <td className="py-3 px-4 whitespace-nowrap align-middle text-slate-600">
                              <div className="font-mono text-xs">{exp.billNumber || '—'}</div>
                              {exp.transactionReference && (
                                <span className="text-[11px] text-slate-400 block truncate max-w-[120px]">
                                  Ref: {exp.transactionReference}
                                </span>
                              )}
                            </td>

                            {/* Payment Method & Status */}
                            <td className="py-3 px-4 whitespace-nowrap align-middle">
                              <div className="text-slate-800 font-medium">{exp.paymentMethod}</div>
                              <span
                                className={`inline-block px-2 py-0.2 rounded-full text-[10px] font-bold ${
                                  exp.paymentStatus === 'Paid'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {exp.paymentStatus}
                              </span>
                            </td>

                            {/* Tax Treatment & ITC */}
                            <td className="py-3 px-4 whitespace-nowrap align-middle">
                              <div className="text-xs font-semibold text-slate-700">
                                {exp.taxTreatment === 'taxable' ? `${exp.gstRate}% GST` : exp.taxTreatment}
                              </div>
                              <span
                                className={`text-[10px] font-medium block ${
                                  exp.isItcEligible ? 'text-purple-700' : 'text-slate-400'
                                }`}
                              >
                                {exp.isItcEligible ? '✓ ITC Eligible' : 'ITC Ineligible'}
                              </span>
                            </td>

                            {/* Taxable Amount */}
                            <td className="py-3 px-4 text-right font-medium text-slate-600 align-middle whitespace-nowrap">
                              {formatINR(exp.taxableAmount)}
                            </td>

                            {/* Tax Amount */}
                            <td className="py-3 px-4 text-right font-semibold text-purple-700 align-middle whitespace-nowrap">
                              {formatINR(exp.totalTax)}
                            </td>

                            {/* Total Amount */}
                            <td className="py-3 px-4 text-right font-bold text-slate-900 align-middle whitespace-nowrap">
                              {formatINR(exp.totalAmount)}
                            </td>

                            {/* Actions with distinct colors */}
                            <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => setViewingExpense(exp)}
                                  className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                  title="View / Print Expense Voucher"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleOpenEditExpense(exp)}
                                  className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-800 border border-amber-200 rounded-lg transition shadow-2xs"
                                  title="Edit Expense Details"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpense(exp)}
                                  className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                  title="Delete Expense Voucher"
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
            TAB 2: EXPENSE CATEGORIES & BUDGETS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'categories' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-800">Operational Cost Categories</h3>
                <p className="text-xs text-slate-500">Track department and categorical spending against monthly targets</p>
              </div>
              <button
                onClick={() => setShowCategoryModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
              >
                <Plus className="h-4 w-4" />
                Add Category
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {categories.map((cat) => (
                <div
                  key={cat._id || cat.name}
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: cat.color || '#3b82f6' }}
                      />
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">{cat.name}</h4>
                        <p className="text-xs text-slate-400 line-clamp-1">{cat.description || 'Standard cost category'}</p>
                      </div>
                    </div>
                    <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full font-semibold">
                      {cat.voucherCount || 0} vouchers
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Total Spent to Date:</span>
                      <span className="font-bold text-slate-900">{formatINR(cat.totalSpent || 0)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Monthly Budget:</span>
                      <span className="font-semibold text-slate-700">
                        {cat.monthlyBudget > 0 ? formatINR(cat.monthlyBudget) : 'No Cap'}
                      </span>
                    </div>

                    {cat.monthlyBudget > 0 && (
                      <div className="pt-1">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-400">Budget Utilized:</span>
                          <span className={`font-bold ${cat.budgetPct > 100 ? 'text-rose-600' : 'text-slate-700'}`}>
                            {cat.budgetPct}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-1.5 rounded-full ${
                              cat.budgetPct > 100 ? 'bg-rose-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${Math.min(cat.budgetPct || 0, 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: TAX & ITC TREATMENT SUMMARY
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'tax' && (
          <div className="space-y-4">
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">GST Input Tax Credit (ITC) Treatment</h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Comprehensive audit of tax paid on business expenditures and eligibility for GSTR-3B Input Tax Credit
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 bg-purple-50/70 border border-purple-200 rounded-xl">
                  <span className="text-xs text-purple-700 font-semibold block">Total ITC Claimable</span>
                  <span className="text-lg sm:text-xl font-bold text-purple-900 block mt-1">
                    {formatINR(overview?.totalItcClaimed || 0)}
                  </span>
                  <span className="text-[11px] text-purple-600 mt-0.5 block">Eligible to offset output GST</span>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-xs text-slate-600 font-semibold block">Ineligible / Blocked ITC</span>
                  <span className="text-lg sm:text-xl font-bold text-slate-900 block mt-1">
                    {formatINR(Math.max((overview?.totalTax || 0) - (overview?.totalItcClaimed || 0), 0))}
                  </span>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">Section 17(5) non-claimable</span>
                </div>

                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <span className="text-xs text-blue-700 font-semibold block">Total Expense Tax (All)</span>
                  <span className="text-lg sm:text-xl font-bold text-blue-900 block mt-1">
                    {formatINR(overview?.totalTax || 0)}
                  </span>
                  <span className="text-[11px] text-blue-600 mt-0.5 block">CGST + SGST + IGST Outflow</span>
                </div>

                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                  <span className="text-xs text-emerald-700 font-semibold block">Paid Expenses Ratio</span>
                  <span className="text-lg sm:text-xl font-bold text-emerald-900 block mt-1">
                    {overview?.totalExpenses > 0
                      ? `${Math.round(((overview?.paidAmount || 0) / overview?.totalExpenses) * 100)}%`
                      : '100%'}
                  </span>
                  <span className="text-[11px] text-emerald-600 mt-0.5 block">Settled via Bank / UPI</span>
                </div>
              </div>

              {/* Tax Treatment breakdown table */}
              <div className="pt-3">
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm mb-2">Category Treatment Breakdown</h4>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-500 font-semibold text-[11px] uppercase">
                      <tr>
                        <th className="py-2.5 px-3">Tax Treatment</th>
                        <th className="py-2.5 px-3 text-center">Voucher Count</th>
                        <th className="py-2.5 px-3 text-right">Taxable Spend</th>
                        <th className="py-2.5 px-3 text-right">GST Collected / Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview?.taxTreatmentBreakdown?.map((item) => (
                        <tr key={item.label} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3 font-medium text-slate-800">{item.label}</td>
                          <td className="py-2.5 px-3 text-center text-slate-600">{item.count}</td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-700">{formatINR(item.amount)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-purple-700">{formatINR(item.tax)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 1: RECORD / EDIT EXPENSE VOUCHER
            (Fully Responsive: 360px - 1280px)
            ══════════════════════════════════════════════════════════════ */}
        {showExpenseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-3.5 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                    <WalletCards className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {editingExpenseId ? 'Edit Expense Voucher' : 'Record New Expense Voucher'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Enter expense bill details, category, payment method, tax treatment and attachments
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSaveExpense} className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs sm:text-sm">
                {/* Section 1: Basic & Payee Details */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">1. Payee & Bill Reference</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Expense Date <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={expenseForm.expenseDate}
                        onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Payee / Vendor Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. City Leasing LLP, TNEB, AWS..."
                        value={expenseForm.payee}
                        onChange={(e) => setExpenseForm({ ...expenseForm, payee: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Category <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={expenseForm.category}
                        onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c._id || c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Vendor Bill / Reference #
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. INV/2026/099, RECEIPT-44"
                        value={expenseForm.billNumber}
                        onChange={(e) => setExpenseForm({ ...expenseForm, billNumber: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Description / Purpose of Expense
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Brief notes on what this expenditure was for..."
                      value={expenseForm.description}
                      onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Section 2: Payment Method */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">2. Payment Method & Settlement</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                      <select
                        value={expenseForm.paymentMethod}
                        onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Payment Status</label>
                      <select
                        value={expenseForm.paymentStatus}
                        onChange={(e) => setExpenseForm({ ...expenseForm, paymentStatus: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                      >
                        <option value="Paid">Paid / Settled</option>
                        <option value="Pending">Pending / Unpaid</option>
                        <option value="Partially Paid">Partially Paid</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Paid From Account</label>
                      <input
                        type="text"
                        placeholder="e.g. HDFC Current A/c, Petty Cash..."
                        value={expenseForm.paymentAccount}
                        onChange={(e) => setExpenseForm({ ...expenseForm, paymentAccount: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Transaction Ref / UTR #</label>
                      <input
                        type="text"
                        placeholder="e.g. NEFT-99120, UPI/88319, CHQ-44"
                        value={expenseForm.transactionReference}
                        onChange={(e) => setExpenseForm({ ...expenseForm, transactionReference: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Tax Treatment & GST Breakdown */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">3. Tax Treatment & GST Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Tax Treatment</label>
                      <select
                        value={expenseForm.taxTreatment}
                        onChange={(e) => setExpenseForm({ ...expenseForm, taxTreatment: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white"
                      >
                        {TAX_TREATMENTS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">GST Rate (%)</label>
                      <select
                        disabled={expenseForm.taxTreatment === 'exempt' || expenseForm.taxTreatment === 'non_gst'}
                        value={expenseForm.gstRate}
                        onChange={(e) => setExpenseForm({ ...expenseForm, gstRate: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white disabled:bg-slate-100"
                      >
                        {GST_RATES.map((r) => (
                          <option key={r} value={r}>
                            {r}% GST
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Taxable Amount (₹) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        placeholder="0.00"
                        value={expenseForm.taxableAmount}
                        onChange={(e) => setExpenseForm({ ...expenseForm, taxableAmount: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col justify-center space-y-2 pt-2">
                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={expenseForm.isItcEligible}
                          onChange={(e) => setExpenseForm({ ...expenseForm, isItcEligible: e.target.checked })}
                          className="h-4 w-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                        />
                        <span>Eligible for GST Input Tax Credit (ITC)</span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={expenseForm.isInterstate}
                          onChange={(e) => setExpenseForm({ ...expenseForm, isInterstate: e.target.checked })}
                          className="h-4 w-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                        />
                        <span>Interstate Supplier (Charge IGST instead of CGST+SGST)</span>
                      </label>
                    </div>
                  </div>

                  {/* Computed Tax Summary Box */}
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Taxable:</span>
                      <span className="font-semibold text-slate-800">{formatINR(liveTaxCalculation.taxableAmount)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        {expenseForm.isInterstate ? 'IGST:' : 'CGST + SGST:'}
                      </span>
                      <span className="font-semibold text-purple-700">
                        {expenseForm.isInterstate
                          ? formatINR(liveTaxCalculation.igst)
                          : `${formatINR(liveTaxCalculation.cgst)} + ${formatINR(liveTaxCalculation.sgst)}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Total Tax:</span>
                      <span className="font-bold text-purple-700">{formatINR(liveTaxCalculation.totalTax)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Grand Total:</span>
                      <span className="font-bold text-blue-700 text-sm">{formatINR(liveTaxCalculation.grandTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Section 4: Attachments (Receipts, Invoices, Proofs) */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">4. Attachments & Receipts</h4>
                    <span className="text-[11px] text-slate-400">PDF, JPG, PNG up to 5MB</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium cursor-pointer transition">
                      <Upload className="h-4 w-4" />
                      <span>Upload Receipt / Bill</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*,application/pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {expenseForm.attachments && expenseForm.attachments.length > 0 && (
                    <div className="space-y-2">
                      {expenseForm.attachments.map((file, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2 bg-slate-50 rounded-lg border border-slate-200 text-xs"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Paperclip className="h-4 w-4 text-blue-600 flex-shrink-0" />
                            <span className="font-medium text-slate-800 truncate">{file.name}</span>
                            <span className="text-slate-400 text-[11px] flex-shrink-0">
                              ({Math.round((file.size || 0) / 1024)} KB)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowExpenseModal(false)}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 font-medium transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingExpense}
                    className="inline-flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-xs transition active:scale-95 disabled:opacity-50"
                  >
                    {savingExpense ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>{editingExpenseId ? 'Update Voucher' : 'Record Expense'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 2: ADD CATEGORY MODAL
            ══════════════════════════════════════════════════════════════ */}
        {showCategoryModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
                <h3 className="font-bold text-slate-900 text-base">Add Expense Category</h3>
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCategory} className="p-4 space-y-3.5 text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Marketing, Packaging, IT Hardware..."
                    value={categoryForm.name}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    placeholder="Brief scope of this cost category"
                    value={categoryForm.description}
                    onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Badge Color</label>
                    <input
                      type="color"
                      value={categoryForm.color}
                      onChange={(e) => setCategoryForm({ ...categoryForm, color: e.target.value })}
                      className="w-full h-9 p-1 border border-slate-300 rounded-lg cursor-pointer bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Budget (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 50000"
                      value={categoryForm.monthlyBudget}
                      onChange={(e) => setCategoryForm({ ...categoryForm, monthlyBudget: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowCategoryModal(false)}
                    className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCategory}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition disabled:opacity-50"
                  >
                    {savingCategory ? 'Saving...' : 'Create Category'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 3: VIEW / PRINT EXPENSE VOUCHER
            ══════════════════════════════════════════════════════════════ */}
        {viewingExpense && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
            <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
              <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-600" />
                  <span className="font-bold text-slate-900 text-sm sm:text-base">
                    Expense Voucher: {viewingExpense.expenseNumber}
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
                  <button
                    onClick={() => setViewingExpense(null)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto text-xs sm:text-sm">
                {/* Voucher Meta Strip */}
                <div className="flex items-center justify-between border-b pb-3 border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-400 block uppercase font-semibold">Voucher Date</span>
                    <span className="font-semibold text-slate-800">
                      {new Date(viewingExpense.expenseDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block uppercase font-semibold">Payment Status</span>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        viewingExpense.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {viewingExpense.paymentStatus}
                    </span>
                  </div>
                </div>

                {/* Payee and Category Details */}
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Payee / Vendor</span>
                    <span className="font-bold text-slate-900 block">{viewingExpense.payee}</span>
                    {viewingExpense.billNumber && (
                      <span className="text-slate-500 text-[11px] block mt-0.5">
                        Ref Bill: {viewingExpense.billNumber}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">Expense Category</span>
                    <span className="font-semibold text-slate-800 block">{viewingExpense.category}</span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Method: {viewingExpense.paymentMethod}
                    </span>
                  </div>
                </div>

                {/* Description */}
                {viewingExpense.description && (
                  <div>
                    <span className="text-[11px] text-slate-400 uppercase font-semibold block mb-0.5">Purpose & Description</span>
                    <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-xs leading-relaxed">
                      {viewingExpense.description}
                    </p>
                  </div>
                )}

                {/* Tax Breakdown Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-semibold text-[11px] uppercase">
                      <tr>
                        <th className="py-2 px-3">Tax Description</th>
                        <th className="py-2 px-3 text-right">Rate</th>
                        <th className="py-2 px-3 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 font-medium text-slate-800">Taxable Outlay</td>
                        <td className="py-2 px-3 text-right text-slate-400">—</td>
                        <td className="py-2 px-3 text-right font-medium text-slate-800">
                          {formatINR(viewingExpense.taxableAmount)}
                        </td>
                      </tr>
                      {viewingExpense.cgstAmount > 0 && (
                        <tr>
                          <td className="py-2 px-3 text-purple-700">Central GST (CGST)</td>
                          <td className="py-2 px-3 text-right text-slate-500">{viewingExpense.gstRate / 2}%</td>
                          <td className="py-2 px-3 text-right text-purple-700">{formatINR(viewingExpense.cgstAmount)}</td>
                        </tr>
                      )}
                      {viewingExpense.sgstAmount > 0 && (
                        <tr>
                          <td className="py-2 px-3 text-purple-700">State GST (SGST)</td>
                          <td className="py-2 px-3 text-right text-slate-500">{viewingExpense.gstRate / 2}%</td>
                          <td className="py-2 px-3 text-right text-purple-700">{formatINR(viewingExpense.sgstAmount)}</td>
                        </tr>
                      )}
                      {viewingExpense.igstAmount > 0 && (
                        <tr>
                          <td className="py-2 px-3 text-purple-700">Integrated GST (IGST)</td>
                          <td className="py-2 px-3 text-right text-slate-500">{viewingExpense.gstRate}%</td>
                          <td className="py-2 px-3 text-right text-purple-700">{formatINR(viewingExpense.igstAmount)}</td>
                        </tr>
                      )}
                      <tr className="bg-blue-50/50 font-bold">
                        <td className="py-2.5 px-3 text-slate-900" colSpan={2}>
                          Total Voucher Outlay
                        </td>
                        <td className="py-2.5 px-3 text-right text-blue-700 text-sm">
                          {formatINR(viewingExpense.totalAmount)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Attachments Section in View Modal */}
                {viewingExpense.attachments && viewingExpense.attachments.length > 0 && (
                  <div>
                    <span className="text-[11px] text-slate-400 uppercase font-semibold block mb-1.5">
                      Attached Bills & Proofs ({viewingExpense.attachments.length})
                    </span>
                    <div className="space-y-1.5">
                      {viewingExpense.attachments.map((att, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Paperclip className="h-4 w-4 text-blue-600 flex-shrink-0" />
                            <span className="font-medium text-slate-800 truncate">{att.name}</span>
                          </div>
                          {att.dataUrl && (
                            <a
                              href={att.dataUrl}
                              download={att.name}
                              className="px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-semibold flex items-center gap-1 hover:bg-blue-700 transition"
                            >
                              <Download className="h-3 w-3" />
                              <span>Download</span>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setViewingExpense(null)}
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

export default ExpensesPage
