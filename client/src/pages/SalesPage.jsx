import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Receipt,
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
  FileCheck,
  Send,
  Zap,
  Banknote,
  Percent,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import saleService from '../services/saleService'
import customerService from '../services/customerService'
import productService from '../services/productService'
import companyService from '../services/companyService'

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const GST_RATES = [0, 5, 12, 18, 28]

const RETURN_REASONS = [
  'Defective Item',
  'Wrong Product Shipped',
  'Order Cancelled',
  'Price Discount / Rebate',
  'Customer Dissatisfied',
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

const emptyInvoiceForm = {
  saleType: 'invoice',
  saleMode: 'credit', // 'credit' | 'cash'
  customerId: '',
  invoiceNumber: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  paymentTerms: 'Net 30 Days',
  isInterstate: false,
  items: [{ ...emptyItem }],
  notes: '',
  termsConditions: 'Goods once sold will only be accepted for return within 7 days with original invoice.',
}

const emptyQuotationForm = {
  saleType: 'quotation',
  customerId: '',
  invoiceNumber: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  paymentTerms: 'Net 15 Days',
  isInterstate: false,
  items: [{ ...emptyItem }],
  notes: 'Price estimate valid for 15 days. Delivery timeline 3-5 business days.',
}

const emptyReceiptForm = {
  customerId: '',
  amount: '',
  paymentDate: new Date().toISOString().split('T')[0],
  paymentMode: 'UPI / QR',
  reference: '',
  depositAccount: 'HDFC Current Account',
  allocatedInvoices: [],
  notes: '',
}

const emptyCreditNoteForm = {
  customerId: '',
  originalInvoiceId: '',
  originalInvoiceNumber: '',
  invoiceNumber: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  returnReason: 'Defective Item',
  isInterstate: false,
  items: [{ ...emptyItem }],
  notes: '',
}

const SalesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const validTabs = ['invoices', 'quotations', 'receipts', 'credit_notes']
  const initialTab = validTabs.includes(tabParam) ? tabParam : 'invoices'

  // Tabs: 'invoices' | 'quotations' | 'receipts' | 'credit_notes'
  const [activeTab, setActiveTab] = useState(initialTab)

  // Sync tab with URL parameter changes (e.g., clicking sidebar submenus or browser back/forward)
  useEffect(() => {
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam])

  const handleTabChange = (newTab) => {
    setActiveTab(newTab)
    setSearchParams({ tab: newTab })
  }

  // Master lists
  const [sales, setSales] = useState([])
  const [receipts, setReceipts] = useState([])
  const [customers, setCustomers] = useState([])
  const [products, setProducts] = useState([])
  const [company, setCompany] = useState(null)

  const [stats, setStats] = useState({
    totalSales: 0,
    totalReceived: 0,
    totalReceivables: 0,
    unpaidInvoicesCount: 0,
    totalInvoicesCount: 0,
    cashSalesCount: 0,
    creditSalesCount: 0,
    totalQuotationsAmount: 0,
    quotationsCount: 0,
    totalCreditNotesAmount: 0,
    creditNotesCount: 0,
    totalReceiptsCollected: 0,
    receiptsCount: 0,
  })

  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [saleModeFilter, setSaleModeFilter] = useState('all')
  const [customerFilter, setCustomerFilter] = useState('all')

  // Modals
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)
  const [quotationModalOpen, setQuotationModalOpen] = useState(false)
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [creditModalOpen, setCreditModalOpen] = useState(false)
  const [viewDocModalOpen, setViewDocModalOpen] = useState(false)
  const [activeDoc, setActiveDoc] = useState(null)

  // Form states
  const [invoiceForm, setInvoiceForm] = useState(emptyInvoiceForm)
  const [quotationForm, setQuotationForm] = useState(emptyQuotationForm)
  const [receiptForm, setReceiptForm] = useState(emptyReceiptForm)
  const [creditForm, setCreditForm] = useState(emptyCreditNoteForm)

  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Load master data (customers, products, company profile)
  const loadMasterData = useCallback(async () => {
    try {
      const [custRes, prodRes, compRes] = await Promise.all([
        customerService.getCustomers({ limit: 100 }),
        productService.getProducts({ limit: 100 }),
        companyService.getCompany().catch(() => ({ data: { data: { company: null } } })),
      ])
      if (custRes.data?.success) {
        const custs = Array.isArray(custRes.data.data?.customers)
          ? custRes.data.data.customers
          : Array.isArray(custRes.data.data)
          ? custRes.data.data
          : []
        setCustomers(custs)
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
      console.error('Error loading master data for sales:', err)
    }
  }, [])

  // Fetch sales records (invoices, quotations, or credit notes)
  const fetchSales = useCallback(async () => {
    try {
      setLoading(true)
      let type = 'invoice'
      if (activeTab === 'quotations') type = 'quotation'
      if (activeTab === 'credit_notes') type = 'credit_note'

      const params = { type }
      if (search.trim()) params.search = search.trim()
      if (statusFilter !== 'all') params.status = statusFilter
      if (paymentFilter !== 'all') params.paymentStatus = paymentFilter
      if (saleModeFilter !== 'all') params.saleMode = saleModeFilter
      if (customerFilter !== 'all') params.customer = customerFilter

      const res = await saleService.getSales(params)
      if (res.data?.success) {
        setSales(res.data.data.sales || [])
        if (res.data.data.stats) setStats(res.data.data.stats)
      }
    } catch (err) {
      console.error('Error fetching sales:', err)
      showToast('Failed to load sales data.', 'error')
    } finally {
      setLoading(false)
    }
  }, [activeTab, search, statusFilter, paymentFilter, saleModeFilter, customerFilter])

  // Fetch receipts list
  const fetchReceipts = useCallback(async () => {
    try {
      setLoading(true)
      const params = {}
      if (search.trim()) params.search = search.trim()
      if (customerFilter !== 'all') params.customer = customerFilter

      const res = await saleService.getCustomerPayments(params)
      if (res.data?.success) {
        setReceipts(res.data.data.payments || [])
      }
    } catch (err) {
      console.error('Error fetching customer receipts:', err)
    } finally {
      setLoading(false)
    }
  }, [search, customerFilter])

  useEffect(() => {
    loadMasterData()
  }, [loadMasterData])

  useEffect(() => {
    if (activeTab === 'receipts') {
      fetchReceipts()
    } else {
      fetchSales()
    }
  }, [activeTab, fetchSales, fetchReceipts])

  // Helper to compute subtotal, taxes, and grand totals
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

  // --- Handlers for Sales Invoice ---
  const handleOpenCreateInvoice = (presetMode = 'credit') => {
    setInvoiceForm({
      ...emptyInvoiceForm,
      saleMode: presetMode,
      items: [{ ...emptyItem }],
    })
    setInvoiceModalOpen(true)
  }

  const handleInvoiceCustomerChange = (custId) => {
    const cust = customers.find((c) => c._id === custId)
    const compState = company?.address?.state || 'Tamil Nadu'
    const isInter = cust
      ? cust.billingAddress?.state &&
      cust.billingAddress.state.toLowerCase() !== compState.toLowerCase()
      : false

    setInvoiceForm((prev) => ({
      ...prev,
      customerId: custId,
      isInterstate: isInter,
    }))
  }

  const handleInvoiceItemProductSelect = (index, prodId) => {
    const prod = products.find((p) => String(p._id) === String(prodId))
    setInvoiceForm((prev) => {
      const newItems = [...prev.items]
      if (prod) {
        newItems[index] = {
          ...newItems[index],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.sellingPrice || 0,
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

  const handleQuotationItemProductSelect = (index, prodId) => {
    const prod = products.find((p) => String(p._id) === String(prodId))
    setQuotationForm((prev) => {
      const newItems = [...prev.items]
      if (prod) {
        newItems[index] = {
          ...newItems[index],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.sellingPrice || 0,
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

  const handleCreditItemProductSelect = (index, prodId) => {
    const prod = products.find((p) => String(p._id) === String(prodId))
    setCreditForm((prev) => {
      const newItems = [...prev.items]
      if (prod) {
        newItems[index] = {
          ...newItems[index],
          product: prod._id,
          name: prod.name,
          sku: prod.sku || '',
          hsnSac: prod.hsnSac || '',
          unit: prod.unit || 'pcs',
          rate: prod.sellingPrice || 0,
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

  const handleInvoiceItemChange = (index, field, value) => {
    setInvoiceForm((prev) => {
      const newItems = [...prev.items]
      newItems[index] = { ...newItems[index], [field]: value }
      return { ...prev, items: newItems }
    })
  }

  const handleAddInvoiceItem = () => {
    setInvoiceForm((prev) => ({
      ...prev,
      items: [...prev.items, { ...emptyItem }],
    }))
  }

  const handleRemoveInvoiceItem = (index) => {
    if (invoiceForm.items.length <= 1) return
    setInvoiceForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }))
  }

  const handleSubmitInvoice = async (e) => {
    e.preventDefault()
    if (!invoiceForm.customerId) {
      showToast('Please select a customer', 'error')
      return
    }
    const invalidItems = invoiceForm.items.some(
      (it) => !it.name || Number(it.quantity) <= 0 || Number(it.rate) < 0
    )
    if (invalidItems) {
      showToast('Each line item must have a valid name, quantity, and rate.', 'error')
      return
    }

    try {
      setSaving(true)
      await saleService.createSale(invoiceForm)
      showToast(
        invoiceForm.saleMode === 'cash'
          ? 'Cash sales invoice created & payment receipt recorded.'
          : 'Credit sales invoice created and customer ledger updated.'
      )
      setInvoiceModalOpen(false)
      fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create sales invoice.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // --- Handlers for Quotation ---
  const handleOpenCreateQuotation = () => {
    setQuotationForm({
      ...emptyQuotationForm,
      items: [{ ...emptyItem }],
    })
    setQuotationModalOpen(true)
  }

  const handleSubmitQuotation = async (e) => {
    e.preventDefault()
    if (!quotationForm.customerId) {
      showToast('Please select a customer for the quotation', 'error')
      return
    }

    try {
      setSaving(true)
      await saleService.createSale({ ...quotationForm, saleType: 'quotation' })
      showToast('Quotation estimate saved successfully.')
      setQuotationModalOpen(false)
      handleTabChange('quotations')
      fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create quotation.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleConvertQuotation = async (quote) => {
    if (
      !window.confirm(
        `Convert Quotation "${quote.invoiceNumber}" to an active Sales Invoice? Stock will be deducted and customer ledger posted.`
      )
    ) {
      return
    }

    try {
      await saleService.convertQuotationToInvoice(quote._id)
      showToast(`Quotation ${quote.invoiceNumber} converted to Sales Invoice!`)
      handleTabChange('invoices')
      fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to convert quotation.', 'error')
    }
  }

  // --- Handlers for Customer Payment Receipt ---
  const handleOpenReceipt = (presetCustomerId = '', presetInvoice = null) => {
    let allocated = []
    let presetAmount = ''

    if (presetInvoice) {
      presetAmount = presetInvoice.balanceAmount || presetInvoice.grandTotal || ''
      allocated = [
        {
          invoice: presetInvoice._id,
          invoiceNumber: presetInvoice.invoiceNumber,
          amountAllocated: Number(presetAmount),
        },
      ]
    }

    setReceiptForm({
      ...emptyReceiptForm,
      customerId: presetCustomerId || (presetInvoice?.customer?._id || presetInvoice?.customer) || '',
      amount: presetAmount,
      allocatedInvoices: allocated,
    })
    setReceiptModalOpen(true)
  }

  const handleReceiptCustomerChange = (custId) => {
    const unpaidInvoices = sales.filter(
      (s) =>
        s.saleType === 'invoice' &&
        (s.customer?._id === custId || s.customer === custId) &&
        (s.paymentStatus === 'unpaid' || s.paymentStatus === 'partially_paid')
    )

    setReceiptForm((prev) => ({
      ...prev,
      customerId: custId,
      amount: unpaidInvoices.length > 0 ? unpaidInvoices[0].balanceAmount : '',
      allocatedInvoices:
        unpaidInvoices.length > 0
          ? [
            {
              invoice: unpaidInvoices[0]._id,
              invoiceNumber: unpaidInvoices[0].invoiceNumber,
              amountAllocated: unpaidInvoices[0].balanceAmount,
            },
          ]
          : [],
    }))
  }

  const handleSubmitReceipt = async (e) => {
    e.preventDefault()
    if (!receiptForm.customerId) {
      showToast('Please select a customer', 'error')
      return
    }
    if (!receiptForm.amount || Number(receiptForm.amount) <= 0) {
      showToast('Please enter a valid amount', 'error')
      return
    }

    try {
      setSaving(true)
      await saleService.recordCustomerPayment(receiptForm)
      showToast('Customer payment receipt recorded and ledger credited.')
      setReceiptModalOpen(false)
      if (activeTab === 'receipts') fetchReceipts()
      else fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to record receipt.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // --- Handlers for Credit Note / Sales Return ---
  const handleOpenCreditNote = (presetInvoice = null) => {
    if (presetInvoice) {
      const returnItems = (presetInvoice.items || []).map((it) => ({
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

      setCreditForm({
        ...emptyCreditNoteForm,
        customerId: presetInvoice.customer?._id || presetInvoice.customer,
        originalInvoiceId: presetInvoice._id,
        originalInvoiceNumber: presetInvoice.invoiceNumber,
        isInterstate: presetInvoice.isInterstate || false,
        items: returnItems.length > 0 ? returnItems : [{ ...emptyItem }],
      })
    } else {
      setCreditForm({
        ...emptyCreditNoteForm,
        items: [{ ...emptyItem }],
      })
    }
    setCreditModalOpen(true)
  }

  const handleSubmitCreditNote = async (e) => {
    e.preventDefault()
    if (!creditForm.customerId) {
      showToast('Please select a customer', 'error')
      return
    }

    try {
      setSaving(true)
      await saleService.createCreditNote(creditForm)
      showToast('Credit note issued, goods restored to inventory, and ledger adjusted.')
      setCreditModalOpen(false)
      handleTabChange('credit_notes')
      fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to create credit note.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Delete / Void handler
  const handleDeleteSale = async (sale) => {
    const isCredit = sale.saleType === 'credit_note'
    const isQuote = sale.saleType === 'quotation'
    const typeLabel = isCredit ? 'Credit Note' : isQuote ? 'Quotation' : 'Sales Invoice'

    if (
      !window.confirm(
        `Are you sure you want to void / delete ${typeLabel} "${sale.invoiceNumber}"? Stock adjustments and ledger entries will be reverted.`
      )
    ) {
      return
    }

    try {
      await saleService.deleteSale(sale._id)
      showToast(`${typeLabel} deleted successfully.`)
      fetchSales()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete record.', 'error')
    }
  }

  // Document Viewer
  const handleViewDoc = (doc) => {
    setActiveDoc(doc)
    setViewDocModalOpen(true)
  }

  const invoiceCalculations = useMemo(
    () => calculateItemSummary(invoiceForm.items, invoiceForm.isInterstate),
    [invoiceForm.items, invoiceForm.isInterstate]
  )

  const quotationCalculations = useMemo(
    () => calculateItemSummary(quotationForm.items, quotationForm.isInterstate),
    [quotationForm.items, quotationForm.isInterstate]
  )

  const creditCalculations = useMemo(
    () => calculateItemSummary(creditForm.items, creditForm.isInterstate),
    [creditForm.items, creditForm.isInterstate]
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
                <Receipt className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  Sales & Invoicing
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 truncate">
                  Manage tax invoices, quotations, cash/credit sales, payment receipts, and credit notes
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-nowrap flex-shrink-0 overflow-x-auto pb-1 xl:pb-0">
            <button
              onClick={() => handleOpenReceipt()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Record Receipt</span>
            </button>

            <button
              onClick={handleOpenCreateQuotation}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span>New Quotation</span>
            </button>

            <button
              onClick={() => handleOpenCreateInvoice('credit')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Sales Invoice</span>
            </button>
          </div>
        </div>

        {/* ── KPI Stat Cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Card 1: Total Sales */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Receipt className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Revenue</p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {formatINR(stats.totalSales)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                {stats.totalInvoicesCount} invoices ({stats.cashSalesCount} Cash, {stats.creditSalesCount} Credit)
              </p>
            </div>
          </div>

          {/* Card 2: Received Amount */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <ArrowDownLeft className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Total Received</p>
              <h3 className="text-base sm:text-lg font-bold text-blue-700 truncate">
                {formatINR(stats.totalReceived)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-blue-600 font-medium truncate">Inward settlements</p>
            </div>
          </div>

          {/* Card 3: Receivables (Overdue / Due) */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Clock className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Pending Receivables</p>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {formatINR(stats.totalReceivables)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium truncate">
                {stats.unpaidInvoicesCount} unpaid invoices
              </p>
            </div>
          </div>

          {/* Card 4: Quotations & Estimates */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-2.5">
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Send className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">Active Estimates</p>
              <h3 className="text-base sm:text-lg font-bold text-blue-700 truncate">
                {formatINR(stats.totalQuotationsAmount)}
              </h3>
              <p className="text-[10px] sm:text-[11px] text-slate-400 truncate">{stats.quotationsCount} quotes sent</p>
            </div>
          </div>
        </div>

        {/* ── Sub-Navigation Tabs ── */}
        <div className="border-b border-slate-200 flex gap-2 sm:gap-6 overflow-x-auto text-xs sm:text-sm font-semibold">
          <button
            onClick={() => handleTabChange('invoices')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${activeTab === 'invoices'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <Receipt className="h-4 w-4" />
            <span>Sales Invoices</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.totalInvoicesCount}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('quotations')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${activeTab === 'quotations'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <Send className="h-4 w-4" />
            <span>Quotations & Estimates</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.quotationsCount}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('receipts')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${activeTab === 'receipts'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Customer Receipts</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.receiptsCount}
            </span>
          </button>

          <button
            onClick={() => handleTabChange('credit_notes')}
            className={`pb-3 px-1 border-b-2 transition whitespace-nowrap flex items-center gap-2 ${activeTab === 'credit_notes'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <RotateCcw className="h-4 w-4" />
            <span>Sales Returns & Credit Notes</span>
            <span className="px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded-full text-[10px]">
              {stats.creditNotesCount}
            </span>
          </button>
        </div>

        {/* ── Search & Filter Controls ── */}
        <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={
                  activeTab === 'receipts'
                    ? 'Search receipt #, customer name, UTR / reference...'
                    : activeTab === 'quotations'
                      ? 'Search quote #, customer name, items...'
                      : 'Search invoice #, customer name, phone, item name...'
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
              {/* Customer Filter */}
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Customers</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {/* Invoices Specific Filters */}
              {activeTab === 'invoices' && (
                <>
                  <select
                    value={saleModeFilter}
                    onChange={(e) => setSaleModeFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">Sale Mode: All</option>
                    <option value="credit">Credit Sale Only</option>
                    <option value="cash">Cash Sale Only</option>
                  </select>

                  <select
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">Payment: All</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="paid">Fully Paid</option>
                  </select>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Content View ── */}
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-blue-700 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading sales records...</p>
          </div>
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════════
                TAB 1: SALES INVOICES (CASH & CREDIT)
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'invoices' && (
              <>
                {sales.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <Receipt className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No sales invoices found</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Create cash or credit sales invoices to bill clients and automatically update inventory and receivables.
                    </p>
                    <button
                      onClick={() => handleOpenCreateInvoice('credit')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Create First Invoice
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Mobile View (< 768px: 360px - 440px) */}
                    <div className="block md:hidden space-y-3">
                      {sales.map((inv) => (
                        <div
                          key={inv._id}
                          className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-sm space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-bold text-sm text-slate-900 font-mono truncate block">
                                {inv.invoiceNumber}
                              </span>
                              <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                                {inv.customerName}
                              </p>
                              {inv.customerGstin && (
                                <p className="text-[10px] text-slate-400 font-mono">
                                  GST: {inv.customerGstin}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1 flex-shrink-0">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${inv.saleMode === 'cash'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-blue-100 text-blue-800'
                                  }`}
                              >
                                {inv.saleMode === 'cash' ? 'Cash Sale' : 'Credit Sale'}
                              </span>

                              <span
                                className={`px-2 py-0.5 text-[11px] font-semibold rounded-md ${inv.paymentStatus === 'paid'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : inv.paymentStatus === 'partially_paid'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                              >
                                {inv.paymentStatus === 'paid'
                                  ? 'Paid'
                                  : inv.paymentStatus === 'partially_paid'
                                    ? 'Partial'
                                    : 'Unpaid'}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Invoice Date
                              </span>
                              <span className="font-medium text-slate-700">
                                {new Date(inv.invoiceDate).toLocaleDateString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Due Date
                              </span>
                              <span className="font-medium text-slate-700">
                                {new Date(inv.dueDate).toLocaleDateString('en-IN')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Total Amount
                              </span>
                              <span className="font-bold text-slate-900">
                                {formatINR(inv.grandTotal)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                                Balance Due
                              </span>
                              <span
                                className={`font-bold ${inv.balanceAmount > 0 ? 'text-rose-700' : 'text-blue-700'
                                  }`}
                              >
                                {formatINR(inv.balanceAmount)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                            <button
                              onClick={() => handleViewDoc(inv)}
                              className="px-2.5 py-1 text-xs text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg font-semibold flex items-center gap-1 transition shadow-2xs"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleDeleteSale(inv)}
                                className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition shadow-2xs"
                                title="Delete Invoice"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                              {inv.balanceAmount > 0 && (
                                <button
                                  onClick={() => handleOpenReceipt(inv.customer?._id, inv)}
                                  className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition shadow-2xs"
                                >
                                  Collect
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenCreditNote(inv)}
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
                              <th className="py-3.5 px-4 whitespace-nowrap">Invoice #</th>
                              <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Customer</th>
                              <th className="py-3.5 px-4 text-center whitespace-nowrap">Mode</th>
                              <th className="py-3.5 px-4 whitespace-nowrap">Dates</th>
                              <th className="py-3.5 px-4 text-right whitespace-nowrap">Taxable</th>
                              <th className="py-3.5 px-4 text-right whitespace-nowrap">Total (₹)</th>
                              <th className="py-3.5 px-4 text-right whitespace-nowrap">Balance Due</th>
                              <th className="py-3.5 px-4 text-center whitespace-nowrap">Status</th>
                              <th className="py-3.5 px-4 text-center min-w-[150px] whitespace-nowrap">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sales.map((inv) => (
                              <tr key={inv._id} className="hover:bg-slate-50/70 transition">
                                <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap align-middle">
                                  {inv.invoiceNumber}
                                </td>

                                <td className="py-3.5 px-4 align-middle">
                                  <div className="font-semibold text-slate-800 whitespace-nowrap">
                                    {inv.customerName}
                                  </div>
                                  <div className="text-xs text-slate-400 flex items-center gap-1.5 whitespace-nowrap">
                                    {inv.customerGstin && (
                                      <span className="font-mono text-[10px] text-blue-700 bg-blue-50 px-1 rounded">
                                        {inv.customerGstin}
                                      </span>
                                    )}
                                    <span>{inv.billingAddress?.city || 'City N/A'}</span>
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${inv.saleMode === 'cash'
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                                      }`}
                                  >
                                    {inv.saleMode === 'cash' ? 'Cash' : 'Credit'}
                                  </span>
                                </td>

                                <td className="py-3.5 px-4 text-xs text-slate-600 align-middle whitespace-nowrap">
                                  <div>{new Date(inv.invoiceDate).toLocaleDateString('en-IN')}</div>
                                  <div className="text-slate-400 text-[11px]">
                                    Due: {new Date(inv.dueDate).toLocaleDateString('en-IN')}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 text-right font-medium text-slate-600 align-middle whitespace-nowrap">
                                  {formatINR(inv.subtotal - inv.totalDiscount)}
                                </td>

                                <td className="py-3.5 px-4 text-right font-bold text-slate-900 align-middle whitespace-nowrap">
                                  {formatINR(inv.grandTotal)}
                                </td>

                                <td className="py-3.5 px-4 text-right align-middle whitespace-nowrap">
                                  <span
                                    className={`font-bold ${inv.balanceAmount > 0 ? 'text-rose-700' : 'text-blue-700'
                                      }`}
                                  >
                                    {formatINR(inv.balanceAmount)}
                                  </span>
                                </td>

                                <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-full whitespace-nowrap ${inv.paymentStatus === 'paid'
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : inv.paymentStatus === 'partially_paid'
                                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                      }`}
                                  >
                                    {inv.paymentStatus === 'paid'
                                      ? 'Paid'
                                      : inv.paymentStatus === 'partially_paid'
                                        ? 'Partial'
                                        : 'Unpaid'}
                                  </span>
                                </td>

                                <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      onClick={() => handleViewDoc(inv)}
                                      className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                      title="View / Print Tax Invoice"
                                    >
                                      <Eye className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteSale(inv)}
                                      className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                      title="Delete Invoice"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                    {inv.balanceAmount > 0 && (
                                      <button
                                        onClick={() => handleOpenReceipt(inv.customer?._id, inv)}
                                        className="px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95"
                                        title="Record Payment Receipt"
                                      >
                                        Collect
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleOpenCreditNote(inv)}
                                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold shadow-2xs transition active:scale-95 flex items-center gap-1"
                                      title="Issue Credit Note / Sales Return"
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
                TAB 2: QUOTATIONS & ESTIMATES
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'quotations' && (
              <>
                {sales.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <Send className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No quotations found</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Create quotation estimates for prospective clients and convert them to sales invoices with one click.
                    </p>
                    <button
                      onClick={handleOpenCreateQuotation}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Create Quotation
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[850px] text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3.5 px-4 whitespace-nowrap">Quote #</th>
                            <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Customer</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Quote Date</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Valid Until</th>
                            <th className="py-3.5 px-4 text-right whitespace-nowrap">Estimate Value (₹)</th>
                            <th className="py-3.5 px-4 text-center whitespace-nowrap">Status</th>
                            <th className="py-3.5 px-4 text-center w-40 whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sales.map((quote) => (
                            <tr key={quote._id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3.5 px-4 font-mono font-bold text-blue-900 whitespace-nowrap align-middle">
                                {quote.invoiceNumber}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-800 align-middle whitespace-nowrap">
                                {quote.customerName}
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(quote.invoiceDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(quote.validUntil).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3.5 px-4 text-right font-bold text-slate-900 whitespace-nowrap align-middle">
                                {formatINR(quote.grandTotal)}
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${quote.quotationStatus === 'converted'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : quote.quotationStatus === 'accepted'
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : 'bg-slate-100 text-slate-700'
                                    }`}
                                >
                                  {quote.quotationStatus === 'converted'
                                    ? 'Converted to Invoice'
                                    : quote.quotationStatus}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => handleViewDoc(quote)}
                                    className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                    title="View / Print Quotation"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSale(quote)}
                                    className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                    title="Delete Quote"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                  {quote.quotationStatus !== 'converted' && (
                                    <button
                                      onClick={() => handleConvertQuotation(quote)}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 transition shadow-2xs active:scale-95"
                                      title="Convert this quote to a real Sales Invoice"
                                    >
                                      <Zap className="h-3 w-3" />
                                      <span>Convert</span>
                                    </button>
                                  )}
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

            {/* ══════════════════════════════════════════════════════════════
                TAB 3: CUSTOMER PAYMENT RECEIPTS
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'receipts' && (
              <>
                {receipts.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <CreditCard className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No payment receipts</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Record payment receipts from customers to clear sales invoices and credit customer accounts.
                    </p>
                    <button
                      onClick={() => handleOpenReceipt()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Record Receipt
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3.5 px-4 whitespace-nowrap">Receipt #</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Payment Date</th>
                            <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Customer</th>
                            <th className="py-3.5 px-4 min-w-[180px] whitespace-nowrap">Mode & Reference</th>
                            <th className="py-3.5 px-4 min-w-[160px] whitespace-nowrap">Deposit Account</th>
                            <th className="py-3.5 px-4 text-right whitespace-nowrap">Amount Received (₹)</th>
                            <th className="py-3.5 px-4 min-w-[150px] whitespace-nowrap">Allocated Invoices</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {receipts.map((rcpt) => (
                            <tr key={rcpt._id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap align-middle">
                                {rcpt.receiptNumber}
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(rcpt.paymentDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-800 align-middle">
                                <span className="whitespace-nowrap">{rcpt.customerName}</span>
                              </td>
                              <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 whitespace-nowrap">
                                  {rcpt.paymentMode}
                                </span>
                                {rcpt.reference && (
                                  <span className="text-xs text-slate-500 block font-mono mt-0.5 whitespace-nowrap">
                                    Ref: {rcpt.reference}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap align-middle">
                                {rcpt.depositAccount}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold text-blue-700 text-sm whitespace-nowrap align-middle">
                                {formatINR(rcpt.amount)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                                {rcpt.allocatedInvoices && rcpt.allocatedInvoices.length > 0 ? (
                                  <span className="text-xs text-slate-600 font-mono whitespace-nowrap">
                                    {rcpt.allocatedInvoices.map((a) => a.invoiceNumber).join(', ')}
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
                TAB 4: SALES RETURNS & CREDIT NOTES
                ══════════════════════════════════════════════════════════════ */}
            {activeTab === 'credit_notes' && (
              <>
                {sales.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-12 text-center">
                    <RotateCcw className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-slate-800">No credit notes found</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                      Issue credit notes for returned products, defective items, or price discounts.
                    </p>
                    <button
                      onClick={() => handleOpenCreditNote()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-blue-700 transition"
                    >
                      <Plus className="h-4 w-4" />
                      Issue Credit Note
                    </button>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[850px] text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3.5 px-4 whitespace-nowrap">Credit Note #</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                            <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Customer</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Return Reason</th>
                            <th className="py-3.5 px-4 whitespace-nowrap">Original Invoice Ref</th>
                            <th className="py-3.5 px-4 text-right whitespace-nowrap">Credit Amount (₹)</th>
                            <th className="py-3.5 px-4 text-center whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sales.map((cn) => (
                            <tr key={cn._id} className="hover:bg-slate-50/70 transition">
                              <td className="py-3.5 px-4 font-mono font-bold text-blue-800 whitespace-nowrap align-middle">
                                {cn.invoiceNumber}
                              </td>
                              <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                                {new Date(cn.invoiceDate).toLocaleDateString('en-IN')}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-800 align-middle whitespace-nowrap">
                                {cn.customerName}
                              </td>
                              <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 whitespace-nowrap">
                                  {cn.returnReason || 'Sales Return'}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-slate-600 text-xs whitespace-nowrap align-middle">
                                {cn.originalInvoiceNumber || 'Direct Return'}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold text-blue-800 text-sm whitespace-nowrap align-middle">
                                {formatINR(cn.grandTotal)}
                              </td>
                              <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => handleViewDoc(cn)}
                                    className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-800 border border-blue-200 rounded-lg transition shadow-2xs"
                                    title="View / Print Credit Note"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteSale(cn)}
                                    className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                                    title="Delete Credit Note"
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
            MODAL 1: CREATE SALES INVOICE (CASH / CREDIT)
            ══════════════════════════════════════════════════════════════ */}
        {invoiceModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold">New Tax Sales Invoice</h3>
                    <p className="text-xs text-slate-400">
                      Generate cash or credit GST invoice with automated inventory and ledger posting
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setInvoiceModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitInvoice} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-4 sm:space-y-5">
                {/* Sale Mode Selector Pill */}
                <div className="flex items-center justify-between bg-slate-100 p-1.5 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-700 px-3">Sale Payment Type:</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInvoiceForm({ ...invoiceForm, saleMode: 'credit' })}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${invoiceForm.saleMode === 'credit'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      Credit Sale (Accounts Receivable)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceForm({ ...invoiceForm, saleMode: 'cash' })}
                      className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${invoiceForm.saleMode === 'cash'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      Cash Sale (Immediate Inward Settlement)
                    </button>
                  </div>
                </div>

                {/* Customer & Date Info - Even 3-Column Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                  {/* Field 1: Customer */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Customer <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={invoiceForm.customerId}
                      onChange={(e) => handleInvoiceCustomerChange(e.target.value)}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      <option value="">-- Choose Customer --</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({c.billingAddress?.city || 'India'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Field 2: Invoice Number */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Invoice Number
                    </label>
                    <input
                      type="text"
                      placeholder="Auto (INV-2627-XXX)"
                      value={invoiceForm.invoiceNumber}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, invoiceNumber: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>

                  {/* Field 3: Invoice Date */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Invoice Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={invoiceForm.invoiceDate}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, invoiceDate: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>

                  {/* Field 4: Tax Type / Place of Supply */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      GST Supply Type
                    </label>
                    <select
                      value={invoiceForm.isInterstate ? 'interstate' : 'intrastate'}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, isInterstate: e.target.value === 'interstate' })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    >
                      <option value="intrastate">Intrastate (CGST + SGST)</option>
                      <option value="interstate">Interstate (IGST Tax)</option>
                    </select>
                  </div>

                  {/* Field 5: Payment Terms */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Payment Terms
                    </label>
                    <input
                      type="text"
                      value={invoiceForm.paymentTerms}
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, paymentTerms: e.target.value })
                      }
                      placeholder={invoiceForm.saleMode === 'cash' ? 'Immediate / Cash' : 'Net 30 Days'}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                    />
                  </div>

                  {/* Field 6: Due Date / Settlement Mode */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {invoiceForm.saleMode === 'credit' ? 'Due Date' : 'Settlement Mode'}
                    </label>
                    {invoiceForm.saleMode === 'credit' ? (
                      <input
                        type="date"
                        value={invoiceForm.dueDate}
                        onChange={(e) =>
                          setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })
                        }
                        className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      />
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value="Immediate Cash / Bank Inward"
                        className="w-full h-10 px-3.5 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-slate-100 text-slate-600 cursor-not-allowed font-medium shadow-xs"
                      />
                    )}
                  </div>
                </div>

                {/* Line Items */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Billable Items / Services
                    </h4>
                    <button
                      type="button"
                      onClick={handleAddInvoiceItem}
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
                            <th className="py-2.5 px-3 min-w-[200px]">Product / Service</th>
                            <th className="py-2.5 px-3 w-20">HSN/SAC</th>
                            <th className="py-2.5 px-3 w-20">Qty</th>
                            <th className="py-2.5 px-3 w-16">Unit</th>
                            <th className="py-2.5 px-3 w-24">Price (₹)</th>
                            <th className="py-2.5 px-3 w-16">Disc %</th>
                            <th className="py-2.5 px-3 w-20">GST %</th>
                            <th className="py-2.5 px-3 w-24 text-right">Total (₹)</th>
                            <th className="py-2.5 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {invoiceForm.items.map((item, idx) => {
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
                                    onChange={(e) =>
                                      handleInvoiceItemProductSelect(idx, e.target.value)
                                    }
                                    className="w-full px-2 py-1 mb-1 border border-blue-200 rounded text-xs bg-blue-50/50 text-slate-800 font-medium focus:ring-1 focus:ring-blue-500"
                                  >
                                    <option value="">-- Choose from Catalog ({products.length} items) --</option>
                                    {products.map((p) => (
                                      <option key={p._id} value={p._id}>
                                        {p.name} {p.sku ? `(${p.sku})` : ''} - ₹{p.sellingPrice} (Stock: {p.currentStock ?? 0})
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="Item description"
                                    value={item.name}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'name', e.target.value)
                                    }
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                                    required
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    placeholder="5208"
                                    value={item.hsnSac}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'hsnSac', e.target.value)
                                    }
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-mono"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={item.quantity}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'quantity', e.target.value)
                                    }
                                    className="w-full px-2 py-1 border border-slate-200 rounded text-xs text-right font-medium"
                                    required
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="text"
                                    value={item.unit}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'unit', e.target.value)
                                    }
                                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs uppercase"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={item.rate}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'rate', e.target.value)
                                    }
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
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'discountPct', e.target.value)
                                    }
                                    className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs text-right"
                                  />
                                </td>

                                <td className="py-2 px-3">
                                  <select
                                    value={item.gstRate}
                                    onChange={(e) =>
                                      handleInvoiceItemChange(idx, 'gstRate', Number(e.target.value))
                                    }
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
                                    onClick={() => handleRemoveInvoiceItem(idx)}
                                    disabled={invoiceForm.items.length <= 1}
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

                {/* Calculations Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Invoice Notes
                      </label>
                      <input
                        type="text"
                        value={invoiceForm.notes}
                        onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                        placeholder="e.g. Thanks for your business. Dispatched via Express Cargo."
                        className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition shadow-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Terms & Conditions
                      </label>
                      <input
                        type="text"
                        value={invoiceForm.termsConditions}
                        onChange={(e) =>
                          setInvoiceForm({ ...invoiceForm, termsConditions: e.target.value })
                        }
                        placeholder="Goods once sold will only be accepted for return within 7 days."
                        className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition shadow-xs"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-1.5">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal:</span>
                      <span className="font-medium">{formatINR(invoiceCalculations.subtotal)}</span>
                    </div>

                    {invoiceCalculations.totalDiscount > 0 && (
                      <div className="flex justify-between text-blue-700">
                        <span>Trade Discount:</span>
                        <span className="font-medium">
                          - {formatINR(invoiceCalculations.totalDiscount)}
                        </span>
                      </div>
                    )}

                    {invoiceForm.isInterstate ? (
                      <div className="flex justify-between text-slate-600">
                        <span>Integrated GST (IGST):</span>
                        <span className="font-medium">{formatINR(invoiceCalculations.igstTotal)}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>Central GST (CGST):</span>
                          <span className="font-medium">{formatINR(invoiceCalculations.cgstTotal)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>State GST (SGST):</span>
                          <span className="font-medium">{formatINR(invoiceCalculations.sgstTotal)}</span>
                        </div>
                      </>
                    )}

                    <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-extrabold text-slate-900">
                      <span>Total Invoice Amount:</span>
                      <span className="text-blue-700">{formatINR(invoiceCalculations.grandTotal)}</span>
                    </div>

                    {invoiceForm.saleMode === 'cash' && (
                      <p className="text-[11px] text-blue-700 font-semibold pt-1">
                        * Cash Sale: Full payment will be automatically marked as received into cash/bank.
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setInvoiceModalOpen(false)}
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
                    <span>Issue Invoice & Update Stock</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 2: CREATE QUOTATION / ESTIMATE
            ══════════════════════════════════════════════════════════════ */}
        {quotationModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <Send className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">New Quotation / Estimate</h3>
                    <p className="text-xs text-slate-400">
                      Send price estimates to prospective customers with optional 1-click invoice conversion
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setQuotationModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitQuotation} className="overflow-y-auto flex-1 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Customer <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={quotationForm.customerId}
                      onChange={(e) => {
                        const cust = customers.find((c) => c._id === e.target.value)
                        const compState = company?.address?.state || 'Tamil Nadu'
                        const isInter = cust
                          ? cust.billingAddress?.state &&
                          cust.billingAddress.state.toLowerCase() !== compState.toLowerCase()
                          : false
                        setQuotationForm({
                          ...quotationForm,
                          customerId: e.target.value,
                          isInterstate: isInter,
                        })
                      }}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      <option value="">-- Choose Customer --</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Valid Until Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={quotationForm.validUntil}
                      onChange={(e) =>
                        setQuotationForm({ ...quotationForm, validUntil: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>
                </div>

                {/* Items */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Estimated Line Items
                  </h4>
                  <div className="space-y-2">
                    {quotationForm.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      >
                        <div className="sm:col-span-2">
                          <select
                            value={item.product || ''}
                            onChange={(e) =>
                              handleQuotationItemProductSelect(idx, e.target.value)
                            }
                            className="w-full px-2 py-1 mb-1 border border-blue-200 rounded text-xs bg-blue-50/50 text-slate-800 font-medium"
                          >
                            <option value="">-- Choose from Catalog ({products.length} items) --</option>
                            {products.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.name} {p.sku ? `(${p.sku})` : ''} - ₹{p.sellingPrice}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Item description"
                            value={item.name}
                            onChange={(e) => {
                              const newItems = [...quotationForm.items]
                              newItems[idx].name = e.target.value
                              setQuotationForm({ ...quotationForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs"
                            required
                          />
                        </div>

                        <div>
                          <input
                            type="number"
                            min="0.01"
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(e) => {
                              const newItems = [...quotationForm.items]
                              newItems[idx].quantity = e.target.value
                              setQuotationForm({ ...quotationForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <input
                            type="number"
                            min="0"
                            placeholder="Price"
                            value={item.rate}
                            onChange={(e) => {
                              const newItems = [...quotationForm.items]
                              newItems[idx].rate = e.target.value
                              setQuotationForm({ ...quotationForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <select
                            value={item.gstRate}
                            onChange={(e) => {
                              const newItems = [...quotationForm.items]
                              newItems[idx].gstRate = Number(e.target.value)
                              setQuotationForm({ ...quotationForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs bg-white"
                          >
                            {GST_RATES.map((r) => (
                              <option key={r} value={r}>
                                {r}% GST
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200 text-xs flex justify-between items-center">
                  <span className="font-semibold text-blue-900">Total Estimate Value:</span>
                  <span className="text-base font-extrabold text-blue-900">
                    {formatINR(quotationCalculations.grandTotal)}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuotationModalOpen(false)}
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
                    <span>Save Quotation</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 3: RECORD PAYMENT RECEIPT
            ══════════════════════════════════════════════════════════════ */}
        {receiptModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Record Customer Receipt</h3>
                    <p className="text-xs text-slate-400">Payment In Voucher & Accounts Receivable Settlement</p>
                  </div>
                </div>
                <button
                  onClick={() => setReceiptModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitReceipt} className="overflow-y-auto flex-1 p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={receiptForm.customerId}
                    onChange={(e) => handleReceiptCustomerChange(e.target.value)}
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    required
                  >
                    <option value="">-- Choose Customer --</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Amount Received (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      placeholder="0.00"
                      value={receiptForm.amount}
                      onChange={(e) => setReceiptForm({ ...receiptForm, amount: e.target.value })}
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
                      value={receiptForm.paymentDate}
                      onChange={(e) =>
                        setReceiptForm({ ...receiptForm, paymentDate: e.target.value })
                      }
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
                      value={receiptForm.paymentMode}
                      onChange={(e) =>
                        setReceiptForm({ ...receiptForm, paymentMode: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    >
                      <option value="UPI / QR">UPI / QR</option>
                      <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                      <option value="Credit / Debit Card">Credit / Debit Card</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Reference / UTR #
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UTR-HDFC2611894"
                      value={receiptForm.reference}
                      onChange={(e) => setReceiptForm({ ...receiptForm, reference: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Deposit Account
                  </label>
                  <input
                    type="text"
                    value={receiptForm.depositAccount}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, depositAccount: e.target.value })
                    }
                    placeholder="e.g. HDFC Current Account"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Notes & Remarks
                  </label>
                  <input
                    type="text"
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    placeholder="e.g. Received via PhonePe QR / Corporate NetBanking"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptModalOpen(false)}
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
                    <span>Record Receipt</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 4: ISSUE CREDIT NOTE / SALES RETURN
            ══════════════════════════════════════════════════════════════ */}
        {creditModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <RotateCcw className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Issue Credit Note / Sales Return</h3>
                    <p className="text-xs text-slate-400">
                      Returns defective goods back to stock and credits customer account
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setCreditModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitCreditNote} className="overflow-y-auto flex-1 p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Customer <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={creditForm.customerId}
                      onChange={(e) => setCreditForm({ ...creditForm, customerId: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      <option value="">-- Choose Customer --</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Return Reason <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={creditForm.returnReason}
                      onChange={(e) => setCreditForm({ ...creditForm, returnReason: e.target.value })}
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
                      Original Invoice Ref #
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. INV-2627-001"
                      value={creditForm.originalInvoiceNumber}
                      onChange={(e) =>
                        setCreditForm({ ...creditForm, originalInvoiceNumber: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Credit Note Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={creditForm.invoiceDate}
                      onChange={(e) =>
                        setCreditForm({ ...creditForm, invoiceDate: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>
                </div>

                {/* Returned Items */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                    Returned Items
                  </h4>
                  <div className="space-y-2">
                    {creditForm.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      >
                        <div className="sm:col-span-2">
                          <select
                            value={item.product || ''}
                            onChange={(e) =>
                              handleCreditItemProductSelect(idx, e.target.value)
                            }
                            className="w-full px-2 py-1 mb-1 border border-blue-200 rounded text-xs bg-blue-50/50 text-slate-800 font-medium"
                          >
                            <option value="">-- Choose from Catalog ({products.length} items) --</option>
                            {products.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.name} {p.sku ? `(${p.sku})` : ''} - ₹{p.sellingPrice}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            placeholder="Returned item description"
                            value={item.name}
                            onChange={(e) => {
                              const newItems = [...creditForm.items]
                              newItems[idx].name = e.target.value
                              setCreditForm({ ...creditForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs"
                            required
                          />
                        </div>

                        <div>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(e) => {
                              const newItems = [...creditForm.items]
                              newItems[idx].quantity = e.target.value
                              setCreditForm({ ...creditForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="Rate"
                            value={item.rate}
                            onChange={(e) => {
                              const newItems = [...creditForm.items]
                              newItems[idx].rate = e.target.value
                              setCreditForm({ ...creditForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs text-right"
                            required
                          />
                        </div>

                        <div>
                          <select
                            value={item.gstRate}
                            onChange={(e) => {
                              const newItems = [...creditForm.items]
                              newItems[idx].gstRate = Number(e.target.value)
                              setCreditForm({ ...creditForm, items: newItems })
                            }}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs bg-white"
                          >
                            {GST_RATES.map((r) => (
                              <option key={r} value={r}>
                                {r}% GST
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-200 text-xs flex justify-between items-center">
                  <span className="font-semibold text-blue-900">
                    Total Credit Note Value to Customer Ledger:
                  </span>
                  <span className="text-base font-extrabold text-blue-900">
                    {formatINR(creditCalculations.grandTotal)}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreditModalOpen(false)}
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
                    <span>Issue Credit Note</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 5: A4 PRINTABLE TAX INVOICE / QUOTATION DOCUMENT VIEWER
            ══════════════════════════════════════════════════════════════ */}
        {viewDocModalOpen && activeDoc && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 sm:px-6 py-3 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <span className="text-sm font-bold flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-400" />
                  {activeDoc.saleType === 'quotation'
                    ? 'Quotation / Proforma Estimate'
                    : activeDoc.saleType === 'credit_note'
                      ? 'Credit Note Document'
                      : 'Tax Sales Invoice'}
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
                  {/* Top Company & Title */}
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
                        {activeDoc.saleType === 'quotation'
                          ? 'QUOTATION'
                          : activeDoc.saleType === 'credit_note'
                            ? 'CREDIT NOTE'
                            : activeDoc.saleMode === 'cash'
                              ? 'CASH TAX INVOICE'
                              : 'TAX SALES INVOICE'}
                      </span>
                      <p className="font-mono font-bold text-sm text-slate-900 mt-1">
                        {activeDoc.invoiceNumber}
                      </p>
                      <p className="text-slate-500 text-[11px]">
                        Date: {new Date(activeDoc.invoiceDate).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Customer Info */}
                  <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        Billed To:
                      </span>
                      <p className="font-bold text-slate-900">{activeDoc.customerName}</p>
                      <p className="text-slate-600">
                        {activeDoc.billingAddress?.street || 'Address N/A'}
                        {activeDoc.billingAddress?.city ? `, ${activeDoc.billingAddress.city}` : ''}
                      </p>
                      <p className="text-slate-600">
                        GSTIN: {activeDoc.customerGstin || 'Unregistered'}
                      </p>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                        Invoice Terms:
                      </span>
                      <p className="text-slate-700">
                        Payment Terms: <strong>{activeDoc.paymentTerms || 'Net 30 Days'}</strong>
                      </p>
                      <p className="text-slate-700">
                        Due Date: {new Date(activeDoc.dueDate).toLocaleDateString('en-IN')}
                      </p>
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

                  {/* Totals Breakdown */}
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

                  {/* Signatures */}
                  <div className="pt-8 flex justify-between items-end border-t border-slate-200 text-slate-500 text-[11px]">
                    <div>
                      <p>Customer Acceptance Signature</p>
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

export default SalesPage
