import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Truck,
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
  Building2,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import supplierService from '../services/supplierService'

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

const PAYMENT_TERMS_OPTIONS = [
  'Net 15 Days',
  'Net 30 Days',
  'Net 45 Days',
  'Net 60 Days',
  'Immediate / COD',
  'Advance 100%',
]

const emptySupplierForm = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  gstin: '',
  pan: '',
  paymentTerms: 'Net 30 Days',
  openingBalance: 0,
  balanceType: 'payable',
  isActive: true,
  notes: '',
  address: {
    street: '',
    city: '',
    state: 'Tamil Nadu',
    pincode: '',
  },
  bankDetails: {
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    branch: '',
    upiId: '',
  },
}

const emptyVoucherForm = {
  voucherType: 'Payment Made',
  voucherNo: '',
  date: new Date().toISOString().split('T')[0],
  amount: '',
  paymentMode: 'Bank Transfer (NEFT/RTGS)',
  reference: '',
  particulars: '',
  notes: '',
}

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const SuppliersPage = () => {
  const [suppliers, setSuppliers] = useState([])
  const [stats, setStats] = useState({
    totalSuppliers: 0,
    activeSuppliers: 0,
    totalPayable: 0,
    totalAdvance: 0,
    gstRegistered: 0,
  })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [termsFilter, setTermsFilter] = useState('all')

  // Supplier Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptySupplierForm)
  const [formErrors, setFormErrors] = useState({})
  const [saving, setSaving] = useState(false)

  // Ledger Statement Modal
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false)
  const [activeSupplier, setActiveSupplier] = useState(null)
  const [ledgerData, setLedgerData] = useState(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)

  // Ledger Voucher Entry form inside modal
  const [showVoucherForm, setShowVoucherForm] = useState(false)
  const [voucherForm, setVoucherForm] = useState(emptyVoucherForm)
  const [voucherSaving, setVoucherSaving] = useState(false)
  const [voucherError, setVoucherError] = useState('')

  // Toast / feedback message
  const [toast, setToast] = useState(null)
  const [copiedBank, setCopiedBank] = useState(false)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Fetch Suppliers list
  const fetchSuppliers = useCallback(async () => {
    try {
      setLoading(true)
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (statusFilter !== 'all') params.status = statusFilter
      if (termsFilter !== 'all') params.terms = termsFilter

      const res = await supplierService.getSuppliers(params)
      if (res.data?.success) {
        setSuppliers(res.data.data.suppliers || [])
        if (res.data.data.stats) {
          setStats(res.data.data.stats)
        }
      }
    } catch (err) {
      console.error('Error fetching suppliers:', err)
      showToast('Failed to load suppliers. Ensure backend is running.', 'error')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter, termsFilter])

  useEffect(() => {
    fetchSuppliers()
  }, [fetchSuppliers])

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingId(null)
    setForm(emptySupplierForm)
    setFormErrors({})
    setModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEdit = (supplier) => {
    setEditingId(supplier._id)
    setForm({
      name: supplier.name || '',
      contactPerson: supplier.contactPerson || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      gstin: supplier.gstin || '',
      pan: supplier.pan || '',
      paymentTerms: supplier.paymentTerms || 'Net 30 Days',
      openingBalance: supplier.openingBalance || 0,
      balanceType: supplier.balanceType || 'payable',
      isActive: supplier.isActive !== false,
      notes: supplier.notes || '',
      address: {
        street: supplier.address?.street || '',
        city: supplier.address?.city || '',
        state: supplier.address?.state || 'Tamil Nadu',
        pincode: supplier.address?.pincode || '',
      },
      bankDetails: {
        bankName: supplier.bankDetails?.bankName || '',
        accountNumber: supplier.bankDetails?.accountNumber || '',
        ifscCode: supplier.bankDetails?.ifscCode || '',
        branch: supplier.bankDetails?.branch || '',
        upiId: supplier.bankDetails?.upiId || '',
      },
    })
    setFormErrors({})
    setModalOpen(true)
  }

  // Auto-detect state & PAN from GSTIN
  const handleGstinChange = (e) => {
    const gstinVal = e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 15)
    let detectedState = form.address.state
    let detectedPan = form.pan

    if (gstinVal.length >= 2) {
      const stateCode = gstinVal.substring(0, 2)
      const matched = INDIAN_STATES.find((s) => s.code === stateCode)
      if (matched) detectedState = matched.name
    }
    if (gstinVal.length >= 12) {
      detectedPan = gstinVal.substring(2, 12)
    }

    setForm((prev) => ({
      ...prev,
      gstin: gstinVal,
      pan: detectedPan,
      address: {
        ...prev.address,
        state: detectedState,
      },
    }))
  }

  // Validate form
  const validateForm = () => {
    const errors = {}
    if (!form.name.trim()) errors.name = 'Vendor name is required'
    if (!form.phone.trim()) errors.phone = 'Phone number is required'
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errors.email = 'Invalid email address'
    }
    if (
      form.gstin &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(form.gstin)
    ) {
      errors.gstin = 'Invalid GSTIN (format: 22AAAAA0000A1Z5)'
    }
    if (form.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(form.pan)) {
      errors.pan = 'Invalid PAN (format: AAAAA0000A)'
    }
    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Submit supplier form
  const handleSubmitSupplier = async (e) => {
    e.preventDefault()
    if (!validateForm()) return

    try {
      setSaving(true)
      if (editingId) {
        await supplierService.updateSupplier(editingId, form)
        showToast('Supplier updated successfully.')
      } else {
        await supplierService.createSupplier(form)
        showToast('Supplier registered successfully.')
      }
      setModalOpen(false)
      fetchSuppliers()
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save supplier details.'
      showToast(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  // Delete Supplier
  const handleDeleteSupplier = async (supplier) => {
    if (
      !window.confirm(
        `Are you sure you want to remove "${supplier.name}" and all associated ledger records? This action cannot be undone.`
      )
    ) {
      return
    }

    try {
      await supplierService.deleteSupplier(supplier._id)
      showToast('Supplier removed successfully.')
      fetchSuppliers()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete supplier.', 'error')
    }
  }

  // Open Ledger Statement
  const handleOpenLedger = async (supplier) => {
    setActiveSupplier(supplier)
    setLedgerModalOpen(true)
    setShowVoucherForm(false)
    setVoucherError('')
    setLedgerLoading(true)

    try {
      const res = await supplierService.getSupplierLedger(supplier._id)
      if (res.data?.success) {
        setLedgerData(res.data.data)
      }
    } catch (err) {
      console.error('Error loading supplier ledger:', err)
      showToast('Failed to load supplier ledger statement.', 'error')
    } finally {
      setLedgerLoading(false)
    }
  }

  // Save new voucher entry in ledger
  const handleSaveVoucher = async (e) => {
    e.preventDefault()
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) {
      setVoucherError('Please enter a valid amount greater than 0')
      return
    }
    setVoucherError('')

    try {
      setVoucherSaving(true)
      const amt = Number(voucherForm.amount)
      let debit = 0
      let credit = 0

      // In supplier ledger:
      // Payments made / Debit note: reduces liability = Debit (Dr)
      // Purchase bill / Credit note: increases liability = Credit (Cr)
      if (['Payment Made', 'Debit Note'].includes(voucherForm.voucherType)) {
        debit = amt
      } else {
        credit = amt
      }

      const payload = {
        voucherType: voucherForm.voucherType,
        voucherNo: voucherForm.voucherNo || `VCH-${Date.now().toString().slice(-4)}`,
        date: voucherForm.date || new Date().toISOString(),
        debit,
        credit,
        particulars:
          voucherForm.particulars ||
          (voucherForm.voucherType === 'Payment Made'
            ? `Paid via ${voucherForm.paymentMode}`
            : 'Purchased goods/materials'),
        paymentMode: voucherForm.paymentMode,
        reference: voucherForm.reference,
        notes: voucherForm.notes,
      }

      await supplierService.addSupplierLedgerEntry(activeSupplier._id, payload)
      showToast('Ledger voucher recorded successfully.')

      // Reset form and reload ledger
      setVoucherForm(emptyVoucherForm)
      setShowVoucherForm(false)

      const res = await supplierService.getSupplierLedger(activeSupplier._id)
      if (res.data?.success) {
        setLedgerData(res.data.data)
      }
      fetchSuppliers()
    } catch (err) {
      setVoucherError(err.response?.data?.message || 'Failed to record voucher.')
    } finally {
      setVoucherSaving(false)
    }
  }

  // Copy bank details helper
  const handleCopyBank = () => {
    if (!ledgerData?.supplier?.bankDetails) return
    const b = ledgerData.supplier.bankDetails
    const text = `Supplier: ${ledgerData.supplier.name}\nBank: ${b.bankName || 'N/A'}\nA/C: ${b.accountNumber || 'N/A'}\nIFSC: ${b.ifscCode || 'N/A'}\nBranch: ${b.branch || 'N/A'}\nUPI: ${b.upiId || 'N/A'}`
    navigator.clipboard.writeText(text)
    setCopiedBank(true)
    setTimeout(() => setCopiedBank(false), 2500)
  }

  // Print ledger handler
  const handlePrint = () => {
    window.print()
  }

  return (
    <DashboardLayout>
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 md:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Toast Alert */}
        {toast && (
          <div className="fixed top-4 right-4 z-50 max-w-sm w-full animate-in fade-in slide-in-from-top-2">
            <Alert
              type={toast.type === 'error' ? 'error' : 'success'}
              message={toast.message}
              onClose={() => setToast(null)}
            />
          </div>
        )}

        {/* ── Page Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
                <Truck className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Suppliers & Vendors
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Manage vendor profiles, GSTIN, payment terms, bank accounts, and party statement ledgers
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchSuppliers}
              disabled={loading}
              className="p-2 sm:px-3 sm:py-2 bg-white border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 text-xs sm:text-sm font-medium transition flex items-center gap-1.5 shadow-sm"
              title="Refresh supplier list"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-teal-600' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              onClick={handleOpenCreate}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs sm:text-sm font-medium shadow-sm transition active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Supplier</span>
            </button>
          </div>
        </div>

        {/* ── KPI Stat Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: Total Suppliers */}
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-blue-50 text-blue-600 rounded-lg flex-shrink-0">
              <Truck className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 truncate">Total Vendors</p>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                {stats.totalSuppliers}
              </h3>
              <p className="text-[11px] text-emerald-600 font-medium">
                {stats.activeSuppliers} active
              </p>
            </div>
          </div>

          {/* Card 2: Total Payables (Liability) */}
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-amber-50 text-amber-600 rounded-lg flex-shrink-0">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 truncate">Total Payables (Cr)</p>
              <h3 className="text-lg sm:text-xl font-bold text-amber-700 truncate">
                {formatINR(stats.totalPayable)}
              </h3>
              <p className="text-[11px] text-slate-400">Bills to be settled</p>
            </div>
          </div>

          {/* Card 3: Total Advance Paid (Dr) */}
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-emerald-50 text-emerald-600 rounded-lg flex-shrink-0">
              <ArrowUpRight className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 truncate">Advance Paid (Dr)</p>
              <h3 className="text-lg sm:text-xl font-bold text-emerald-700 truncate">
                {formatINR(stats.totalAdvance)}
              </h3>
              <p className="text-[11px] text-slate-400">Prepaid with vendors</p>
            </div>
          </div>

          {/* Card 4: GST Registered */}
          <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-purple-50 text-purple-600 rounded-lg flex-shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500 truncate">GST Registered</p>
              <h3 className="text-lg sm:text-xl font-bold text-purple-700 truncate">
                {stats.gstRegistered}
              </h3>
              <p className="text-[11px] text-slate-400">With valid GSTIN</p>
            </div>
          </div>
        </div>

        {/* ── Search & Filter Controls ── */}
        <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            {/* Search input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search vendor name, contact person, phone, GSTIN, city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50/50"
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

            {/* Filter by Payment Terms */}
            <div className="flex gap-2">
              <select
                value={termsFilter}
                onChange={(e) => setTermsFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="all">All Terms</option>
                {PAYMENT_TERMS_OPTIONS.map((term) => (
                  <option key={term} value={term}>
                    {term}
                  </option>
                ))}
              </select>

              {/* Filter by Status */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── Content: Loading / Empty / Responsive Views ── */}
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-teal-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading suppliers directory...</p>
          </div>
        ) : suppliers.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
            <div className="p-3 bg-slate-100 text-slate-400 rounded-full w-12 h-12 mx-auto mb-3 flex items-center justify-center">
              <Truck className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-800">No suppliers found</h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
              {search || statusFilter !== 'all' || termsFilter !== 'all'
                ? 'Try adjusting your search criteria or filter options.'
                : 'Get started by creating your first vendor profile.'}
            </p>
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-teal-700 transition"
            >
              <Plus className="h-4 w-4" />
              Add First Supplier
            </button>
          </div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════════
                MOBILE VIEW: Touch-friendly cards (< 768px: 360px - 440px)
                ══════════════════════════════════════════════════════════════ */}
            <div className="block md:hidden space-y-3">
              {suppliers.map((supplier) => {
                const bal = supplier.currentBalance || 0
                const isPayable = supplier.currentBalanceType === 'payable'

                return (
                  <div
                    key={supplier._id}
                    className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-sm space-y-3"
                  >
                    {/* Header: Name, Active status, Terms */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 truncate">
                            {supplier.name}
                          </span>
                          {!supplier.isActive && (
                            <span className="px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-600 rounded">
                              Inactive
                            </span>
                          )}
                        </div>
                        {supplier.contactPerson && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            Contact: {supplier.contactPerson}
                          </p>
                        )}
                      </div>

                      <span className="flex-shrink-0 px-2 py-0.5 text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-md">
                        {supplier.paymentTerms || 'Net 30'}
                      </span>
                    </div>

                    {/* Contact details */}
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-lg border border-slate-100">
                      <a
                        href={`tel:${supplier.phone}`}
                        className="flex items-center gap-1.5 truncate text-slate-700 hover:text-teal-600"
                      >
                        <Phone className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                        <span className="truncate">{supplier.phone}</span>
                      </a>
                      {supplier.gstin ? (
                        <div className="flex items-center gap-1 truncate text-slate-700">
                          <span className="font-semibold text-[10px] text-purple-700 bg-purple-100 px-1 rounded">
                            GST
                          </span>
                          <span className="truncate font-mono text-[11px]">{supplier.gstin}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 text-slate-400 text-[11px]">
                          Unregistered
                        </div>
                      )}

                      {supplier.address?.city && (
                        <div className="flex items-center gap-1.5 truncate text-slate-600 col-span-2">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                          <span className="truncate">
                            {supplier.address.city}
                            {supplier.address.state ? `, ${supplier.address.state}` : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Balance & Actions row */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                          Current Balance
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-sm font-bold ${
                              isPayable ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatINR(bal)}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 text-[10px] font-semibold rounded ${
                              isPayable
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isPayable ? 'Cr (Payable)' : 'Dr (Advance)'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenLedger(supplier)}
                          className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Ledger</span>
                        </button>
                        <button
                          onClick={() => handleOpenEdit(supplier)}
                          className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition"
                          title="Edit supplier"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteSupplier(supplier)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition"
                          title="Delete supplier"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* ══════════════════════════════════════════════════════════════
                DESKTOP TABLE VIEW (>= 768px: 768, 960, 1032, 1280px)
                ══════════════════════════════════════════════════════════════ */}
            <div className="hidden md:block bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">Vendor Details</th>
                      <th className="py-3 px-4 min-w-[160px] whitespace-nowrap">Tax & Location</th>
                      <th className="py-3 px-4 min-w-[120px] whitespace-nowrap">Terms</th>
                      <th className="py-3 px-4 min-w-[160px] whitespace-nowrap">Bank Account</th>
                      <th className="py-3 px-4 text-right min-w-[140px] whitespace-nowrap">Current Balance</th>
                      <th className="py-3 px-4 text-center w-28 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {suppliers.map((supplier) => {
                      const bal = supplier.currentBalance || 0
                      const isPayable = supplier.currentBalanceType === 'payable'

                      return (
                        <tr
                          key={supplier._id}
                          className="hover:bg-slate-50/80 transition duration-150"
                        >
                          {/* Vendor Details */}
                          <td className="py-3 px-4 align-middle">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5 whitespace-nowrap">
                              <span>{supplier.name}</span>
                              {!supplier.isActive && (
                                <span className="px-1.5 py-0.2 text-[10px] bg-slate-100 text-slate-500 rounded font-normal">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 space-y-0.5 mt-0.5 whitespace-nowrap">
                              {supplier.contactPerson && (
                                <p className="text-slate-600 font-medium whitespace-nowrap">
                                  Attn: {supplier.contactPerson}
                                </p>
                              )}
                              <div className="flex items-center gap-3 text-slate-500 whitespace-nowrap">
                                <a
                                  href={`tel:${supplier.phone}`}
                                  className="hover:text-teal-600 flex items-center gap-1"
                                >
                                  <Phone className="h-3 w-3" />
                                  <span>{supplier.phone}</span>
                                </a>
                                {supplier.email && (
                                  <a
                                    href={`mailto:${supplier.email}`}
                                    className="hover:text-teal-600 flex items-center gap-1"
                                  >
                                    <Mail className="h-3 w-3" />
                                    <span className="truncate max-w-[140px]">{supplier.email}</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Tax & Location */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            {supplier.gstin ? (
                              <div className="space-y-0.5">
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-mono text-[11px] font-semibold border border-purple-100 whitespace-nowrap">
                                  <span>{supplier.gstin}</span>
                                </div>
                                {supplier.pan && (
                                  <p className="text-[11px] text-slate-500 font-mono whitespace-nowrap">
                                    PAN: {supplier.pan}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Unregistered</span>
                            )}
                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-1 whitespace-nowrap">
                              <MapPin className="h-3 w-3 text-slate-400 flex-shrink-0" />
                              <span className="truncate max-w-[140px]">
                                {supplier.address?.city || 'City N/A'}
                                {supplier.address?.state ? `, ${supplier.address.state}` : ''}
                              </span>
                            </div>
                          </td>

                          {/* Payment Terms */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                              <Clock className="h-3 w-3 mr-1" />
                              {supplier.paymentTerms || 'Net 30 Days'}
                            </span>
                          </td>

                          {/* Bank details */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            {supplier.bankDetails?.bankName || supplier.bankDetails?.accountNumber ? (
                              <div className="text-xs space-y-0.5 whitespace-nowrap">
                                <p className="font-semibold text-slate-800">
                                  {supplier.bankDetails.bankName || 'Bank'}
                                </p>
                                <p className="font-mono text-slate-500 text-[11px]">
                                  A/C: ••••{supplier.bankDetails.accountNumber.slice(-4)}
                                </p>
                                {supplier.bankDetails.ifscCode && (
                                  <p className="font-mono text-[10px] text-slate-400 uppercase">
                                    IFSC: {supplier.bankDetails.ifscCode}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Not set</span>
                            )}
                          </td>

                          {/* Current Balance */}
                          <td className="py-3 px-4 text-right">
                            <div className="font-bold text-sm text-slate-900">
                              {formatINR(bal)}
                            </div>
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded mt-0.5 ${
                                isPayable
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isPayable ? 'Payable (Cr)' : 'Advance (Dr)'}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleOpenLedger(supplier)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-medium transition flex items-center gap-1 shadow-sm"
                                title="View party statement / Ledger"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>Ledger</span>
                              </button>
                              <button
                                onClick={() => handleOpenEdit(supplier)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition"
                                title="Edit supplier details"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSupplier(supplier)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition"
                                title="Delete supplier"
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
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════
            PARTY STATEMENT / SUPPLIER LEDGER MODAL
            ══════════════════════════════════════════════════════════════ */}
        {ledgerModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Modal Header */}
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-teal-500/20 text-teal-400 rounded-lg flex-shrink-0">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold truncate">
                      {ledgerData?.supplier?.name || activeSupplier?.name}
                    </h2>
                    <p className="text-xs text-slate-400 flex items-center gap-2 truncate">
                      <span>Statement of Account (Party Ledger)</span>
                      <span>•</span>
                      <span className="text-teal-400">
                        Terms: {ledgerData?.supplier?.paymentTerms || 'Net 30'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={handlePrint}
                    className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                    title="Print ledger statement"
                  >
                    <Printer className="h-4 w-4" />
                    <span className="hidden sm:inline">Print Statement</span>
                  </button>
                  <button
                    onClick={() => setLedgerModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5 bg-slate-50/50">
                {ledgerLoading ? (
                  <div className="py-16 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-teal-600 mx-auto mb-3" />
                    <p className="text-sm text-slate-600 font-medium">
                      Loading party ledger statement...
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Top Row: Vendor & Bank Info Card + Financial Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                      {/* Vendor & Bank Info */}
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs space-y-2.5 text-xs text-slate-600">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                            <Building2 className="h-4 w-4 text-teal-600" />
                            Vendor & Remittance Profile
                          </span>
                          <button
                            onClick={handleCopyBank}
                            className="text-[11px] text-teal-700 hover:text-teal-800 font-medium flex items-center gap-1 bg-teal-50 px-2 py-0.5 rounded transition"
                          >
                            {copiedBank ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy Bank Details</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                              Phone / Mobile
                            </span>
                            <span className="font-medium text-slate-800">
                              {ledgerData?.supplier?.phone || 'N/A'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                              GSTIN Number
                            </span>
                            <span className="font-mono text-purple-700 font-semibold">
                              {ledgerData?.supplier?.gstin || 'Unregistered'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                              Bank Name & A/C
                            </span>
                            <span className="font-medium text-slate-800">
                              {ledgerData?.supplier?.bankDetails?.bankName || 'N/A'} -{' '}
                              {ledgerData?.supplier?.bankDetails?.accountNumber || 'N/A'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                              IFSC Code & Branch
                            </span>
                            <span className="font-mono text-slate-800 font-semibold">
                              {ledgerData?.supplier?.bankDetails?.ifscCode || 'N/A'} (
                              {ledgerData?.supplier?.bankDetails?.branch || 'Main'})
                            </span>
                          </div>
                          {ledgerData?.supplier?.bankDetails?.upiId && (
                            <div className="col-span-2">
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                UPI VPA
                              </span>
                              <span className="font-mono text-teal-700 font-semibold">
                                {ledgerData.supplier.bankDetails.upiId}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Financial KPI Summary */}
                      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
                        <div className="border-b border-slate-100 pb-2">
                          <span className="font-semibold text-slate-800 text-xs flex items-center gap-1.5">
                            <IndianRupee className="h-4 w-4 text-indigo-600" />
                            Account Position Summary
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 bg-slate-50 rounded-lg">
                            <span className="text-[10px] text-slate-500 uppercase font-semibold block">
                              Total Bills (Cr)
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-slate-800">
                              {formatINR(ledgerData?.summary?.totalCredit)}
                            </span>
                          </div>
                          <div className="p-2 bg-emerald-50 rounded-lg">
                            <span className="text-[10px] text-emerald-700 uppercase font-semibold block">
                              Total Paid (Dr)
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-emerald-700">
                              {formatINR(ledgerData?.summary?.totalDebit)}
                            </span>
                          </div>
                          <div
                            className={`p-2 rounded-lg ${
                              ledgerData?.summary?.closingBalanceType === 'payable'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            <span className="text-[10px] uppercase font-bold block">
                              Net Payable (Cr)
                            </span>
                            <span className="text-xs sm:text-sm font-extrabold">
                              {formatINR(ledgerData?.summary?.netClosingBalance)}
                            </span>
                          </div>
                        </div>

                        {/* Action row to toggle voucher creation */}
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs text-slate-500">
                            Status:{' '}
                            <strong className="text-slate-800">
                              {ledgerData?.summary?.closingBalanceType === 'payable'
                                ? 'Amount Owed to Vendor'
                                : 'Advance Available'}
                            </strong>
                          </span>
                          <button
                            onClick={() => setShowVoucherForm(!showVoucherForm)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-medium shadow-xs transition"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>{showVoucherForm ? 'Cancel Entry' : 'Record Payment / Bill'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Collapsible Record Voucher Form */}
                    {showVoucherForm && (
                      <form
                        onSubmit={handleSaveVoucher}
                        className="bg-white p-4 sm:p-5 rounded-xl border-2 border-teal-500/40 shadow-md space-y-4 animate-in fade-in duration-200"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Receipt className="h-4 w-4 text-teal-600" />
                            Record Transaction Voucher
                          </h4>
                          <span className="text-[11px] text-slate-500">
                            Auto updates party statement and closing balance
                          </span>
                        </div>

                        {voucherError && (
                          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs">
                            {voucherError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Voucher Type *
                            </label>
                            <select
                              value={voucherForm.voucherType}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, voucherType: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                            >
                              <option value="Payment Made">Payment Made (Debit Dr - Reduces Liability)</option>
                              <option value="Purchase Bill">Purchase Bill (Credit Cr - Increases Liability)</option>
                              <option value="Debit Note">Debit Note (Dr - Purchase Return/Rate Diff)</option>
                              <option value="Credit Note">Credit Note (Cr - Extra Charge/Adjustment)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Amount (₹) *
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0.00"
                              value={voucherForm.amount}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, amount: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                              required
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Voucher Date
                            </label>
                            <input
                              type="date"
                              value={voucherForm.date}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, date: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Payment Mode
                            </label>
                            <select
                              value={voucherForm.paymentMode}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, paymentMode: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                            >
                              <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                              <option value="UPI / QR">UPI / QR</option>
                              <option value="Cheque">Cheque</option>
                              <option value="Cash">Cash</option>
                              <option value="None">None (Credit Purchase)</option>
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Particulars / Description
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Paid via SBI UTR #901284819 towards yarn bill"
                              value={voucherForm.particulars}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, particulars: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Bill / Ref #
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. BYM/2026/089"
                              value={voucherForm.reference}
                              onChange={(e) =>
                                setVoucherForm({ ...voucherForm, reference: e.target.value })
                              }
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-end">
                            <button
                              type="submit"
                              disabled={voucherSaving}
                              className="w-full py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              {voucherSaving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Save className="h-4 w-4" />
                              )}
                              <span>Save Voucher</span>
                            </button>
                          </div>
                        </div>
                      </form>
                    )}

                    {/* Statement Entries Table */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Transactions & Running Balance
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Total {ledgerData?.ledger?.length || 0} entries
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50/60 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3">Voucher #</th>
                              <th className="py-2.5 px-3">Type</th>
                              <th className="py-2.5 px-3">Particulars</th>
                              <th className="py-2.5 px-3 text-right text-emerald-700">
                                Debit / Paid (₹)
                              </th>
                              <th className="py-2.5 px-3 text-right text-slate-800">
                                Credit / Bill (₹)
                              </th>
                              <th className="py-2.5 px-3 text-right">Running Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ledgerData?.ledger && ledgerData.ledger.length > 0 ? (
                              ledgerData.ledger.map((entry, idx) => (
                                <tr key={entry._id || idx} className="hover:bg-slate-50/70">
                                  <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                                    {new Date(entry.date).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-500 text-[11px]">
                                    {entry.voucherNo || '-'}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                        entry.voucherType === 'Purchase Bill'
                                          ? 'bg-blue-50 text-blue-700'
                                          : entry.voucherType === 'Payment Made'
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : entry.voucherType === 'Opening Balance'
                                          ? 'bg-purple-50 text-purple-700'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {entry.voucherType}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-slate-700 max-w-[220px] truncate">
                                    {entry.particulars || '-'}
                                    {entry.reference && (
                                      <span className="text-[10px] text-slate-400 block truncate">
                                        Ref: {entry.reference}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right font-medium text-emerald-700">
                                    {entry.debit > 0 ? formatINR(entry.debit) : '-'}
                                  </td>
                                  <td className="py-2 px-3 text-right font-medium text-slate-800">
                                    {entry.credit > 0 ? formatINR(entry.credit) : '-'}
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap font-bold">
                                    <span
                                      className={
                                        entry.runningBalanceType === 'Cr'
                                          ? 'text-amber-800'
                                          : 'text-emerald-800'
                                      }
                                    >
                                      {entry.runningBalanceDisplay}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan="7" className="py-8 text-center text-slate-400">
                                  No ledger transactions recorded yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-4 sm:px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between flex-shrink-0">
                <span className="text-xs text-slate-500">
                  AccuBooks Vendor Party Statement Ledger
                </span>
                <button
                  onClick={() => setLedgerModalOpen(false)}
                  className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            ADD / EDIT SUPPLIER MODAL
            ══════════════════════════════════════════════════════════════ */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-teal-500/20 text-teal-400 rounded-lg">
                    <Truck className="h-5 w-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold">
                    {editingId ? 'Edit Supplier Profile' : 'Add New Supplier / Vendor'}
                  </h3>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Form Content */}
              <form onSubmit={handleSubmitSupplier} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-4">
                {/* Section 1: Basic Information */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-2 flex items-center gap-1.5">
                    <Building className="h-3.5 w-3.5" />
                    Vendor Identity & Contact
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <FormField
                        label="Vendor / Business Name *"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        error={formErrors.name}
                        placeholder="e.g. Bharat Yarn Mills Ltd"
                        required
                      />
                    </div>
                    <FormField
                      label="Contact Person Name"
                      value={form.contactPerson}
                      onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                      placeholder="e.g. K. R. Natarajan"
                    />
                    <FormField
                      label="Phone / Mobile Number *"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      error={formErrors.phone}
                      placeholder="+91 98422 11223"
                      required
                    />
                    <div className="sm:col-span-2">
                      <FormField
                        label="Email Address"
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        error={formErrors.email}
                        placeholder="sales@bharatyarn.com"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: GST & Tax Defaults */}
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-2 flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5" />
                    GSTIN & Tax Details
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <FormField
                        label="GSTIN (15 Digits)"
                        value={form.gstin}
                        onChange={handleGstinChange}
                        error={formErrors.gstin}
                        placeholder="33AABCB1234M1Z2"
                        className="font-mono uppercase"
                      />
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Auto-detects State and PAN from GSTIN
                      </p>
                    </div>
                    <FormField
                      label="PAN (10 Characters)"
                      value={form.pan}
                      onChange={(e) =>
                        setForm({ ...form, pan: e.target.value.toUpperCase().slice(0, 10) })
                      }
                      error={formErrors.pan}
                      placeholder="AABCB1234M"
                      className="font-mono uppercase"
                    />
                  </div>
                </div>

                {/* Section 3: Remittance Bank Account */}
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-2 flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5" />
                    Remittance Bank Details (For Payments)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                      label="Bank Name"
                      value={form.bankDetails.bankName}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankDetails: { ...form.bankDetails, bankName: e.target.value },
                        })
                      }
                      placeholder="e.g. State Bank of India"
                    />
                    <FormField
                      label="Account Number"
                      value={form.bankDetails.accountNumber}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankDetails: { ...form.bankDetails, accountNumber: e.target.value },
                        })
                      }
                      placeholder="30129482910"
                      className="font-mono"
                    />
                    <FormField
                      label="IFSC Code"
                      value={form.bankDetails.ifscCode}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankDetails: {
                            ...form.bankDetails,
                            ifscCode: e.target.value.toUpperCase().slice(0, 11),
                          },
                        })
                      }
                      placeholder="SBIN0001234"
                      className="font-mono uppercase"
                    />
                    <FormField
                      label="UPI ID / VPA"
                      value={form.bankDetails.upiId}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bankDetails: { ...form.bankDetails, upiId: e.target.value },
                        })
                      }
                      placeholder="bharatyarn@sbi"
                      className="font-mono"
                    />
                  </div>
                </div>

                {/* Section 4: Terms & Opening Balance */}
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-2 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Payment Terms & Opening Balance
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Payment Terms
                      </label>
                      <select
                        value={form.paymentTerms}
                        onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      >
                        {PAYMENT_TERMS_OPTIONS.map((term) => (
                          <option key={term} value={term}>
                            {term}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <FormField
                        label="Opening Balance (₹)"
                        type="number"
                        min="0"
                        value={form.openingBalance}
                        onChange={(e) =>
                          setForm({ ...form, openingBalance: Number(e.target.value) || 0 })
                        }
                        placeholder="0"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Balance Type
                      </label>
                      <select
                        value={form.balanceType}
                        onChange={(e) => setForm({ ...form, balanceType: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      >
                        <option value="payable">Payable (Cr - We Owe Vendor)</option>
                        <option value="advance">Advance (Dr - Paid in Advance)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Section 5: Address */}
                <div className="pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700 mb-2 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    Vendor Address
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-3">
                      <FormField
                        label="Street / Industrial Area"
                        value={form.address.street}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            address: { ...form.address, street: e.target.value },
                          })
                        }
                        placeholder="88 Textile Park Road"
                      />
                    </div>
                    <FormField
                      label="City"
                      value={form.address.city}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          address: { ...form.address, city: e.target.value },
                        })
                      }
                      placeholder="Coimbatore"
                    />
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        State
                      </label>
                      <select
                        value={form.address.state}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            address: { ...form.address, state: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-800 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      >
                        {INDIAN_STATES.map((s) => (
                          <option key={s.code} value={s.name}>
                            {s.name} ({s.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <FormField
                      label="PIN Code"
                      value={form.address.pincode}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          address: { ...form.address, pincode: e.target.value },
                        })
                      }
                      placeholder="641018"
                    />
                  </div>
                </div>

                {/* Section 6: Notes & Active Toggle */}
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1">
                    <FormField
                      label="Vendor Notes & Remarks"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      placeholder="e.g. Lead time 3 days. Delivers via National Logistics."
                    />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer self-start sm:self-center mt-3 sm:mt-0">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 h-4 w-4"
                    />
                    <span className="text-xs font-medium text-slate-700">Active Vendor</span>
                  </label>
                </div>

                {/* Modal Actions */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>{editingId ? 'Update Supplier' : 'Save Supplier'}</span>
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

export default SuppliersPage
