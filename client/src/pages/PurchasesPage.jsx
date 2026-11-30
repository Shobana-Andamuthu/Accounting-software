import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ShoppingBag,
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
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Truck,
  Eye,
  X,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Shield,
  Check,
  Receipt,
  FileCheck,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import purchaseService from '../services/purchaseService'
import supplierService from '../services/supplierService'
import productService from '../services/productService'
import companyService from '../services/companyService'

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const GST_RATES = [0, 5, 12, 18, 28]

const RETURN_REASONS = [
  'Defective Material',
  'Damaged in Transit',
  'Rate Difference',
  'Quality Rejected',
  'Excess Quantity',
  'Other',
]

const emptyItem = {
  product: '',
  name: '',
  sku: '',
  hsnSac: '',
  quantity: 1,
  unit: 'pcs',
  rate: 0,
  discountPct: 0,
  gstRate: 18,
}

const emptyBillForm = {
  supplierId: '',
  vendorInvoiceNo: '',
  billNumber: '',
  billDate: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  paymentTerms: 'Net 30 Days',
  isInterstate: false,
  items: [{ ...emptyItem }],
  notes: '',
}

const emptyPaymentForm = {
  supplierId: '',
  amount: '',
  paymentDate: new Date().toISOString().split('T')[0],
  paymentMode: 'Bank Transfer (NEFT/RTGS)',
  reference: '',
  bankAccount: 'HDFC Corporate Bank',
  allocatedInvoices: [],
  notes: '',
}

const emptyDebitForm = {
  supplierId: '',
  originalPurchaseId: '',
  originalBillNumber: '',
  vendorInvoiceNo: '',
  billNumber: '',
  billDate: new Date().toISOString().split('T')[0],
  returnReason: 'Defective Material',
  isInterstate: false,
  items: [{ ...emptyItem }],
  notes: '',
}

const PurchasesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const validTabs = ['bills', 'payments', 'debit_notes']
  const initialTab = validTabs.includes(tabParam) ? tabParam : 'bills'

  // Active Tab: 'bills' | 'payments' | 'debit_notes'
  const [activeTab, setActiveTab] = useState(initialTab)

  // Sync tab with URL search parameter changes
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (newTab) => {
    setActiveTab(newTab)
    setSearchParams({ tab: newTab })
  }

  // Data states
  const [purchases, setPurchases] = useState([])
  const [payments, setPayments] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [products, setProducts] = useState([])
  const [company, setCompany] = useState(null)

  const [stats, setStats] = useState({
    totalPurchases: 0,
    totalPaid: 0,
    totalUnpaid: 0,
    unpaidBillsCount: 0,
    totalBillsCount: 0,
    totalDebitNotesAmount: 0,
    debitNotesCount: 0,
    totalPaymentsMade: 0,
    paymentsCount: 0,
  })

  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [supplierFilter, setSupplierFilter] = useState('all')

  // Modals
  const [billModalOpen, setBillModalOpen] = useState(false)
  const [paymentModalOpen, setPaymentModalOpen] = useState(false)
  const [debitModalOpen, setDebitModalOpen] = useState(false)
  const [viewDocModalOpen, setViewDocModalOpen] = useState(false)
  const [activeDoc, setActiveDoc] = useState(null)

  // Forms
  const [billForm, setBillForm] = useState(emptyBillForm)
  const [paymentForm, setPaymentForm] = useState(emptyPaymentForm)
  const [debitForm, setDebitForm] = useState(emptyDebitForm)

  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Fetch initial master data (suppliers, products, company)
  const loadMasterData = useCallback(async () => {
    try {
      const [supRes, prodRes, compRes] = await Promise.all([
        supplierService.getSuppliers({ limit: 100 }),
        productService.getProducts({ limit: 100 }),
        companyService.getCompany().catch(() => ({ data: { data: { company: null } } })),
      ])
      if (supRes.data?.success) {
        const sups = Array.isArray(supRes.data.data?.suppliers)
          ? supRes.data.data.suppliers
          : Array.isArray(supRes.data.data)
          ? supRes.data.data
          : []
        setSuppliers(sups)
      }
      if (prodRes.data?.success || prodRes.data?.data) {
        const prods = Array.isArray(prodRes.data?.data)
          ? prodRes.data.data
          : Array.isArray(prodRes.data?.data?.products)
          ? prodRes.data.data.products
          : Array.isArray(prodRes.data)
          ? prodRes.data
          : []
        setProducts(prods)
      }
      if (compRes.data?.success && compRes.data.data?.company) setCompany(compRes.data.data.company)
    } catch (err) {
      console.error('Error loading master data:', err)
    }
  }, [])

  // Fetch purchases list (bills or debit notes)
  const fetchPurchases = useCallback(async () => {
    try {
      setLoading(true)
      const type = activeTab === 'debit_notes' ? 'debit_note' : 'bill'
      const params = { type }
      if (search.trim()) params.search = search.trim()
      if (statusFilter !== 'all') params.status = statusFilter
      if (paymentFilter !== 'all') params.paymentStatus = paymentFilter
      if (supplierFilter !== 'all') params.supplier = supplierFilter

      const res = await purchaseService.getPurchases(params)
      if (res.data?.success) {
        setPurchases(res.data.data.purchases || [])
        if (res.data.data.stats) setStats(res.data.data.stats)
      }
    } catch (err) {
      console.error('Error loading purchases:', err)
      showToast('Failed to load purchases. Check backend server.', 'error')
    } finally {
      setLoading(false)
    }
  }, [activeTab, search, statusFilter, paymentFilter, supplierFilter])

  // Fetch payments list
  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true)
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (supplierFilter !== 'all') params.supplier = supplierFilter

      const res = await purchaseService.getSupplierPayments(params)
      if (res.data?.success) {
        setPayments(res.data.data.payments || [])
      }
    } catch (err) {
      console.error('Error loading supplier payments:', err)
    } finally {
      setLoading(false)
    }
  }, [search, supplierFilter])

  useEffect(() => {
    loadMasterData()
  }, [loadMasterData])

  useEffect(() => {
    if (activeTab === 'payments') {
      fetchPayments()
    } else {
      fetchPurchases()
    }
  }, [activeTab, fetchPurchases, fetchPayments])

  // Helper to calculate line items subtotal & taxes
  const calculateItemSummary = (items, isInterstate) => {
    let subtotal = 0
    let totalDiscount = 0
    let cgstTotal = 0
    let sgstTotal = 0
    let igstTotal = 0
    let totalTax = 0

    items.forEach((item) => {
      const qty = Number(item.quantity || 0)
      const rate = Number(item.rate || 0)
      const gross = qty * rate
      const discAmt = Number(item.discountAmount || (gross * (Number(item.discountPct || 0) / 100)))
      const taxable = Math.max(0, gross - discAmt)
      const gstRate = Number(item.gstRate || 0)

      let cgst = 0
      let sgst = 0
      let igst = 0

      if (isInterstate) {
        igst = (taxable * gstRate) / 100
      } else {
        cgst = (taxable * (gstRate / 2)) / 100
        sgst = (taxable * (gstRate / 2)) / 100
      }

      subtotal += gross
      totalDiscount += discAmt
      cgstTotal += cgst
      sgstTotal += sgst
      igstTotal += igst
      totalTax += cgst + sgst + igst
    })

    const rawTotal = subtotal - totalDiscount + totalTax
    const grandTotal = Math.round(rawTotal)
    const roundOff = Math.round((grandTotal - rawTotal) * 100) / 100

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      totalDiscount: Math.round(totalDiscount * 100) / 100,
      cgstTotal: Math.round(cgstTotal * 100) / 100,
      sgstTotal: Math.round(sgstTotal * 100) / 100,
      igstTotal: Math.round(igstTotal * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      roundOff,
      grandTotal,
    }
  }

  // --- Handlers for Purchase Bill Creation ---
  const handleOpenCreateBill = () => {
    setBillForm({
      ...emptyBillForm,
      items: [{ ...emptyItem }],
    })
    setBillModalOpen(true)
  }

  const handleBillSupplierChange = (supId) => {
    const sup = suppliers.find((s) => s._id === supId)
    const compState = company?.address?.state || 'Tamil Nadu'
    const isInter = sup ? sup.address?.state && sup.address.state.toLowerCase() !== compState.toLowerCase() : false

    setBillForm((prev) => ({
      ...prev,
      supplierId: supId,
      paymentTerms: sup?.paymentTerms || prev.paymentTerms,
      isInterstate: isInter,
    }))
  }

  const handleBillItemProductSelect = (index, prodId) => {
    const prod = products.find((p) => String(p._id) === String(prodId))
    setBillForm((prev) => {
      const newItems = [...prev.items]
      if (prod) {
        newItems[index] = {
          ...newItems[index],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.buyingPrice || prod.sellingPrice || 0,
          gstRate: prod.gstRate ?? 18,
          quantity: Number(newItems[index].quantity) > 0 ? newItems[index].quantity : 1,
        }
      } else {
        newItems[index] = {
          ...newItems[index],
          product: '',
        }
      }
      return { ...prev, items: newItems }
    })
  }

  const handleDebitItemProductSelect = (index, prodId) => {
    const prod = products.find((p) => String(p._id) === String(prodId))
    setDebitForm((prev) => {
      const newItems = [...prev.items]
      if (prod) {
        newItems[index] = {
          ...newItems[index],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.buyingPrice || prod.sellingPrice || 0,
          gstRate: prod.gstRate ?? 18,
          quantity: Number(newItems[index].quantity) > 0 ? newItems[index].quantity : 1,
        }
      } else {
        newItems[index] = {
          ...newItems[index],
          product: '',
        }
      }
      return { ...prev, items: newItems }
    })
  }

  const handleBillItemChange = (index, field, value) => {
    setBillForm((prev) => {
      const newItems = [...prev.items]
      newItems[index] = { ...newItems[index], [field]: value }
      return { ...prev, items: newItems }
    })
  }

  const handleAddBillItem = () => {
    setBillForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...emptyItem }],
    }))
  }

  const handleRemoveBillItem = (index) => {
    if (billForm.items.length <= 1) return
    setBillForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }))
  }

  const handleSubmitBill = async (e) => {
    e.preventDefault()
    if (!billForm.supplierId) {
      showToast('Please select a supplier', 'error')
      return
    }
    const invalidItems = billForm.items.some((it) => !it.name || Number(it.quantity) <= 0 || Number(it.rate) < 0)
    if (invalidItems) {
      showToast('All line items must have a valid name, quantity, and rate.', 'error')
      return
    }

    try {
      setSaving(true)
      await purchaseService.createPurchase(billForm)
      showToast('Purchase bill saved and inventory stock updated.')
      setBillModalOpen(false)
      fetchPurchases()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save purchase bill.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // --- Handlers for Supplier Payment ---
  const handleOpenPayment = (presetSupplierId = '', presetBill = null) => {
    let allocated = []
    let presetAmount = ''

    if (presetBill) {
      presetAmount = presetBill.balanceAmount || presetBill.grandTotal || ''
      allocated = [
        {
          purchase: presetBill._id,
          billNumber: presetBill.billNumber,
          amountAllocated: Number(presetAmount),
        },
      ]
    }

    setPaymentForm({
      ...emptyPaymentForm,
      supplierId: presetSupplierId || (presetBill?.supplier?._id || presetBill?.supplier) || '',
      amount: presetAmount,
      allocatedInvoices: allocated,
    })
    setPaymentModalOpen(true)
  }

  const handlePaymentSupplierChange = (supId) => {
    // Find unpaid bills for this supplier to facilitate one-click allocation
    const unpaidBills = purchases.filter(
      (p) =>
        p.purchaseType === 'bill' &&
        (p.supplier?._id === supId || p.supplier === supId) &&
        (p.paymentStatus === 'unpaid' || p.paymentStatus === 'partially_paid')
    )

    setPaymentForm((prev) => ({
      ...prev,
      supplierId: supId,
      amount: unpaidBills.length > 0 ? unpaidBills[0].balanceAmount : '',
      allocatedInvoices:
        unpaidBills.length > 0
          ? [
              {
                purchase: unpaidBills[0]._id,
                billNumber: unpaidBills[0].billNumber,
                amountAllocated: unpaidBills[0].balanceAmount,
              },
            ]
          : [],
    }))
  }

  const handleSubmitPayment = async (e) => {
    e.preventDefault()
    if (!paymentForm.supplierId) {
      showToast('Please select a supplier', 'error')
      return
    }
    if (!paymentForm.amount || Number(paymentForm.amount) <= 0) {
      showToast('Please enter a valid payment amount', 'error')
      return
    }

    try {
      setSaving(true)
      await purchaseService.recordSupplierPayment(paymentForm)
      showToast('Supplier payment recorded and ledger updated.')
      setPaymentModalOpen(false)
      if (activeTab === 'payments') fetchPayments()
      else fetchPurchases()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record payment.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // --- Handlers for Debit Note / Return ---
  const handleOpenDebitNote = (presetBill = null) => {
    if (presetBill) {
      const returnItems = (presetBill.items || []).map((it) => ({
        product: it.product?._id || it.product,
        name: `${it.name} (Return)`,
        sku: it.sku || '',
        hsnSac: it.hsnSac || '',
        quantity: 1,
        unit: it.unit || 'pcs',
        rate: it.rate || 0,
        discountPct: 0,
        gstRate: it.gstRate || 18,
      }))

      setDebitForm({
        ...emptyDebitForm,
        supplierId: presetBill.supplier?._id || presetBill.supplier,
        originalPurchaseId: presetBill._id,
        originalBillNumber: presetBill.billNumber,
        vendorInvoiceNo: presetBill.vendorInvoiceNo || '',
        isInterstate: presetBill.isInterstate || false,
        items: returnItems.length > 0 ? returnItems : [{ ...emptyItem }],
      })
    } else {
      setDebitForm({
        ...emptyDebitForm,
        items: [{ ...emptyItem }],
      })
    }
    setDebitModalOpen(true)
  }

  const handleSubmitDebitNote = async (e) => {
    e.preventDefault()
    if (!debitForm.supplierId) {
      showToast('Please select a supplier', 'error')
      return
    }

    try {
      setSaving(true)
      await purchaseService.createDebitNote(debitForm)
      showToast('Debit note generated and inventory stock deducted.')
      setDebitModalOpen(false)
      handleTabChange('debit_notes')
      fetchPurchases()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create debit note.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Delete Purchase Handler
  const handleDeletePurchase = async (purchase) => {
    const isDebit = purchase.purchaseType === 'debit_note'
    if (
      !window.confirm(
        `Are you sure you want to delete ${isDebit ? 'Debit Note' : 'Purchase Bill'} "${purchase.billNumber}"? Stock and ledger adjustments will be reverted.`
      )
    ) {
      return
    }

    try {
      await purchaseService.deletePurchase(purchase._id)
      showToast('Record deleted successfully.')
      fetchPurchases()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete record.', 'error')
    }
  }

  // Document Viewer Modal
  const handleViewDoc = (doc) => {
    setActiveDoc(doc)
    setViewDocModalOpen(true)
  }

  const billCalculations = useMemo(
    () => calculateItemSummary(billForm.items, billForm.isInterstate),
    [billForm.items, billForm.isInterstate]
  )

  const debitCalculations = useMemo(
    () => calculateItemSummary(debitForm.items, debitForm.isInterstate),
    [debitForm.items, debitForm.isInterstate]
  )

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
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 text-blue-700 rounded-lg flex-shrink-0">
                <ShoppingBag className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  Purchases & Procurement
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 truncate">
                  Manage purchase invoices, vendor payments, purchase returns, and debit notes
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-nowrap flex-shrink-0 overflow-x-auto pb-1 xl:pb-0">
            <button
              onClick={() => handleOpenPayment()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Record Payment</span>
            </button>

            <button
              onClick={() => handleOpenDebitNote()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Debit Note / Return</span>
            </button>

            <button
              onClick={handleOpenCreateBill}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Purchase Bill</span>
            </button>
          </div>
        </div>

        {/* ── KPI Stat Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* 1. Total Purchases */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <ShoppingBag className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Purchases</p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {formatINR(stats.totalPurchases)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">{stats.totalBillsCount} Inward Bills</p>
            </div>
          </div>

          {/* 2. Unpaid Bills (Payables) */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <ArrowDownLeft className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Pending Payables</p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {formatINR(stats.totalUnpaid)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-rose-600 font-medium truncate">
                {stats.unpaidBillsCount} unpaid bills
              </p>
            </div>
          </div>

          {/* 3. Payments Made */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <ArrowUpRight className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Paid Out</p>
              <h3 className="text-base sm:text-lg font-bold text-blue-700 truncate">
                {formatINR(stats.totalPaid)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">{stats.paymentsCount} payments settled</p>
            </div>
          </div>

          {/* 4. Debit Notes / Returns */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <RotateCcw className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Debit Notes (Returns)</p>
              <h3 className="text-base sm:text-lg font-bold text-blue-700 truncate">
                {formatINR(stats.totalDebitNotesAmount)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">{stats.debitNotesCount} debit notes issued</p>
            </div>
          </div>
        </div>

        {/* ── Sub-Navigation Tabs ── */}
        <div className="border-b border-slate-200 flex gap-2 sm:gap-6 overflow-x-auto text-xs sm:text-sm font-semibold">
          <button
            onClick={() => handleTabChange('bills')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'bills'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Receipt className="h-4 w-4" />
            <span>Purchase Invoices / Bills</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.totalBillsCount}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('payments')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'payments'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Supplier Payments Out</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.paymentsCount}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('debit_notes')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'debit_notes'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            <span>Purchase Returns & Debit Notes</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.debitNotesCount}
            </span>
          </button>
        </div>

        {/* ── Search & Filters Bar ── */}
        <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={
                  activeTab === 'payments'
                    ? 'Search payment #, vendor name, UTR / reference...'
                    : 'Search bill #, vendor invoice #, supplier name, item...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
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

            <div className="flex flex-wrap gap-2">
              {/* Supplier Filter */}
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>

              {/* Status Filters for Bills */}
              {activeTab === 'bills' && (
                <>
                  <select
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">Payment: All</option>
                    <option value="unpaid">Unpaid Only</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="paid">Fully Paid</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">Status: All</option>
                    <option value="received">Received</option>
                    <option value="returned">Returned</option>
                    <option value="draft">Draft</option>
                  </select>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Dynamic Content based on Active Tab ── */}
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading purchase records...</p>
          </div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════════
                TAB 1: PURCHASE INVOICES / BILLS
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'bills' && (
              <>
                {purchases.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <Receipt className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">
                      No purchase bills found
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Create your first inward purchase bill to track vendor liability and stock.
                    </p>
                    <button
                      onClick={handleOpenCreateBill}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Create Purchase Bill
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile View (< 768px: 360px - 440px) */}
                    <div className="block md:hidden space-y-3">
                      {purchases.map((bill) => (
                        <div
                          key={bill._id}
                          className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-sm space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-bold text-sm text-slate-900 block truncate">
                                {bill.billNumber}
                              </span>
                              <p className="text-xs font-semibold text-slate-700 truncate mt-0.5">
                                {bill.supplierName}
                              </p>
                              {bill.vendorInvoiceNo && (
                                <p className="text-[11px] text-slate-500 truncate">
                                  Vendor Inv: {bill.vendorInvoiceNo}
                                </p>
                              )}
                            </div>

                            <span
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${
                                bill.paymentStatus === 'paid'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : bill.paymentStatus === 'partially_paid'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {bill.paymentStatus === 'paid'
                                ? 'Fully Paid'
                                : bill.paymentStatus === 'partially_paid'
                                ? 'Partial Paid'
                                : 'Unpaid'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Bill Date
                              </span>
                              <span className="font-medium text-slate-700">
                                {new Date(bill.billDate).toLocaleDateString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Due Date
                              </span>
                              <span className="font-medium text-slate-700">
                                {new Date(bill.dueDate).toLocaleDateString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Grand Total
                              </span>
                              <span className="font-bold text-slate-900">
                                {formatINR(bill.grandTotal)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Balance Due
                              </span>
                              <span
                                className={`font-bold ${
                                  bill.balanceAmount > 0 ? 'text-rose-700' : 'text-blue-700'
                                }`}
                              >
                                {formatINR(bill.balanceAmount)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                            <button
                              onClick={() => handleViewDoc(bill)}
                              className="px-2.5 py-1 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg font-semibold flex items-center gap-1 transition shadow-2xs"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                              {bill.balanceAmount > 0 && (
                                <button
                                  onClick={() => handleOpenPayment(bill.supplier?._id, bill)}
                                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition shadow-2xs"
                                >
                                  Pay
                                </button>
                              )}
                              <button
                                onClick={() => handleDeletePurchase(bill)}
                                className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shadow-2xs"
                                title="Delete Bill"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleOpenDebitNote(bill)}
                                className="px-2.5 py-1 bg-amber-500 text-white rounded-lg text-xs font-semibold hover:bg-amber-600 transition shadow-2xs flex items-center gap-1"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Return</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop View (>= 768px: 768, 960, 1032, 1280px) */}
                    <div className="hidden md:block bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className="py-3 px-4 whitespace-nowrap">Bill # / Ref</th>
                              <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">Supplier</th>
                              <th className="py-3 px-4 whitespace-nowrap">Dates</th>
                              <th className="py-3 px-4 text-right whitespace-nowrap">Taxable</th>
                              <th className="py-3 px-4 text-right whitespace-nowrap">Total (₹)</th>
                              <th className="py-3 px-4 text-right whitespace-nowrap">Balance Due</th>
                              <th className="py-3 px-4 text-center whitespace-nowrap">Payment</th>
                              <th className="py-3 px-4 text-center min-w-[150px] whitespace-nowrap">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {purchases.map((bill) => (
                              <tr key={bill._id} className="hover:bg-slate-50/70 transition">
                                <td className="py-3 px-4 whitespace-nowrap align-middle">
                                  <div className="font-semibold text-slate-900 font-mono whitespace-nowrap">
                                    {bill.billNumber}
                                  </div>
                                  {bill.vendorInvoiceNo && (
                                    <span className="text-xs text-slate-500 block whitespace-nowrap">
                                      Ref: {bill.vendorInvoiceNo}
                                    </span>
                                  )}
                                </td>

                                <td className="py-3 px-4 align-middle">
                                  <div className="font-semibold text-slate-800 whitespace-nowrap">
                                    {bill.supplierName}
                                  </div>
                                  <div className="text-xs text-slate-400 flex items-center gap-1.5 whitespace-nowrap">
                                    {bill.supplierGstin && (
                                      <span className="font-mono text-[10px] text-blue-700 bg-blue-50 px-1 rounded">
                                        {bill.supplierGstin}
                                      </span>
                                    )}
                                    <span>{bill.supplierState}</span>
                                  </div>
                                </td>

                                <td className="py-3 px-4 text-xs text-slate-600 align-middle whitespace-nowrap">
                                  <div>
                                    Bill: {new Date(bill.billDate).toLocaleDateString('en-IN')}
                                  </div>
                                  <div className="text-slate-400 text-[11px]">
                                    Due: {new Date(bill.dueDate).toLocaleDateString('en-IN')}
                                  </div>
                                </td>

                                <td className="py-3 px-4 text-right font-medium text-slate-600 align-middle whitespace-nowrap">
                                  {formatINR(bill.subtotal - bill.totalDiscount)}
                                </td>

                                <td className="py-3 px-4 text-right font-bold text-slate-900 align-middle whitespace-nowrap">
                                  {formatINR(bill.grandTotal)}
                                </td>

                                <td className="py-3 px-4 text-right align-middle whitespace-nowrap">
                                  <span
                                    className={`font-bold ${
                                      bill.balanceAmount > 0 ? 'text-rose-700' : 'text-blue-700'
                                    }`}
                                  >
                                    {formatINR(bill.balanceAmount)}
                                  </span>
                                </td>

                                <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                                      bill.paymentStatus === 'paid'
                                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                        : bill.paymentStatus === 'partially_paid'
                                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    {bill.paymentStatus === 'paid'
                                      ? 'Paid'
                                      : bill.paymentStatus === 'partially_paid'
                                      ? 'Partial'
                                      : 'Unpaid'}
                                  </span>
                                </td>

                                <td className="py-3 px-4 text-center align-middle whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => handleViewDoc(bill)}
                                      className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                      title="View / Print Tax Invoice"
                                    >
                                      <Eye className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeletePurchase(bill)}
                                      className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                      title="Delete Bill"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                    {bill.balanceAmount > 0 && (
                                      <button
                                        onClick={() => handleOpenPayment(bill.supplier?._id, bill)}
                                        className="px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95"
                                        title="Record Payment"
                                      >
                                        Pay
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleOpenDebitNote(bill)}
                                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95 flex items-center gap-1"
                                      title="Create Debit Note / Return"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      <span>Return</span>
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
              </>
            )}

            {/* ══════════════════════════════════════════════════════════════
                TAB 2: SUPPLIER PAYMENTS OUT
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'payments' && (
              <>
                {payments.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <CreditCard className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No payment records</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Record payments made to vendors via NEFT, UPI, Cheque, or Cash.
                    </p>
                    <button
                      onClick={() => handleOpenPayment()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Record Supplier Payment
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4 whitespace-nowrap">Payment Voucher #</th>
                            <th className="py-3 px-4 whitespace-nowrap">Payment Date</th>
                            <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">Supplier</th>
                            <th className="py-3 px-4 min-w-[180px] whitespace-nowrap">Mode & Reference</th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">Amount Paid (₹)</th>
                            <th className="py-3 px-4 text-center min-w-[150px] whitespace-nowrap">Allocated Bills</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {payments.map((pmt) => (
                            <tr key={pmt._id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap align-middle">
                                {pmt.paymentNumber}
                              </td>
                              <td className="py-3 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(pmt.paymentDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap align-middle">
                                {pmt.supplierName}
                              </td>
                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 whitespace-nowrap">
                                  {pmt.paymentMode}
                                </span>
                                {pmt.reference && (
                                  <span className="text-xs text-slate-500 block font-mono mt-0.5 whitespace-nowrap">
                                    Ref: {pmt.reference}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-extrabold text-blue-700 text-sm whitespace-nowrap align-middle">
                                {formatINR(pmt.amount)}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap align-middle">
                                {pmt.allocatedInvoices && pmt.allocatedInvoices.length > 0 ? (
                                  <span className="text-xs text-slate-600 font-mono whitespace-nowrap">
                                    {pmt.allocatedInvoices.map((a) => a.billNumber).join(', ')}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400 italic whitespace-nowrap">On Account</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ══════════════════════════════════════════════════════════════
                TAB 3: PURCHASE RETURNS & DEBIT NOTES
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'debit_notes' && (
              <>
                {purchases.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <RotateCcw className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No debit notes found</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Create debit notes for purchase returns, defective items, or price adjustments.
                    </p>
                    <button
                      onClick={() => handleOpenDebitNote()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Issue Debit Note
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[850px] text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4 whitespace-nowrap">Debit Note #</th>
                            <th className="py-3 px-4 whitespace-nowrap">Date</th>
                            <th className="py-3 px-4 min-w-[190px] whitespace-nowrap">Supplier</th>
                            <th className="py-3 px-4 whitespace-nowrap">Return Reason</th>
                            <th className="py-3 px-4 whitespace-nowrap">Original Bill Ref</th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">Credit Amount (₹)</th>
                            <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {purchases.map((dn) => (
                            <tr key={dn._id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3 px-4 font-mono font-bold text-blue-800 whitespace-nowrap align-middle">
                                {dn.billNumber}
                              </td>
                              <td className="py-3 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(dn.billDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap align-middle">
                                {dn.supplierName}
                              </td>
                              <td className="py-3 px-4 align-middle whitespace-nowrap">
                                <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                                  {dn.returnReason || 'Purchase Return'}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-600 text-xs whitespace-nowrap align-middle">
                                {dn.originalBillNumber || dn.vendorInvoiceNo || 'Direct Return'}
                              </td>
                              <td className="py-3 px-4 text-right font-extrabold text-blue-800 text-sm whitespace-nowrap align-middle">
                                {formatINR(dn.grandTotal)}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap align-middle">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => handleViewDoc(dn)}
                                    className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                    title="View / Print Debit Note"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeletePurchase(dn)}
                                    className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                    title="Delete Debit Note"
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
                )}
              </>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 1: CREATE PURCHASE INVOICE / BILL
            ══════════════════════════════════════════════════════════════ */}
        {billModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold">New Purchase Bill / Invoice</h3>
                    <p className="text-xs text-slate-400">
                      Record vendor bill, calculate GST, and auto-update inventory stock
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setBillModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitBill} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-4 sm:space-y-5">
                {/* Supplier & Header Info - Even 4-Column Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Select Supplier <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={billForm.supplierId}
                      onChange={(e) => handleBillSupplierChange(e.target.value)}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      <option value="">-- Choose Supplier --</option>
                      {suppliers.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({s.address?.city || 'India'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Vendor Invoice Ref #
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. BYM/0842"
                      value={billForm.vendorInvoiceNo}
                      onChange={(e) => setBillForm({ ...billForm, vendorInvoiceNo: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Bill / Internal Voucher #
                    </label>
                    <input
                      type="text"
                      placeholder="Auto (BILL-2627-XXX)"
                      value={billForm.billNumber}
                      onChange={(e) => setBillForm({ ...billForm, billNumber: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Bill Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={billForm.billDate}
                      onChange={(e) => setBillForm({ ...billForm, billDate: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Due Date</label>
                    <input
                      type="date"
                      value={billForm.dueDate}
                      onChange={(e) => setBillForm({ ...billForm, dueDate: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Payment Terms
                    </label>
                    <input
                      type="text"
                      value={billForm.paymentTerms}
                      onChange={(e) => setBillForm({ ...billForm, paymentTerms: e.target.value })}
                      placeholder="Net 30 Days"
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      GST Supply Type
                    </label>
                    <select
                      value={billForm.isInterstate ? 'interstate' : 'intrastate'}
                      onChange={(e) => setBillForm({ ...billForm, isInterstate: e.target.value === 'interstate' })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    >
                      <option value="intrastate">Intrastate (CGST + SGST)</option>
                      <option value="interstate">Interstate (IGST Tax)</option>
                    </select>
                  </div>
                </div>

                {/* Line Items Table */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Purchased Items / Stock Inward
                    </h4>
                    <button
                      type="button"
                      onClick={handleAddBillItem}
                      className="text-xs text-white hover:bg-blue-700 font-semibold flex items-center gap-1 bg-blue-600 px-2.5 py-1 rounded-md shadow-xs transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                            <th className="py-2.5 px-3 min-w-[200px]">Item Description</th>
                            <th className="py-2.5 px-3 w-20">HSN/SAC</th>
                            <th className="py-2.5 px-3 w-20">Qty</th>
                            <th className="py-2.5 px-3 w-16">Unit</th>
                            <th className="py-2.5 px-3 w-24">Rate (₹)</th>
                            <th className="py-2.5 px-3 w-16">Disc %</th>
                            <th className="py-2.5 px-3 w-20">GST %</th>
                            <th className="py-2.5 px-3 w-24 text-right">Total (₹)</th>
                            <th className="py-2.5 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {billForm.items.map((item, idx) => {
                            const gross = Number(item.quantity || 0) * Number(item.rate || 0)
                            const disc = (gross * Number(item.discountPct || 0)) / 100
                            const taxable = gross - disc
                            const tax = (taxable * Number(item.gstRate || 0)) / 100
                            const total = taxable + tax

                            return (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="py-2 px-3">
                                  <select
                                    value={item.product || ''}
                                    onChange={(e) => handleBillItemProductSelect(idx, e.target.value)}
                                    className="w-full px-2 py-1 mb-1 border border-blue-200 rounded text-xs bg-blue-50/50 text-slate-800 font-medium focus:ring-1 focus:ring-blue-500"
                                  >
                                    <option value="">-- Choose from Catalog ({products.length} items) --</option>
                                    {products.map((p) => (
                                      <option key={p._id} value={p._id}>
                                        {p.name} {p.sku ? `(${p.sku})` : ''} - Buying: ₹{p.buyingPrice || p.sellingPrice || 0}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="Item name"
                                    value={item.name}
                                    onChange={(e) => handleBillItemChange(idx, 'name', e.target.value)}
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                                    required
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    placeholder="5205"
                                    value={item.hsnSac}
                                    onChange={(e) => handleBillItemChange(idx, 'hsnSac', e.target.value)}
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={item.quantity}
                                    onChange={(e) => handleBillItemChange(idx, 'quantity', e.target.value)}
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-medium"
                                    required
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    value={item.unit}
                                    onChange={(e) => handleBillItemChange(idx, 'unit', e.target.value)}
                                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs uppercase"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={item.rate}
                                    onChange={(e) => handleBillItemChange(idx, 'rate', e.target.value)}
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-medium"
                                    required
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={item.discountPct}
                                    onChange={(e) => handleBillItemChange(idx, 'discountPct', e.target.value)}
                                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs text-right"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <select
                                    value={item.gstRate}
                                    onChange={(e) => handleBillItemChange(idx, 'gstRate', Number(e.target.value))}
                                    className="w-full px-1 py-1 border border-slate-200 rounded text-xs bg-white text-slate-700"
                                  >
                                    {GST_RATES.map((r) => (
                                      <option key={r} value={r}>
                                        {r}%
                                      </option>
                                    ))}
                                  </select>
                                </td>

                                <td className="py-2 px-3 text-right font-bold text-slate-800">
                                  {formatINR(total)}
                                </td>

                                <td className="py-2 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveBillItem(idx)}
                                    disabled={billForm.items.length <= 1}
                                    className="text-slate-400 hover:text-rose-600 disabled:opacity-30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Summary & Calculations Section */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Purchase Notes & Gate Entry Details
                    </label>
                    <input
                      type="text"
                      value={billForm.notes}
                      onChange={(e) => setBillForm({ ...billForm, notes: e.target.value })}
                      placeholder="e.g. Inward Gate Entry #109, Goods verified against PO"
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition shadow-xs"
                    />
                  </div>

                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between text-slate-600">
                      <span>Gross Subtotal:</span>
                      <span className="font-medium">{formatINR(billCalculations.subtotal)}</span>
                    </div>

                    {billCalculations.totalDiscount > 0 && (
                      <div className="flex justify-between text-blue-600">
                        <span>Trade Discount:</span>
                        <span className="font-medium">- {formatINR(billCalculations.totalDiscount)}</span>
                      </div>
                    )}

                    {billForm.isInterstate ? (
                      <div className="flex justify-between text-slate-600">
                        <span>Integrated GST (IGST):</span>
                        <span className="font-medium">{formatINR(billCalculations.igstTotal)}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>Central GST (CGST):</span>
                          <span className="font-medium">{formatINR(billCalculations.cgstTotal)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>State GST (SGST):</span>
                          <span className="font-medium">{formatINR(billCalculations.sgstTotal)}</span>
                        </div>
                      </>
                    )}

                    <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-extrabold text-slate-900">
                      <span>Grand Total (Payable):</span>
                      <span className="text-blue-700">{formatINR(billCalculations.grandTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setBillModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Save & Update Stock</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 2: RECORD SUPPLIER PAYMENT
            ══════════════════════════════════════════════════════════════ */}
        {paymentModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Record Supplier Payment</h3>
                    <p className="text-xs text-slate-400">Payment Out Voucher & Ledger Settlement</p>
                  </div>
                </div>
                <button
                  onClick={() => setPaymentModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitPayment} className="overflow-y-auto flex-1 p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Supplier <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={paymentForm.supplierId}
                    onChange={(e) => handlePaymentSupplierChange(e.target.value)}
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    required
                  >
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Amount Paid (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="0.00"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-bold text-blue-700"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Payment Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={paymentForm.paymentDate}
                      onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Payment Mode
                    </label>
                    <select
                      value={paymentForm.paymentMode}
                      onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    >
                      <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                      <option value="UPI / QR">UPI / QR</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                      <option value="Credit / Debit Card">Credit / Debit Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      UTR / Cheque / Ref #
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UTR-SBIN202611094"
                      value={paymentForm.reference}
                      onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Paid From Bank Account
                  </label>
                  <input
                    type="text"
                    value={paymentForm.bankAccount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, bankAccount: e.target.value })}
                    placeholder="e.g. HDFC Bank - 50200012839401"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Notes & Remarks
                  </label>
                  <input
                    type="text"
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                    placeholder="e.g. Settled against October inward bills"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Record Payment</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 3: CREATE DEBIT NOTE / PURCHASE RETURN
            ══════════════════════════════════════════════════════════════ */}
        {debitModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <RotateCcw className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Issue Debit Note / Purchase Return</h3>
                    <p className="text-xs text-slate-400">
                      Returns defective goods and reduces amount payable in supplier ledger
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setDebitModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitDebitNote} className="overflow-y-auto flex-1 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Supplier <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={debitForm.supplierId}
                      onChange={(e) => setDebitForm({ ...debitForm, supplierId: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      <option value="">-- Choose Supplier --</option>
                      {suppliers.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Return Reason <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={debitForm.returnReason}
                      onChange={(e) => setDebitForm({ ...debitForm, returnReason: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    >
                      {RETURN_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Original Bill / Invoice Ref #
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. BILL-2627-001"
                      value={debitForm.originalBillNumber}
                      onChange={(e) =>
                        setDebitForm({ ...debitForm, originalBillNumber: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Debit Note Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={debitForm.billDate}
                      onChange={(e) => setDebitForm({ ...debitForm, billDate: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>
                </div>

                {/* Return Items */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Returned Material & Rate
                  </h4>
                  <div className="space-y-2">
                    {debitForm.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50/70 border border-slate-200 rounded-lg text-xs"
                      >
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-0.5">
                            Item Description
                          </label>
                          <select
                            value={item.product || ''}
                            onChange={(e) => handleDebitItemProductSelect(idx, e.target.value)}
                            className="w-full px-2 py-1 mb-1 border border-blue-200 rounded text-xs bg-blue-50/50 text-slate-800 font-medium"
                          >
                            <option value="">-- Choose from Catalog ({products.length} items) --</option>
                            {products.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.name} {p.sku ? `(${p.sku})` : ''} - ₹{p.buyingPrice || p.sellingPrice || 0}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Returned item description"
                            value={item.name}
                            onChange={(e) => {
                              const newItems = [...debitForm.items]
                              newItems[idx].name = e.target.value
                              setDebitForm({ ...debitForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-0.5">
                            Return Qty
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={item.quantity}
                            onChange={(e) => {
                              const newItems = [...debitForm.items]
                              newItems[idx].quantity = e.target.value
                              setDebitForm({ ...debitForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-0.5">
                            Rate (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.rate}
                            onChange={(e) => {
                              const newItems = [...debitForm.items]
                              newItems[idx].rate = e.target.value
                              setDebitForm({ ...debitForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 uppercase font-semibold mb-0.5">
                            GST %
                          </label>
                          <select
                            value={item.gstRate}
                            onChange={(e) => {
                              const newItems = [...debitForm.items]
                              newItems[idx].gstRate = Number(e.target.value)
                              setDebitForm({ ...debitForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs bg-white text-slate-700"
                          >
                            {GST_RATES.map((r) => (
                              <option key={r} value={r}>
                                {r}%
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Total Credit */}
                <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200 text-xs flex justify-between items-center">
                  <span className="font-semibold text-blue-900">
                    Total Debit Note Credit to Ledger:
                  </span>
                  <span className="text-base font-extrabold text-blue-900">
                    {formatINR(debitCalculations.grandTotal)}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDebitModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Issue Debit Note</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 4: A4 PRINTABLE TAX INVOICE / DEBIT NOTE DOCUMENT VIEWER
            ══════════════════════════════════════════════════════════════ */}
        {viewDocModalOpen && activeDoc && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Document Header Controls */}
              <div className="px-4 sm:px-6 py-3 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <span className="text-sm font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-400" />
                  {activeDoc.purchaseType === 'debit_note'
                    ? 'Debit Note Document'
                    : 'Purchase Tax Invoice'}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Print</span>
                  </button>
                  <button
                    onClick={() => setViewDocModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Document Paper Preview */}
              <div className="overflow-y-auto flex-1 p-4 sm:p-8 bg-slate-100 flex justify-center">
                <div className="bg-white w-full max-w-2xl p-6 sm:p-8 rounded-lg shadow-sm border border-slate-200 space-y-6 text-xs text-slate-800">
                  {/* Top Company & Doc Title */}
                  <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-slate-900">
                        {company?.businessName || 'AccuBooks Enterprises Pvt Ltd'}
                      </h2>
                      <p className="text-slate-500 text-[11px]">
                        {company?.address?.street || 'Textile Zone, Industrial Park'},{' '}
                        {company?.address?.city || 'Chennai'} -{' '}
                        {company?.address?.state || 'Tamil Nadu'}
                      </p>
                      <p className="text-slate-500 text-[11px]">
                        GSTIN: <span className="font-mono font-bold">{company?.gstin || '33AAAAA0000A1Z5'}</span>
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="inline-block px-3 py-1 rounded bg-slate-900 text-white font-bold uppercase tracking-wider text-[11px]">
                        {activeDoc.purchaseType === 'debit_note'
                          ? 'DEBIT NOTE'
                          : 'INWARD PURCHASE BILL'}
                      </span>
                      <p className="font-mono font-bold text-sm text-slate-900 mt-1">
                        {activeDoc.billNumber}
                      </p>
                      <p className="text-slate-500 text-[11px]">
                        Date: {new Date(activeDoc.billDate).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Supplier Info */}
                  <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        Supplier / Vendor:
                      </span>
                      <p className="font-bold text-slate-900">{activeDoc.supplierName}</p>
                      <p className="text-slate-600">GSTIN: {activeDoc.supplierGstin || 'Unregistered'}</p>
                      <p className="text-slate-600">State: {activeDoc.supplierState}</p>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        Voucher References:
                      </span>
                      <p className="text-slate-700">
                        Vendor Inv #: <strong>{activeDoc.vendorInvoiceNo || 'N/A'}</strong>
                      </p>
                      {activeDoc.purchaseType === 'debit_note' && (
                        <p className="text-blue-800 font-semibold">
                          Reason: {activeDoc.returnReason}
                        </p>
                      )}
                      <p className="text-slate-600">
                        Payment Status: <strong className="uppercase">{activeDoc.paymentStatus}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Item Description</th>
                          <th className="py-2 px-3">HSN</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Rate</th>
                          <th className="py-2 px-3 text-right">Taxable</th>
                          <th className="py-2 px-3 text-right">GST</th>
                          <th className="py-2 px-3 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeDoc.items?.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 text-slate-400">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-slate-800">{item.name}</td>
                            <td className="py-2 px-3 font-mono">{item.hsnSac || '-'}</td>
                            <td className="py-2 px-3 text-right">
                              {item.quantity} {item.unit}
                            </td>
                            <td className="py-2 px-3 text-right">{formatINR(item.rate)}</td>
                            <td className="py-2 px-3 text-right">{formatINR(item.taxableAmount)}</td>
                            <td className="py-2 px-3 text-right">{item.gstRate}%</td>
                            <td className="py-2 px-3 text-right font-bold text-slate-900">
                              {formatINR(item.total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Tax Totals */}
                  <div className="flex justify-end">
                    <div className="w-64 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal:</span>
                        <span>{formatINR(activeDoc.subtotal)}</span>
                      </div>
                      {activeDoc.isInterstate ? (
                        <div className="flex justify-between text-slate-600">
                          <span>IGST:</span>
                          <span>{formatINR(activeDoc.igstTotal)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>CGST:</span>
                            <span>{formatINR(activeDoc.cgstTotal)}</span>
                          </div>
                          <div className="flex justify-between text-slate-600">
                            <span>SGST:</span>
                            <span>{formatINR(activeDoc.sgstTotal)}</span>
                          </div>
                        </>
                      )}
                      <div className="border-t border-slate-300 pt-1.5 flex justify-between font-extrabold text-sm text-slate-900">
                        <span>Grand Total:</span>
                        <span>{formatINR(activeDoc.grandTotal)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Signatures */}
                  <div className="pt-8 flex justify-between items-end border-t border-slate-200 text-slate-500 text-[11px]">
                    <div>
                      <p>Inward Inspector / Storekeeper</p>
                    </div>
                    <div className="text-right">
                      <p>For {company?.businessName || 'AccuBooks Enterprises Pvt Ltd'}</p>
                      <p className="mt-8 font-semibold">Authorized Signatory</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

export default PurchasesPage
