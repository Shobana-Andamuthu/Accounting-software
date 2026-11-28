import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Phone,
  Mail,
  MapPin,
  FileText,
  IndianRupee,
  CheckCircle2,
  XCircle,
  Loader2,
  BookOpen,
  Receipt,
  ArrowDownLeft,
  ArrowUpRight,
  Printer,
  Calendar,
  AlertTriangle,
  Building,
  Save,
  RefreshCw,
  Clock,
  Shield,
  CreditCard,
  Download,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import customerService from '../services/customerService'

const INDIAN_STATES = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '19', name: 'West Bengal' },
  { code: '24', name: 'Gujarat' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
]

const emptyCustomerForm = {
  name: '',
  phone: '',
  email: '',
  gstin: '',
  creditLimit: 0,
  openingBalance: 0,
  balanceType: 'receivable',
  isActive: true,
  notes: '',
  billingAddress: {
    street: '',
    city: '',
    state: 'Tamil Nadu',
    pincode: '',
  },
}

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const CustomersPage = () => {
  const [customers, setCustomers] = useState([])
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    totalOpeningReceivable: 0,
  })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Customer Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyCustomerForm)
  const [formErrors, setFormErrors] = useState({})
  const [modalError, setModalError] = useState(null)
  const [saving, setSaving] = useState(false)

  // Ledger Statement Modal
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false)
  const [activeLedgerCustomer, setActiveLedgerCustomer] = useState(null)
  const [ledgerData, setLedgerData] = useState(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)
  const [showAddVoucher, setShowAddVoucher] = useState(false)
  const [voucherForm, setVoucherForm] = useState({
    voucherType: 'Payment Received',
    voucherNo: '',
    date: new Date().toISOString().split('T')[0],
    amount: '',
    particulars: '',
    paymentMode: 'Bank Transfer (NEFT/RTGS)',
    reference: '',
    notes: '',
  })
  const [voucherSaving, setVoucherSaving] = useState(false)

  // Floating Toast Alert
  const [toast, setToast] = useState(null)
  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Fetch customers
  const fetchCustomers = useCallback(async () => {
    try {
      setLoading(true)
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (statusFilter !== 'all') params.status = statusFilter

      const res = await customerService.getCustomers(params)
      if (res.data?.data) {
        setCustomers(res.data.data.customers || [])
        if (res.data.data.summary) {
          setSummary(res.data.data.summary)
        }
      }
    } catch (err) {
      console.error('Failed to load customers:', err)
      showToast('Failed to load customers.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers()
    }, 200)
    return () => clearTimeout(timer)
  }, [fetchCustomers])

  // Open Add Customer
  const handleOpenAdd = () => {
    setEditingId(null)
    setForm({
      name: '',
      phone: '',
      email: '',
      gstin: '',
      creditLimit: 0,
      openingBalance: 0,
      balanceType: 'receivable',
      isActive: true,
      notes: '',
      billingAddress: {
        street: '',
        city: '',
        state: 'Tamil Nadu',
        pincode: '',
      },
    })
    setFormErrors({})
    setModalError(null)
    setModalOpen(true)
  }

  // Open Edit Customer
  const handleOpenEdit = (c) => {
    setEditingId(c._id)
    setForm({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      gstin: c.gstin || '',
      creditLimit: c.creditLimit || 0,
      openingBalance: c.openingBalance || 0,
      balanceType: c.balanceType || 'receivable',
      isActive: c.isActive !== undefined ? c.isActive : true,
      notes: c.notes || '',
      billingAddress: {
        street: c.billingAddress?.street || '',
        city: c.billingAddress?.city || '',
        state: c.billingAddress?.state || 'Tamil Nadu',
        pincode: c.billingAddress?.pincode || '',
      },
    })
    setFormErrors({})
    setModalError(null)
    setModalOpen(true)
  }

  // Delete Customer
  const handleDeleteCustomer = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete customer "${name}" and their associated ledger?`)) {
      return
    }
    try {
      await customerService.deleteCustomer(id)
      showToast(`Customer "${name}" deleted successfully.`)
      fetchCustomers()
    } catch (err) {
      showToast('Failed to delete customer.', 'error')
    }
  }

  // Auto-detect State from GSTIN
  const handleGstinChange = (e) => {
    const val = e.target.value.toUpperCase().replace(/\s+/g, '')
    setForm((prev) => {
      const updated = { ...prev, gstin: val }
      if (val.length >= 2) {
        const stateCode = val.substring(0, 2)
        const matched = INDIAN_STATES.find((s) => s.code === stateCode)
        if (matched) {
          updated.billingAddress = { ...updated.billingAddress, state: matched.name }
        }
      }
      return updated
    })
    // Clear GSTIN error if typed
    if (formErrors.gstin) {
      setFormErrors((prev) => ({ ...prev, gstin: undefined }))
    }
  }

  // Validate Customer Form
  const validateCustomer = () => {
    const errs = {}
    const trimmedName = form.name?.trim() || ''
    const trimmedPhone = form.phone?.trim() || ''
    const trimmedEmail = form.email?.trim() || ''
    const trimmedGstin = form.gstin?.trim()?.toUpperCase() || ''

    if (!trimmedName) {
      errs.name = 'Customer / Business name is required'
    } else if (trimmedName.length < 2) {
      errs.name = 'Customer name must be at least 2 characters'
    }

    if (!trimmedPhone) {
      errs.phone = 'Phone number is required'
    } else if (!/^\+?[\d\s\-().]{7,20}$/.test(trimmedPhone)) {
      errs.phone = 'Please provide a valid phone number (7 to 20 digits)'
    }

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = 'Please provide a valid email address (e.g. name@company.com)'
    }

    if (trimmedGstin) {
      const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
      if (!gstinRegex.test(trimmedGstin)) {
        errs.gstin = 'Invalid GSTIN format (15 characters, e.g. 33AABCA5678F1ZQ). Leave blank if unregistered.'
      }
    }

    setFormErrors(errs)
    if (Object.keys(errs).length > 0) {
      setModalError('Please fix the errors highlighted below before saving.')
      return false
    }
    setModalError(null)
    return true
  }

  // Save Customer (Create / Update)
  const handleSaveCustomer = async (e) => {
    e.preventDefault()
    if (!validateCustomer()) return

    try {
      setSaving(true)
      setModalError(null)

      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email?.trim() || '',
        gstin: form.gstin?.trim() ? form.gstin.trim().toUpperCase() : '',
        creditLimit: Number(form.creditLimit || 0),
        openingBalance: Number(form.openingBalance || 0),
        balanceType: form.balanceType || 'receivable',
        isActive: form.isActive !== undefined ? form.isActive : true,
        notes: form.notes?.trim() || '',
        billingAddress: {
          street: form.billingAddress?.street?.trim() || '',
          city: form.billingAddress?.city?.trim() || '',
          state: form.billingAddress?.state || 'Tamil Nadu',
          pincode: form.billingAddress?.pincode?.trim() || '',
        },
      }

      if (editingId) {
        await customerService.updateCustomer(editingId, payload)
        showToast(`Customer "${payload.name}" updated successfully.`)
      } else {
        await customerService.createCustomer(payload)
        showToast(`Customer "${payload.name}" registered successfully.`)
      }

      setModalOpen(false)
      fetchCustomers()
    } catch (err) {
      console.error('Failed to save customer:', err)
      const serverErrors = {}
      let msg = err?.response?.data?.message || 'Failed to save customer.'

      if (err?.response?.data?.errors && Array.isArray(err.response.data.errors)) {
        err.response.data.errors.forEach((e) => {
          serverErrors[e.field] = e.message
        })
        msg = err.response.data.errors.map((e) => e.message).join('. ')
      }

      setFormErrors((prev) => ({ ...prev, ...serverErrors }))
      setModalError(msg)
      showToast(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  // ── LEDGER STATEMENT MODAL HANDLERS ──────────────────────────────────────
  const handleOpenLedger = async (customer) => {
    setActiveLedgerCustomer(customer)
    setLedgerModalOpen(true)
    setShowAddVoucher(false)
    setVoucherForm({
      voucherType: 'Payment Received',
      voucherNo: `RCPT-${Math.floor(100 + Math.random() * 900)}`,
      date: new Date().toISOString().split('T')[0],
      amount: '',
      particulars: '',
      paymentMode: 'Bank Transfer (NEFT/RTGS)',
      reference: '',
      notes: '',
    })

    try {
      setLedgerLoading(true)
      const res = await customerService.getCustomerLedger(customer._id)
      if (res.data?.data) {
        setLedgerData(res.data.data)
      }
    } catch (err) {
      console.error('Failed to load ledger:', err)
      showToast('Failed to retrieve ledger statement.', 'error')
    } finally {
      setLedgerLoading(false)
    }
  }

  // Add Voucher to Ledger
  const handleSaveVoucher = async (e) => {
    e.preventDefault()
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) {
      showToast('Please enter a valid amount greater than 0', 'error')
      return
    }

    try {
      setVoucherSaving(true)
      const isInvoice = voucherForm.voucherType === 'Sales Invoice' || voucherForm.voucherType === 'Debit Note'
      const payload = {
        date: voucherForm.date,
        voucherType: voucherForm.voucherType,
        voucherNo: voucherForm.voucherNo || `VCH-${Date.now().toString().slice(-4)}`,
        particulars: voucherForm.particulars || `${voucherForm.voucherType} entry`,
        debit: isInvoice ? Number(voucherForm.amount) : 0,
        credit: isInvoice ? 0 : Number(voucherForm.amount),
        paymentMode: voucherForm.paymentMode,
        reference: voucherForm.reference,
        notes: voucherForm.notes,
      }

      await customerService.addCustomerLedgerEntry(activeLedgerCustomer._id, payload)

      // Refresh ledger
      const res = await customerService.getCustomerLedger(activeLedgerCustomer._id)
      if (res.data?.data) {
        setLedgerData(res.data.data)
      }
      setShowAddVoucher(false)
      showToast('Voucher posted to customer ledger successfully.')
      fetchCustomers() // Update overall receivables
    } catch (err) {
      showToast('Failed to post voucher to ledger.', 'error')
    } finally {
      setVoucherSaving(false)
    }
  }

  // Print Statement Window
  const handlePrintStatement = () => {
    window.print()
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6 max-w-full min-w-0 overflow-x-hidden animate-fade-in pb-12">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Customers & Party Accounts
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Customer profiles, GSTIN, credit limits, opening balances & live ledger statements
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleOpenAdd}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-xs sm:text-sm shadow-xs transition-all flex items-center gap-2 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Customer</span>
            </button>
          </div>
        </div>

        {/* Floating Toast Notification */}
        {toast && (
          <div className="fixed top-4 right-4 z-[9999] max-w-sm w-full animate-in fade-in slide-in-from-top-2 shadow-lg">
            <Alert
              type={toast.type === 'error' ? 'error' : 'success'}
              message={toast.message}
              onClose={() => setToast(null)}
            />
          </div>
        )}

        {/* ── TOP SUMMARY METRICS ───────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-navy-50 text-navy-800 flex items-center justify-center flex-shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Total Customers</span>
              <span className="text-lg sm:text-xl font-bold text-slate-900">
                {summary.totalCustomers || customers.length}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">
                {summary.activeCustomers || customers.length} Active Accounts
              </span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Opening Receivables</span>
              <span className="text-lg sm:text-xl font-bold text-blue-700 truncate block">
                {formatINR(summary.totalOpeningReceivable || 150500)}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">Initial book debt</span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <CreditCard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Total Credit Granted</span>
              <span className="text-lg sm:text-xl font-bold text-slate-900 truncate block">
                {formatINR(
                  customers.reduce((acc, c) => acc + (c.creditLimit || 0), 0) || 1200000
                )}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">Approved limits</span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">GST Registered</span>
              <span className="text-lg sm:text-xl font-bold text-blue-700">
                {customers.filter((c) => c.gstin).length} / {customers.length}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">B2B Tax Invoicing</span>
            </div>
          </div>
        </div>

        {/* ── SEARCH & FILTER CONTROLS ──────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, phone, email, GSTIN, city or state..."
              className="input-field pl-9 text-xs sm:text-sm"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* ── CUSTOMERS DIRECTORY ───────────────────────────────────────────── */}
        {loading ? (
          <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-navy-800" />
            <span>Loading customer directories...</span>
          </div>
        ) : customers.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
            <Users className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800 text-base">No customers found</h3>
            <p className="text-xs text-slate-500 mt-1">
              Add your first customer with GSTIN, billing address, and credit terms.
            </p>
            <button
              onClick={handleOpenAdd}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Add Customer</span>
            </button>
          </div>
        ) : (
          <div>
            {/* Desktop Table View (>= 768px) */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 min-w-[200px] whitespace-nowrap">Customer Details</th>
                      <th className="py-3 px-3 min-w-[160px] whitespace-nowrap">GSTIN & State</th>
                      <th className="py-3 px-3 min-w-[140px] whitespace-nowrap">Location</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Credit Limit</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Opening Balance</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Ledger & Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => {
                      const isRec = c.balanceType === 'receivable'
                      const creditPct =
                        c.creditLimit > 0
                          ? Math.min(100, Math.round(((c.openingBalance || 0) / c.creditLimit) * 100))
                          : 0

                      return (
                        <tr key={c._id} className="hover:bg-slate-50/80 transition-colors group">
                          <td className="py-3 px-4 align-middle">
                            <div className="flex items-center gap-2.5">
                              <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                                {c.name.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900 block truncate whitespace-nowrap">
                                  {c.name}
                                </span>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500 whitespace-nowrap">
                                  <a href={`tel:${c.phone}`} className="hover:underline text-slate-600">
                                    {c.phone}
                                  </a>
                                  {c.email && (
                                    <>
                                      <span>•</span>
                                      <span className="truncate max-w-[140px]">{c.email}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            {c.gstin ? (
                              <div className="whitespace-nowrap">
                                <span className="font-mono font-semibold text-slate-900 text-[11px] block">
                                  {c.gstin}
                                </span>
                                <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                                  {c.billingAddress?.state || 'State Registered'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">Unregistered (B2C)</span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-slate-600 align-middle whitespace-nowrap">
                            <span className="block font-medium">
                              {c.billingAddress?.city || '—'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {c.billingAddress?.state} {c.billingAddress?.pincode}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right align-middle whitespace-nowrap">
                            <span className="font-bold text-slate-900">
                              {formatINR(c.creditLimit)}
                            </span>
                            {c.creditLimit > 0 && (
                              <div className="mt-1 w-20 ml-auto h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    creditPct > 80
                                      ? 'bg-rose-500'
                                      : creditPct > 50
                                      ? 'bg-slate-500'
                                      : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${creditPct}%` }}
                                />
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right align-middle whitespace-nowrap">
                            <span
                              className={`font-bold ${
                                isRec ? 'text-slate-700' : 'text-blue-700'
                              }`}
                            >
                              {formatINR(c.openingBalance)}
                            </span>
                          <span
                            className={`text-[10px] ml-1 font-semibold px-1 py-0.2 rounded ${
                              isRec
                                ? 'bg-slate-100 text-slate-800 border border-slate-200'
                                : 'bg-blue-50 text-blue-800 border border-blue-200'
                            }`}
                          >
                            {isRec ? 'Dr' : 'Cr'}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {/* View Ledger Button */}
                            <button
                              onClick={() => handleOpenLedger(c)}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors text-[11px] font-bold flex items-center gap-1 shadow-xs"
                              title="Open Customer Ledger & Account Statement"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span>Ledger</span>
                            </button>

                            <button
                              onClick={() => handleOpenEdit(c)}
                              className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-800 border border-amber-200 rounded-lg transition shadow-2xs"
                              title="Edit Customer"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>

                            <button
                              onClick={() => handleDeleteCustomer(c._id, c.name)}
                              className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                              title="Delete Customer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              </div>
            </div>

            {/* Mobile Cards View (< 768px: 360, 375, 393, 412, 427, 440px) */}
            <div className="md:hidden space-y-3">
              {customers.map((c) => {
                const isRec = c.balanceType === 'receivable'

                return (
                  <div
                    key={c._id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 block truncate">
                            {c.name}
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {c.billingAddress?.city}, {c.billingAddress?.state}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => handleOpenEdit(c)}
                          className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-800 border border-amber-200 rounded-lg transition shadow-2xs"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteCustomer(c._id, c.name)}
                          className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Contact & GST details */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Phone</span>
                        <a href={`tel:${c.phone}`} className="font-semibold text-slate-800 hover:underline">
                          {c.phone}
                        </a>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">GSTIN</span>
                        <span className="font-mono font-semibold text-[11px] text-slate-800">
                          {c.gstin || 'Unregistered'}
                        </span>
                      </div>
                    </div>

                    {/* Balances & Credit limit */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Credit Limit</span>
                        <span className="font-bold text-slate-900">{formatINR(c.creditLimit)}</span>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Opening Balance</span>
                        <span
                          className={`font-bold ${isRec ? 'text-slate-700' : 'text-blue-700'}`}
                        >
                          {formatINR(c.openingBalance)} {isRec ? 'Dr' : 'Cr'}
                        </span>
                      </div>
                    </div>

                    {/* Mobile Ledger Action Button */}
                    <button
                      onClick={() => handleOpenLedger(c)}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>View Customer Ledger Statement</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── CUSTOMER LEDGER STATEMENT MODAL ───────────────────────────────── */}
        {ledgerModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden my-auto animate-slide-up">
              {/* Ledger Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3 flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                        {activeLedgerCustomer?.name}
                      </h2>
                      <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                        Party Ledger
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      Phone: {activeLedgerCustomer?.phone} • GSTIN: {activeLedgerCustomer?.gstin || 'N/A'} • {activeLedgerCustomer?.billingAddress?.city}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={handlePrintStatement}
                    className="p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold hidden sm:flex items-center gap-1.5 shadow-xs"
                    title="Print Statement"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Print</span>
                  </button>
                  <button
                    onClick={() => setLedgerModalOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Ledger Financial Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 p-3 sm:p-4 bg-slate-100/70 border-b border-slate-200 text-center flex-shrink-0">
                <div className="p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-medium block">Total Invoiced (Debit)</span>
                  <span className="text-sm sm:text-base font-bold text-slate-700">
                    {formatINR(ledgerData?.summary?.totalDebit)}
                  </span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-medium block">Total Received (Credit)</span>
                  <span className="text-sm sm:text-base font-bold text-blue-700">
                    {formatINR(ledgerData?.summary?.totalCredit)}
                  </span>
                </div>
                <div className="p-2 bg-blue-600 text-white rounded-xl shadow-xs">
                  <span className="text-[10px] text-blue-100 font-medium block">Net Closing Balance</span>
                  <span className="text-sm sm:text-base font-bold text-white">
                    {formatINR(ledgerData?.summary?.netClosingBalance)}{' '}
                    {ledgerData?.summary?.closingBalanceType}
                  </span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-medium block">Available Credit Limit</span>
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    {formatINR(ledgerData?.summary?.availableCredit)}
                  </span>
                </div>
              </div>

              {/* Action Strip: Add Voucher / Payment Button */}
              <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between flex-shrink-0">
                <span className="text-xs font-bold text-slate-700">
                  Chronological Ledger Statement
                </span>
                <button
                  onClick={() => setShowAddVoucher(!showAddVoucher)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors flex items-center gap-1.5 shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{showAddVoucher ? 'Hide Form' : 'Record Receipt / Invoice'}</span>
                </button>
              </div>

              {/* Add Voucher Form (Collapsible) */}
              {showAddVoucher && (
                <form
                  onSubmit={handleSaveVoucher}
                  className="p-4 bg-blue-50/50 border-b border-blue-200 space-y-3 flex-shrink-0 animate-slide-up text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-900">Post Transaction to Ledger</span>
                    <button
                      type="button"
                      onClick={() => setShowAddVoucher(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Voucher Type
                      </label>
                      <select
                        value={voucherForm.voucherType}
                        onChange={(e) => setVoucherForm({ ...voucherForm, voucherType: e.target.value })}
                        className="input-field text-xs py-1.5"
                      >
                        <option value="Payment Received">Payment Received (Receipt)</option>
                        <option value="Sales Invoice">Sales Invoice (Debit)</option>
                        <option value="Credit Note">Credit Note (Credit)</option>
                        <option value="Debit Note">Debit Note (Debit)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Voucher Date
                      </label>
                      <input
                        type="date"
                        value={voucherForm.date}
                        onChange={(e) => setVoucherForm({ ...voucherForm, date: e.target.value })}
                        className="input-field text-xs py-1.5"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Voucher / Ref No.
                      </label>
                      <input
                        type="text"
                        value={voucherForm.voucherNo}
                        onChange={(e) => setVoucherForm({ ...voucherForm, voucherNo: e.target.value })}
                        placeholder="RCPT-101 or INV-01"
                        className="input-field text-xs py-1.5"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Amount (₹) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="1"
                        value={voucherForm.amount}
                        onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                        placeholder="0.00"
                        className="input-field text-xs py-1.5 font-bold"
                        required
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Particulars / Description
                      </label>
                      <input
                        type="text"
                        value={voucherForm.particulars}
                        onChange={(e) => setVoucherForm({ ...voucherForm, particulars: e.target.value })}
                        placeholder="e.g. Payment received against invoice"
                        className="input-field text-xs py-1.5"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Payment Mode
                      </label>
                      <select
                        value={voucherForm.paymentMode}
                        onChange={(e) => setVoucherForm({ ...voucherForm, paymentMode: e.target.value })}
                        className="input-field text-xs py-1.5"
                      >
                        <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                        <option value="UPI / QR">UPI / QR Code</option>
                        <option value="Cash">Cash at Counter</option>
                        <option value="Cheque">Cheque</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={voucherSaving}
                        className="w-full py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs disabled:opacity-60"
                      >
                        {voucherSaving ? 'Posting...' : 'Post to Ledger'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Ledger Table Container */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-5">
                {ledgerLoading ? (
                  <div className="p-8 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-navy-800" />
                    <span>Loading statement entries...</span>
                  </div>
                ) : !ledgerData?.ledger || ledgerData.ledger.length === 0 ? (
                  <div className="p-8 text-center text-slate-400">
                    <Receipt className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                    <p>No ledger transactions recorded yet.</p>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-x-auto shadow-sm">
                    <table className="w-full text-left text-xs min-w-[600px]">
                      <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Voucher Details</th>
                          <th className="py-2.5 px-3">Particulars</th>
                          <th className="py-2.5 px-3 text-right">Debit (₹)</th>
                          <th className="py-2.5 px-3 text-right">Credit (₹)</th>
                          <th className="py-2.5 px-3 text-right">Running Balance (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledgerData.ledger.map((entry, idx) => (
                          <tr key={entry._id || idx} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                              {new Date(entry.date).toLocaleDateString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="font-semibold text-slate-900 block">
                                {entry.voucherType}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {entry.voucherNo}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                              {entry.particulars}
                              {entry.paymentMode && entry.paymentMode !== 'None' && (
                                <span className="block text-[10px] text-slate-400">
                                  Mode: {entry.paymentMode}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                              {entry.debit > 0 ? formatINR(entry.debit) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold text-blue-700">
                              {entry.credit > 0 ? formatINR(entry.credit) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                              {formatINR(entry.runningBalance)}{' '}
                              <span
                                className={`text-[10px] px-1 rounded ${
                                  entry.balanceType === 'Dr'
                                    ? 'bg-slate-100 text-slate-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {entry.balanceType}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Ledger Modal Footer */}
              <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500 flex-shrink-0">
                <span>Account Statement generated as of {new Date().toLocaleDateString('en-IN')}</span>
                <button
                  onClick={() => setLedgerModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── ADD / EDIT CUSTOMER MODAL ─────────────────────────────────────── */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-slide-up">
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {editingId ? 'Edit Customer Details' : 'Add New Customer'}
                    </h2>
                    <p className="text-xs text-slate-500">Contact information, GSTIN, and credit terms</p>
                  </div>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSaveCustomer} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {/* Modal Error Alert */}
                {modalError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5 animate-in fade-in">
                    <AlertTriangle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
                    <div className="flex-1 font-medium">{modalError}</div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="sm:col-span-2">
                    <FormField
                      label="Customer / Business Name *"
                      name="name"
                      value={form.name}
                      onChange={(e) => {
                        setForm({ ...form, name: e.target.value })
                        if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: undefined }))
                      }}
                      placeholder="e.g. Sunrise Garments Pvt Ltd"
                      error={formErrors.name}
                      required
                    />
                  </div>

                  <FormField
                    label="Phone / Mobile *"
                    name="phone"
                    value={form.phone}
                    onChange={(e) => {
                      setForm({ ...form, phone: e.target.value })
                      if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: undefined }))
                    }}
                    placeholder="+91 98401 23456"
                    error={formErrors.phone}
                    required
                  />

                  <FormField
                    label="Email Address"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value })
                      if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }))
                    }}
                    placeholder="accounts@client.com"
                    error={formErrors.email}
                  />

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>GST Identification Number (GSTIN)</span>
                      <span className="text-[11px] font-normal text-slate-400">Optional for unregistered buyers</span>
                    </label>
                    <input
                      type="text"
                      value={form.gstin}
                      onChange={handleGstinChange}
                      placeholder="33AAACA1234F1Z5"
                      maxLength={15}
                      className={`input-field font-mono text-sm uppercase ${
                        formErrors.gstin ? 'border-red-500 focus:border-red-500 ring-1 ring-red-500/20' : ''
                      }`}
                    />
                    {formErrors.gstin ? (
                      <p className="text-red-500 text-xs mt-1 font-medium">{formErrors.gstin}</p>
                    ) : (
                      <span className="text-[11px] text-slate-400 mt-0.5 block">
                        Auto-detects State from first 2 digits (e.g. 33 for Tamil Nadu, 29 for Karnataka).
                      </span>
                    )}
                  </div>
                </div>

                {/* Billing Address Section */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-blue-600" />
                    <span>Billing Address & Tax Jurisdiction</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <FormField
                        label="Street / Industrial Estate"
                        value={form.billingAddress.street}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            billingAddress: { ...form.billingAddress, street: e.target.value },
                          })
                        }
                        placeholder="Door / Plot No, Street Name"
                      />
                    </div>

                    <FormField
                      label="City / Town"
                      value={form.billingAddress.city}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          billingAddress: { ...form.billingAddress, city: e.target.value },
                        })
                      }
                      placeholder="Chennai"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        State (Place of Supply)
                      </label>
                      <select
                        value={form.billingAddress.state}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            billingAddress: { ...form.billingAddress, state: e.target.value },
                          })
                        }
                        className="input-field text-sm"
                      >
                        {INDIAN_STATES.map((s) => (
                          <option key={s.code} value={s.name}>
                            {s.code} - {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <FormField
                      label="Pincode"
                      value={form.billingAddress.pincode}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          billingAddress: { ...form.billingAddress, pincode: e.target.value },
                        })
                      }
                      placeholder="600032"
                      maxLength={6}
                    />
                  </div>
                </div>

                {/* Credit Terms & Opening Balance */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <CreditCard className="h-4 w-4 text-blue-600" />
                    <span>Credit Terms & Opening Ledger Balance</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                      label="Credit Limit (₹)"
                      type="number"
                      step="any"
                      min={0}
                      value={form.creditLimit}
                      onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
                      placeholder="500000"
                    />

                    <FormField
                      label="Opening Balance (₹)"
                      type="number"
                      step="any"
                      min={0}
                      value={form.openingBalance}
                      onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                      placeholder="0"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Balance Type
                      </label>
                      <select
                        value={form.balanceType}
                        onChange={(e) => setForm({ ...form, balanceType: e.target.value })}
                        className="input-field text-sm font-semibold"
                      >
                        <option value="receivable">Receivable (Dr - Customer owes you)</option>
                        <option value="payable">Payable (Cr - You owe customer)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Notes & Terms
                  </label>
                  <textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="input-field text-xs"
                    placeholder="Payment terms, special discounts, or relationship notes..."
                  />
                </div>

                {/* Modal Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shadow-xs flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    <span>{saving ? 'Saving...' : editingId ? 'Update Customer' : 'Save Customer'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

export default CustomersPage
