import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  MessageSquarePlus,
  FileSpreadsheet,
  ClipboardList,
  Receipt,
  RotateCcw,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  Printer,
  ArrowRight,
  Send,
  CheckCircle2,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Database,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import salesService from '../services/salesService'
import SalesDocumentModal, { createEmptyLineItem } from '../components/sales/SalesDocumentModal'
import SalesDetailModal from '../components/sales/SalesDetailModal'
import SalesPaymentModal from '../components/sales/SalesPaymentModal'
import SalesInvoicePrintModal from '../components/sales/SalesInvoicePrintModal'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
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
  { id: 'enquiries', label: 'Enquiries', short: 'Enquiries', icon: MessageSquarePlus },
  { id: 'quotations', label: 'Quotations', short: 'Quotations', icon: FileSpreadsheet },
  { id: 'orders', label: 'Sales Orders', short: 'Orders', icon: ClipboardList },
  { id: 'invoices', label: 'Sales Invoices', short: 'Invoices', icon: Receipt },
  { id: 'returns', label: 'Sales Returns', short: 'Returns', icon: RotateCcw },
]

const STAGE_STATUS_OPTIONS = {
  enquiries: ['New', 'In Progress', 'Quoted', 'Won', 'Lost'],
  quotations: ['Draft', 'Sent', 'Accepted', 'Rejected', 'Expired'],
  orders: ['Draft', 'Confirmed', 'Processing', 'Dispatched', 'Invoiced', 'Cancelled'],
  invoices: ['Draft', 'Unpaid', 'Partially Paid', 'Paid'],
  returns: ['Credited', 'Refunded', 'Pending'],
}

const statusBadgeClass = (status) => {
  const s = String(status || '').toLowerCase()
  if (['paid', 'accepted', 'won', 'invoiced', 'refunded'].includes(s)) {
    return 'bg-navy-800 text-white border-navy-800'
  }
  if (['sent', 'confirmed', 'processing', 'dispatched', 'partially paid', 'quoted', 'credited'].includes(s)) {
    return 'bg-navy-50 text-navy-800 border-navy-200'
  }
  if (['rejected', 'expired', 'lost', 'cancelled', 'unpaid'].includes(s)) {
    return 'bg-amber-50 text-amber-700 border-amber-200'
  }
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

const buildInitialForm = (stage) => {
  const today = new Date().toISOString().slice(0, 10)
  const plus15 = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const plus30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  if (stage === 'enquiries') {
    return {
      customer: '',
      company: '',
      isInterstate: false,
      docDate: today,
      source: 'Phone',
      priority: 'Medium',
      status: 'New',
      requirementsSummary: '',
      items: [createEmptyLineItem()],
      notes: '',
    }
  }
  if (stage === 'quotations') {
    return {
      customer: '',
      company: '',
      isInterstate: false,
      docDate: today,
      secondaryDate: plus15,
      quotationStatus: 'Draft',
      items: [createEmptyLineItem()],
      notes: '',
      termsConditions: '',
    }
  }
  if (stage === 'orders') {
    return {
      customer: '',
      company: '',
      isInterstate: false,
      docDate: today,
      secondaryDate: plus15,
      status: 'Confirmed',
      items: [createEmptyLineItem()],
      notes: '',
      termsConditions: '',
    }
  }
  if (stage === 'invoices') {
    return {
      customer: '',
      company: '',
      isInterstate: false,
      docDate: today,
      secondaryDate: plus30,
      status: 'issued',
      items: [createEmptyLineItem()],
      notes: '',
      termsConditions: '',
    }
  }
  return {
    originalInvoice: '',
    customer: '',
    returnReason: '',
    refundStatus: 'Credited',
    bankAccount: '',
    returnDate: today,
    isInterstate: false,
    items: [],
    notes: '',
  }
}

const SalesPage = () => {
  const { user } = useAuth()
  const role = user?.role || 'staff'
  const canDelete = ['super_admin', 'admin'].includes(role)

  const [searchParams, setSearchParams] = useSearchParams()
  const validIds = useMemo(() => TABS.map((t) => t.id), [])
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    tabParam && validIds.includes(tabParam) ? tabParam : 'enquiries'
  )

  useEffect(() => {
    if (tabParam && validIds.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [tabParam, activeTab, validIds])

  const handleTabChange = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id })
  }

  // Filters & List state
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Auto-dismiss success banner in 3 seconds
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(timer)
  }, [success])

  // Masters Lookups
  const [lookups, setLookups] = useState({
    customers: [],
    products: [],
    companies: [],
    banks: [],
    invoices: [],
  })

  const loadLookups = useCallback(async () => {
    try {
      const res = await salesService.getLookups()
      setLookups(res.data?.data || { customers: [], products: [], companies: [], banks: [], invoices: [] })
    } catch {
      // Non-fatal fallback
    }
  }, [])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  // Modals State
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState(null)
  const [form, setForm] = useState(() => buildInitialForm('enquiries'))
  const [formErrors, setFormErrors] = useState({})
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)

  const [detailState, setDetailState] = useState({ open: false, doc: null, payments: [], returns: [] })
  const [paymentModal, setPaymentModal] = useState({ open: false, invoice: null, saving: false, error: '' })
  const [printModal, setPrintModal] = useState({ open: false, doc: null })

  useEffect(() => {
    setSearch('')
    setStatusFilter('all')
    setSortBy('date')
    setSortOrder('desc')
    setError('')
    setDocModalOpen(false)
  }, [activeTab])

  const fetchRecords = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const params = { page, limit: 15, sortBy, sortOrder }
        if (search.trim()) params.search = search.trim()
        if (statusFilter !== 'all') params.status = statusFilter

        const fetcher = {
          enquiries: salesService.getEnquiries,
          quotations: salesService.getQuotations,
          orders: salesService.getOrders,
          invoices: salesService.getInvoices,
          returns: salesService.getReturns,
        }[activeTab]

        const res = await fetcher(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setSummary(d.summary || {})
        setPagination(d.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load sales records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, search, statusFilter, sortBy, sortOrder]
  )

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRecords(1)
    }, 220)
    return () => clearTimeout(timer)
  }, [fetchRecords])

  const openCreateModal = () => {
    setEditingDoc(null)
    setForm(buildInitialForm(activeTab))
    setFormErrors({})
    setModalError('')
    setDocModalOpen(true)
  }

  const openEditModal = (doc) => {
    setEditingDoc(doc)
    setFormErrors({})
    setModalError('')
    const mappedItems = (doc.items || []).map((it) => ({
      product: it.product?._id || it.product || '',
      name: it.name || '',
      sku: it.sku || '',
      hsnSac: it.hsnSac || '',
      quantity: it.quantity ?? 1,
      unit: it.unit || 'pcs',
      rate: it.rate ?? 0,
      discountPct: it.discountPct ?? 0,
      gstRate: it.gstRate ?? 18,
    }))

    setForm({
      customer: doc.customer?._id || doc.customer || '',
      company: doc.company?._id || doc.company || '',
      isInterstate: Boolean(doc.isInterstate),
      docDate: toDateInput(doc.invoiceDate || doc.orderDate || doc.enquiryDate),
      secondaryDate: toDateInput(doc.dueDate || doc.validUntil || doc.expectedDeliveryDate),
      source: doc.source || 'Phone',
      priority: doc.priority || 'Medium',
      status: activeTab === 'invoices' ? (String(doc.status).toLowerCase() === 'draft' ? 'draft' : 'issued') : (doc.status || 'Confirmed'),
      quotationStatus: doc.displayStatus || doc.quotationStatus || 'Draft',
      requirementsSummary: doc.requirementsSummary || '',
      items: mappedItems.length > 0 ? mappedItems : [createEmptyLineItem()],
      notes: doc.notes || '',
      termsConditions: doc.termsConditions || '',
    })
    setDocModalOpen(true)
  }

  const openViewModal = async (doc) => {
    if (activeTab === 'invoices') {
      try {
        const res = await salesService.getInvoiceById(doc._id)
        const d = res.data?.data || {}
        setDetailState({
          open: true,
          doc: d.record || doc,
          payments: d.payments || [],
          returns: d.returns || [],
        })
        return
      } catch {
        // Fallback to row doc
      }
    }
    setDetailState({ open: true, doc, payments: [], returns: [] })
  }

  const validateDocForm = () => {
    const errs = {}
    if (activeTab === 'returns') {
      if (!form.originalInvoice) errs.originalInvoice = 'Please select an original invoice'
      if (!form.returnReason) errs.returnReason = 'Please select a return reason'
      if (!form.items || form.items.length === 0) errs.items = 'At least one returned item is required'
    } else {
      if (!form.customer) errs.customer = 'Please select a customer from Masters'
      if (activeTab !== 'enquiries' && (!form.items || form.items.length === 0)) {
        errs.items = 'Add at least one line item'
      }
    }
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    if (!validateDocForm()) return

    setSaving(true)
    setModalError('')
    try {
      const cleanItems = (form.items || [])
        .filter((i) => i.product || (i.name && i.name.trim()))
        .map((i) => ({
          product: i.product || undefined,
          name: i.name?.trim() || 'Item',
          sku: i.sku || '',
          hsnSac: i.hsnSac || '',
          quantity: Number(i.quantity) || 1,
          unit: i.unit || 'pcs',
          rate: Number(i.rate) || 0,
          discountPct: Number(i.discountPct) || 0,
          gstRate: Number(i.gstRate) || 0,
        }))

      if (activeTab !== 'enquiries' && cleanItems.length === 0) {
        setFormErrors({ items: 'Add at least one valid product or item name' })
        setSaving(false)
        return
      }

      if (activeTab === 'returns') {
        await salesService.createReturn({
          originalInvoice: form.originalInvoice,
          returnReason: form.returnReason,
          refundStatus: form.refundStatus,
          bankAccount: form.refundStatus === 'Refunded' ? form.bankAccount || undefined : undefined,
          returnDate: form.returnDate,
          items: cleanItems,
          notes: form.notes,
        })
        setSuccess('Sales return / credit note recorded.')
      } else {
        const basePayload = {
          customer: form.customer,
          company: form.company || undefined,
          isInterstate: Boolean(form.isInterstate),
          items: cleanItems,
          notes: form.notes || '',
          termsConditions: form.termsConditions || '',
        }

        if (activeTab === 'enquiries') {
          const payload = {
            ...basePayload,
            enquiryDate: form.docDate || undefined,
            source: form.source,
            priority: form.priority,
            status: form.status,
            requirementsSummary: form.requirementsSummary || '',
          }
          if (editingDoc) await salesService.updateEnquiry(editingDoc._id, payload)
          else await salesService.createEnquiry(payload)
        } else if (activeTab === 'quotations') {
          const payload = {
            ...basePayload,
            invoiceDate: form.docDate || undefined,
            validUntil: form.secondaryDate || undefined,
            quotationStatus: form.quotationStatus,
          }
          if (editingDoc) await salesService.updateQuotation(editingDoc._id, payload)
          else await salesService.createQuotation(payload)
        } else if (activeTab === 'orders') {
          const payload = {
            ...basePayload,
            orderDate: form.docDate || undefined,
            expectedDeliveryDate: form.secondaryDate || undefined,
            status: form.status,
          }
          if (editingDoc) await salesService.updateOrder(editingDoc._id, payload)
          else await salesService.createOrder(payload)
        } else if (activeTab === 'invoices') {
          const payload = {
            ...basePayload,
            invoiceDate: form.docDate || undefined,
            dueDate: form.secondaryDate || undefined,
            status: form.status,
          }
          if (editingDoc) await salesService.updateInvoice(editingDoc._id, payload)
          else await salesService.createInvoice(payload)
        }
        setSuccess(editingDoc ? 'Document updated successfully.' : 'Document created successfully.')
      }

      setDocModalOpen(false)
      fetchRecords(editingDoc ? pagination.page : 1)
      loadLookups()
    } catch (err) {
      setModalError(err?.response?.data?.message || 'Failed to save document.')
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (id, actionFn, successMsg, switchToTab = null) => {
    setBusyId(id)
    setError('')
    try {
      const res = await actionFn()
      setSuccess(res?.data?.message || successMsg)
      if (switchToTab) {
        handleTabChange(switchToTab)
      } else {
        fetchRecords(pagination.page)
      }
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Action failed.')
    } finally {
      setBusyId('')
    }
  }

  const handleDelete = async (doc) => {
    const num = doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber
    if (!window.confirm(`Delete ${num}? This action cannot be undone.`)) return
    const deleter = {
      enquiries: salesService.deleteEnquiry,
      quotations: salesService.deleteQuotation,
      orders: salesService.deleteOrder,
      invoices: salesService.deleteInvoice,
      returns: salesService.deleteReturn,
    }[activeTab]

    await handleAction(doc._id, () => deleter(doc._id), `${num} deleted.`)
  }

  const handleSavePayment = async (payload) => {
    if (!paymentModal.invoice) return
    setPaymentModal((p) => ({ ...p, saving: true, error: '' }))
    try {
      const res = await salesService.recordInvoicePayment(paymentModal.invoice._id, payload)
      setPaymentModal({ open: false, invoice: null, saving: false, error: '' })
      setSuccess(res?.data?.message || 'Payment recorded successfully.')
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setPaymentModal((p) => ({
        ...p,
        saving: false,
        error: err?.response?.data?.message || 'Failed to record payment.',
      }))
    }
  }

  // Stage KPI cards
  const stageKpis = useMemo(() => {
    if (activeTab === 'enquiries') {
      return [
        { label: 'Total Enquiries', val: summary.total ?? 0 },
        { label: 'Open Pipeline', val: summary.open ?? 0 },
        { label: 'Quoted', val: summary.quoted ?? 0 },
        { label: 'Est. Value', val: formatINR(summary.pipelineValue ?? 0) },
      ]
    }
    if (activeTab === 'quotations') {
      return [
        { label: 'Total Quotations', val: summary.total ?? 0 },
        { label: 'Accepted', val: summary.accepted ?? 0 },
        { label: 'Quoted Value', val: formatINR(summary.totalValue ?? 0) },
      ]
    }
    if (activeTab === 'orders') {
      return [
        { label: 'Total Sales Orders', val: summary.total ?? 0 },
        { label: 'Pending Invoice', val: summary.pendingDispatch ?? 0 },
        { label: 'Order Value', val: formatINR(summary.totalValue ?? 0) },
      ]
    }
    if (activeTab === 'invoices') {
      return [
        { label: 'Total Invoices', val: summary.total ?? 0 },
        { label: 'Total Billed', val: formatINR(summary.totalBilled ?? 0) },
        { label: 'Collected', val: formatINR(summary.totalCollected ?? 0) },
        { label: 'Receivable Due', val: formatINR(summary.totalReceivable ?? 0) },
      ]
    }
    return [
      { label: 'Total Returns', val: summary.total ?? 0 },
      { label: 'Cash/Bank Refunded', val: summary.refundedCount ?? 0 },
      { label: 'Return Value', val: formatINR(summary.totalReturnedValue ?? 0) },
    ]
  }, [activeTab, summary])

  const defaultCompany = useMemo(
    () => (lookups.companies || []).find((c) => c.isDefault) || lookups.companies?.[0] || null,
    [lookups.companies]
  )

  const renderWorkflowAction = (doc) => {
    const busy = busyId === doc._id
    const st = doc.displayStatus || doc.status || doc.quotationStatus || ''

    if (activeTab === 'enquiries' && !doc.convertedQuotationId && st !== 'Lost') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            handleAction(
              doc._id,
              () => salesService.convertEnquiryToQuotation(doc._id),
              'Converted enquiry to quotation.',
              'quotations'
            )
          }
          className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
        >
          Quote <ArrowRight className="h-3 w-3" />
        </button>
      )
    }

    if (activeTab === 'quotations') {
      if (st === 'Draft') {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => salesService.updateQuotationStatus(doc._id, 'Sent'), 'Quotation sent.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Send className="h-3 w-3" /> Send
          </button>
        )
      }
      if (st === 'Sent') {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => salesService.updateQuotationStatus(doc._id, 'Accepted'), 'Quotation accepted.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <CheckCircle2 className="h-3 w-3" /> Accept
          </button>
        )
      }
      if (st === 'Accepted' && !doc.convertedOrderId) {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(
                doc._id,
                () => salesService.convertQuotationToOrder(doc._id),
                'Converted quotation to Sales Order.',
                'orders'
              )
            }
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            To Order <ArrowRight className="h-3 w-3" />
          </button>
        )
      }
    }

    if (activeTab === 'orders' && !doc.convertedInvoiceId && !['Draft', 'Cancelled', 'Invoiced'].includes(st)) {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            handleAction(
              doc._id,
              () => salesService.convertOrderToInvoice(doc._id),
              'Generated Sales Invoice.',
              'invoices'
            )
          }
          className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
        >
          Invoice <ArrowRight className="h-3 w-3" />
        </button>
      )
    }

    if (activeTab === 'invoices') {
      if (st === 'Draft') {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => salesService.issueDraftInvoice(doc._id), 'Invoice issued.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            Issue
          </button>
        )
      }
      if (Number(doc.balanceAmount ?? doc.grandTotal) > 0) {
        return (
          <button
            type="button"
            onClick={() => setPaymentModal({ open: true, invoice: doc, saving: false, error: '' })}
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <CreditCard className="h-3 w-3" /> Pay
          </button>
        )
      }
    }

    return null
  }

  const activeLabel = TABS.find((t) => t.id === activeTab)?.label || 'Sales'

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Sales & Order Pipeline
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Enquiry → Quotation → Sales Order → Sales Invoice → Payment & Returns
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary py-2 px-4 text-xs sm:text-sm self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New {activeTab === 'enquiries' ? 'Enquiry' : activeTab === 'quotations' ? 'Quotation' : activeTab === 'orders' ? 'Sales Order' : activeTab === 'invoices' ? 'Invoice' : 'Return'}
          </button>
        </div>

        {/* Scrollable 5-Stage Tabs */}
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

        {/* Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Stage KPIs */}
        <div
          className={`grid grid-cols-1 min-[410px]:grid-cols-2 ${
            stageKpis.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
          } gap-2.5 sm:gap-4`}
        >
          {stageKpis.map((k) => (
            <div key={k.label} className="card p-3 sm:p-4 min-w-0">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 truncate">{k.label}</p>
              <p className="text-base sm:text-xl font-bold text-navy-900 mt-1 tabular-nums truncate">
                {k.val}
              </p>
            </div>
          ))}
        </div>

        {/* Search, Status Filter & Sorting Bar */}
        <div className="card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeLabel.toLowerCase()} by #, customer, reference...`}
              className="input-field pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 lg:flex items-center gap-2 flex-shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="all">All Status</option>
              {(STAGE_STATUS_OPTIONS[activeTab] || []).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort field"
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="date">Sort: Date</option>
              <option value="amount">Sort: Amount</option>
              <option value="number">Sort: Number</option>
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              aria-label="Sort direction"
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>

        {/* Records Container */}
        <div className="card p-0 overflow-hidden min-w-0">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <LoadingSpinner text={`Loading ${activeLabel.toLowerCase()}...`} />
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <Database className="h-9 w-9 text-slate-300 mx-auto" />
              <p className="text-sm sm:text-base font-semibold text-slate-800">
                No {activeLabel.toLowerCase()} found
              </p>
              <p className="text-xs sm:text-sm text-slate-500">
                {search || statusFilter !== 'all'
                  ? 'Clear your search or filters to view all records.'
                  : 'Create a new record or convert from the previous workflow stage.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View (< 768px) */}
              <div className="md:hidden divide-y divide-slate-200">
                {records.map((doc) => {
                  const num = doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber
                  const st = doc.displayStatus || doc.status || doc.quotationStatus
                  const dt = doc.invoiceDate || doc.orderDate || doc.enquiryDate
                  const workflowBtn = renderWorkflowAction(doc)
                  const canEditDoc =
                    activeTab !== 'returns' &&
                    !doc.convertedOrderId &&
                    !doc.convertedInvoiceId &&
                    !(activeTab === 'invoices' && Number(doc.paidAmount || 0) > 0)

                  return (
                    <div key={doc._id} className="p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-mono font-bold text-slate-900 truncate">{num}</p>
                          <p className="text-xs font-medium text-slate-600 truncate">{doc.customerName}</p>
                        </div>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border flex-shrink-0 ${statusBadgeClass(st)}`}>
                          {st}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                        <div>
                          <span className="text-[11px] text-slate-400 block">Date</span>
                          <span className="font-medium text-slate-800">{formatDate(dt)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-400 block">Grand Total</span>
                          <span className="font-bold text-navy-900 tabular-nums">{formatINR(doc.grandTotal)}</span>
                        </div>
                        {activeTab === 'invoices' && (
                          <>
                            <div>
                              <span className="text-[11px] text-slate-400 block">Paid</span>
                              <span className="font-medium text-slate-700 tabular-nums">{formatINR(doc.paidAmount)}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] text-slate-400 block">Balance</span>
                              <span className="font-bold text-slate-900 tabular-nums">{formatINR(doc.balanceAmount)}</span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {workflowBtn}
                        <button
                          type="button"
                          onClick={() => openViewModal(doc)}
                          className="rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                        {['quotations', 'orders', 'invoices', 'returns'].includes(activeTab) && (
                          <button
                            type="button"
                            onClick={() => setPrintModal({ open: true, doc })}
                            className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                          >
                            <Printer className="h-3.5 w-3.5" /> Print
                          </button>
                        )}
                        {canEditDoc && (
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            className="rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                          >
                            <Edit2 className="h-3.5 w-3.5" /> Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc)}
                            aria-label={`Delete ${num}`}
                            className="rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop / Tablet Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                      <th className="py-3 px-4">Document #</th>
                      <th className="py-3 px-3">Customer</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      {activeTab === 'invoices' && <th className="py-3 px-3 text-right">Balance</th>}
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Workflow</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {records.map((doc) => {
                      const num = doc.invoiceNumber || doc.orderNumber || doc.enquiryNumber
                      const st = doc.displayStatus || doc.status || doc.quotationStatus
                      const dt = doc.invoiceDate || doc.orderDate || doc.enquiryDate
                      const linkedRef =
                        doc.convertedQuotationNumber ||
                        doc.linkedQuotationNumber ||
                        doc.convertedOrderNumber ||
                        doc.linkedOrderNumber ||
                        doc.convertedInvoiceNumber ||
                        doc.originalInvoiceNumber
                      const canEditDoc =
                        activeTab !== 'returns' &&
                        !doc.convertedOrderId &&
                        !doc.convertedInvoiceId &&
                        !(activeTab === 'invoices' && Number(doc.paidAmount || 0) > 0)

                      return (
                        <tr key={doc._id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-mono font-semibold text-slate-900 text-xs">{num}</p>
                            {linkedRef && (
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                                Ref: {linkedRef}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-slate-900">{doc.customerName}</p>
                            <p className="text-xs text-slate-500">{doc.customerPhone || '—'}</p>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                            {formatDate(dt)}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-slate-900">
                            {formatINR(doc.grandTotal)}
                          </td>
                          {activeTab === 'invoices' && (
                            <td className="py-3 px-3 text-right font-semibold tabular-nums text-navy-900">
                              {formatINR(doc.balanceAmount)}
                            </td>
                          )}
                          <td className="py-3 px-3">
                            <span className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${statusBadgeClass(st)}`}>
                              {st}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {renderWorkflowAction(doc) || <span className="text-xs text-slate-400">—</span>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openViewModal(doc)}
                                title="View Details"
                                className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 transition-colors"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              {['quotations', 'orders', 'invoices', 'returns'].includes(activeTab) && (
                                <button
                                  type="button"
                                  onClick={() => setPrintModal({ open: true, doc })}
                                  title="Print / Download"
                                  className="p-1.5 rounded-lg bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors"
                                >
                                  <Printer className="h-4 w-4" />
                                </button>
                              )}
                              {canEditDoc && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(doc)}
                                  title="Edit"
                                  className="p-1.5 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100 transition-colors"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(doc)}
                                  title="Delete"
                                  className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-600">
                <span>
                  Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ·{' '}
                  {pagination.total} record(s)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => fetchRecords(pagination.page - 1)}
                    className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => fetchRecords(pagination.page + 1)}
                    className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Add / Edit Modal */}
        <SalesDocumentModal
          open={docModalOpen}
          onClose={() => setDocModalOpen(false)}
          onSubmit={handleFormSubmit}
          stage={activeTab}
          isEditing={Boolean(editingDoc)}
          form={form}
          setForm={setForm}
          lookups={lookups}
          errors={formErrors}
          serverError={modalError}
          onClearServerError={() => setModalError('')}
          saving={saving}
        />

        {/* View Details Modal */}
        <SalesDetailModal
          open={detailState.open}
          doc={detailState.doc}
          stage={activeTab}
          payments={detailState.payments}
          returns={detailState.returns}
          onClose={() => setDetailState({ open: false, doc: null, payments: [], returns: [] })}
          onPrint={(doc) => setPrintModal({ open: true, doc })}
          onRecordPayment={(inv) => setPaymentModal({ open: true, invoice: inv, saving: false, error: '' })}
          onNavigateStage={(tabId) => handleTabChange(tabId)}
        />

        {/* Payment Modal */}
        <SalesPaymentModal
          open={paymentModal.open}
          invoice={paymentModal.invoice}
          banks={lookups.banks}
          onClose={() => setPaymentModal({ open: false, invoice: null, saving: false, error: '' })}
          onSubmit={handleSavePayment}
          saving={paymentModal.saving}
          serverError={paymentModal.error}
          onClearServerError={() => setPaymentModal((p) => ({ ...p, error: '' }))}
        />

        {/* Print / Download Modal */}
        <SalesInvoicePrintModal
          open={printModal.open}
          doc={printModal.doc}
          stage={activeTab}
          defaultCompany={defaultCompany}
          onClose={() => setPrintModal({ open: false, doc: null })}
        />
      </div>
    </DashboardLayout>
  )
}

export default SalesPage
