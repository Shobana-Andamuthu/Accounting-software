import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  FileText,
  Scale,
  ClipboardCheck,
  PackageCheck,
  Receipt,
  RotateCcw,
  Plus,
  Search,
  Eye,
  Edit2,
  Trash2,
  Printer,
  ArrowRight,
  CheckCircle2,
  Send,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Database,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import purchaseService from '../services/purchaseService'
import PurchaseDocumentModal, { createEmptyPurchaseItem } from '../components/purchase/PurchaseDocumentModal'
import RfqCompareModal from '../components/purchase/RfqCompareModal'
import GrnReceiveModal from '../components/purchase/GrnReceiveModal'
import SupplierPaymentModal from '../components/purchase/SupplierPaymentModal'
import PurchaseDetailModal from '../components/purchase/PurchaseDetailModal'
import PurchasePrintModal from '../components/purchase/PurchasePrintModal'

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
  { id: 'requisitions', label: 'Purchase Requisitions', icon: FileText },
  { id: 'rfqs', label: 'RFQs & Quotes', icon: Scale },
  { id: 'orders', label: 'Purchase Orders', icon: ClipboardCheck },
  { id: 'grns', label: 'GRN (Receipts)', icon: PackageCheck },
  { id: 'bills', label: 'Purchase Bills', icon: Receipt },
  { id: 'returns', label: 'Purchase Returns', icon: RotateCcw },
]

const STAGE_STATUS_OPTIONS = {
  requisitions: ['Draft', 'Submitted', 'Approved', 'Rejected', 'Converted'],
  rfqs: ['Draft', 'Sent', 'Responses Received', 'Awarded', 'Closed'],
  orders: ['Draft', 'Pending Approval', 'Approved', 'Sent', 'Partially Received', 'Completed', 'Cancelled'],
  grns: ['Draft', 'Confirmed'],
  bills: ['Unpaid', 'Partially Paid', 'Paid'],
  returns: ['Credited', 'Refunded', 'Pending'],
}

const statusBadgeClass = (status) => {
  const s = String(status || '').toLowerCase()
  if (['approved', 'awarded', 'completed', 'confirmed', 'paid', 'refunded', 'converted'].includes(s)) {
    return 'bg-navy-800 text-white border-navy-800'
  }
  if (['sent', 'responses received', 'partially received', 'partially paid', 'submitted', 'credited'].includes(s)) {
    return 'bg-navy-50 text-navy-800 border-navy-200'
  }
  if (['rejected', 'cancelled', 'unpaid', 'pending approval'].includes(s)) {
    return 'bg-amber-50 text-amber-700 border-amber-200'
  }
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

const buildInitialForm = (stage) => {
  const today = new Date().toISOString().slice(0, 10)
  const plus7 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const plus30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  if (stage === 'requisitions') {
    return {
      department: 'Operations',
      preferredSupplier: '',
      company: '',
      docDate: today,
      secondaryDate: plus7,
      priority: 'Medium',
      status: 'Submitted',
      isInterstate: false,
      items: [createEmptyPurchaseItem()],
      notes: '',
    }
  }
  if (stage === 'rfqs') {
    return {
      title: '',
      company: '',
      docDate: today,
      secondaryDate: plus7,
      invitedSuppliers: [],
      isInterstate: false,
      items: [createEmptyPurchaseItem()],
      notes: '',
    }
  }
  if (stage === 'orders') {
    return {
      supplier: '',
      company: '',
      docDate: today,
      secondaryDate: plus7,
      status: 'Draft',
      isInterstate: false,
      items: [createEmptyPurchaseItem()],
      notes: '',
      termsConditions: '',
    }
  }
  if (stage === 'bills') {
    return {
      supplier: '',
      company: '',
      vendorInvoiceNo: '',
      linkedPoId: '',
      linkedGrnId: '',
      docDate: today,
      secondaryDate: plus30,
      isInterstate: false,
      items: [createEmptyPurchaseItem()],
      notes: '',
      termsConditions: '',
    }
  }
  return {
    originalPurchase: '',
    supplier: '',
    returnReason: '',
    refundStatus: 'Credited',
    bankAccountId: '',
    returnDate: today,
    isInterstate: false,
    items: [],
    notes: '',
  }
}

const PurchasePage = () => {
  const { user } = useAuth()
  const role = user?.role || 'staff'
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(role)
  const canDelete = ['super_admin', 'admin'].includes(role)

  const [searchParams, setSearchParams] = useSearchParams()
  const validIds = useMemo(() => TABS.map((t) => t.id), [])
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    tabParam && validIds.includes(tabParam) ? tabParam : 'requisitions'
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

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const [lookups, setLookups] = useState({
    suppliers: [],
    products: [],
    companies: [],
    banks: [],
    openPos: [],
    confirmedGrns: [],
    bills: [],
  })

  const loadLookups = useCallback(async () => {
    try {
      const res = await purchaseService.getLookups()
      setLookups(
        res.data?.data || {
          suppliers: [],
          products: [],
          companies: [],
          banks: [],
          openPos: [],
          confirmedGrns: [],
          bills: [],
        }
      )
    } catch {
      // Non-fatal fallback
    }
  }, [])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  // Modals
  const [docModalOpen, setDocModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState(null)
  const [form, setForm] = useState(() => buildInitialForm('requisitions'))
  const [formErrors, setFormErrors] = useState({})
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)

  const [rfqModal, setRfqModal] = useState({ open: false, rfq: null, busy: false, error: '' })
  const [grnModal, setGrnModal] = useState({ open: false, po: null, saving: false, error: '' })
  const [payModal, setPayModal] = useState({ open: false, bill: null, saving: false, error: '' })
  const [detailState, setDetailState] = useState({ open: false, doc: null, payments: [], returns: [] })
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
          requisitions: purchaseService.getRequisitions,
          rfqs: purchaseService.getRfqs,
          orders: purchaseService.getOrders,
          grns: purchaseService.getGrns,
          bills: purchaseService.getBills,
          returns: purchaseService.getReturns,
        }[activeTab]

        const res = await fetcher(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setSummary(d.summary || {})
        setPagination(d.pagination || { page: 1, limit: 15, total: 0, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load purchase records.')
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
    loadLookups()
    if (activeTab === 'grns') {
      setGrnModal({ open: true, po: lookups.openPos?.[0] || null, saving: false, error: '' })
      return
    }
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
    setForm({
      department: doc.department || 'Operations',
      preferredSupplier: doc.preferredSupplier?._id || doc.preferredSupplier || '',
      supplier: doc.supplier?._id || doc.supplier || '',
      company: doc.company?._id || doc.company || '',
      title: doc.title || '',
      vendorInvoiceNo: doc.vendorInvoiceNo || '',
      linkedPoId: doc.linkedPoId || '',
      linkedGrnId: doc.linkedGrnId || '',
      invitedSuppliers: (doc.invitedSuppliers || []).map((s) => s._id || s),
      docDate: toDateInput(doc.billDate || doc.poDate || doc.rfqDate || doc.prDate),
      secondaryDate: toDateInput(doc.dueDate || doc.expectedDeliveryDate || doc.requiredByDate),
      priority: doc.priority || 'Medium',
      status: doc.status || 'Draft',
      isInterstate: Boolean(doc.isInterstate),
      items: (doc.items || []).map((it) => ({
        product: it.product?._id || it.product || '',
        name: it.name || '',
        sku: it.sku || '',
        hsnSac: it.hsnSac || '',
        quantity: it.quantity ?? 1,
        unit: it.unit || 'pcs',
        rate: it.rate ?? 0,
        discountPct: it.discountPct ?? 0,
        gstRate: it.gstRate ?? 18,
        specifications: it.specifications || '',
      })),
      notes: doc.notes || '',
      termsConditions: doc.termsConditions || '',
    })
    setDocModalOpen(true)
  }

  const openViewModal = async (doc) => {
    if (activeTab === 'bills') {
      try {
        const res = await purchaseService.getBillById(doc._id)
        const d = res.data?.data || {}
        setDetailState({ open: true, doc: d.record || doc, payments: d.payments || [], returns: d.returns || [] })
        return
      } catch {
        // Fallback
      }
    }
    setDetailState({ open: true, doc, payments: [], returns: [] })
  }

  const validateDocForm = () => {
    const errs = {}
    if (activeTab === 'returns') {
      if (!form.originalPurchase) errs.originalPurchase = 'Select an original Purchase Bill'
      if (!form.returnReason) errs.returnReason = 'Select a return reason'
      const invalidQty = (form.items || []).find(
        (it) => Number(it.quantity || 0) <= 0 || (it.maxQuantity !== undefined && Number(it.quantity) > Number(it.maxQuantity))
      )
      if (invalidQty) {
        errs.items = `Return quantity for "${invalidQty.name}" must be between 0.01 and ${invalidQty.maxQuantity}.`
      }
    } else if (['orders', 'bills'].includes(activeTab) && !form.supplier) {
      errs.supplier = 'Select a supplier from Masters'
    }
    if (!form.items || form.items.length === 0) {
      errs.items = 'Add at least one line item'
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
          specifications: i.specifications || '',
        }))

      if (cleanItems.length === 0) {
        setFormErrors({ items: 'Add at least one valid product or item name' })
        setSaving(false)
        return
      }

      if (activeTab === 'returns') {
        await purchaseService.createReturn({
          originalPurchase: form.originalPurchase,
          returnReason: form.returnReason,
          refundStatus: form.refundStatus,
          bankAccountId: form.refundStatus === 'Refunded' ? form.bankAccountId || undefined : undefined,
          returnDate: form.returnDate,
          items: cleanItems,
          notes: form.notes || '',
        })
        setSuccess('Purchase return / debit note recorded.')
      } else if (activeTab === 'requisitions') {
        const payload = {
          department: form.department,
          preferredSupplier: form.preferredSupplier || undefined,
          company: form.company || undefined,
          prDate: form.docDate || undefined,
          requiredByDate: form.secondaryDate || undefined,
          priority: form.priority,
          status: form.status,
          items: cleanItems,
          notes: form.notes || '',
        }
        if (editingDoc) await purchaseService.updateRequisition(editingDoc._id, payload)
        else await purchaseService.createRequisition(payload)
        setSuccess(editingDoc ? 'Requisition updated.' : 'Purchase requisition created.')
      } else if (activeTab === 'rfqs') {
        const payload = {
          title: form.title || 'Vendor Quotation Request',
          company: form.company || undefined,
          rfqDate: form.docDate || undefined,
          dueDate: form.secondaryDate || undefined,
          invitedSuppliers: form.invitedSuppliers || [],
          items: cleanItems,
          notes: form.notes || '',
        }
        if (editingDoc) await purchaseService.updateRfq(editingDoc._id, payload)
        else await purchaseService.createRfq(payload)
        setSuccess(editingDoc ? 'RFQ updated.' : 'RFQ created.')
      } else if (activeTab === 'orders') {
        const payload = {
          supplier: form.supplier,
          company: form.company || undefined,
          poDate: form.docDate || undefined,
          expectedDeliveryDate: form.secondaryDate || undefined,
          status: form.status,
          isInterstate: Boolean(form.isInterstate),
          items: cleanItems,
          notes: form.notes || '',
          termsConditions: form.termsConditions || '',
        }
        if (editingDoc) await purchaseService.updateOrder(editingDoc._id, payload)
        else await purchaseService.createOrder(payload)
        setSuccess(editingDoc ? 'Purchase Order updated.' : 'Purchase Order created.')
      } else if (activeTab === 'bills') {
        const payload = {
          supplier: form.supplier,
          company: form.company || undefined,
          vendorInvoiceNo: form.vendorInvoiceNo || '',
          linkedPoId: form.linkedPoId || undefined,
          linkedGrnId: form.linkedGrnId || undefined,
          billDate: form.docDate || undefined,
          dueDate: form.secondaryDate || undefined,
          isInterstate: Boolean(form.isInterstate),
          items: cleanItems,
          notes: form.notes || '',
          termsConditions: form.termsConditions || '',
        }
        if (editingDoc) await purchaseService.updateBill(editingDoc._id, payload)
        else await purchaseService.createBill(payload)
        setSuccess(editingDoc ? 'Purchase Bill updated.' : 'Purchase Bill recorded.')
      }

      setDocModalOpen(false)
      fetchRecords(editingDoc ? pagination.page : 1)
      loadLookups()
    } catch (err) {
      setModalError(err?.response?.data?.message || 'Failed to save record.')
    } finally {
      setSaving(false)
    }
  }

  const handleAction = async (id, fn, msg, switchToTab = null) => {
    setBusyId(id)
    setError('')
    try {
      const res = await fn()
      setSuccess(res?.data?.message || msg)
      if (switchToTab) handleTabChange(switchToTab)
      else fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Action failed.')
    } finally {
      setBusyId('')
    }
  }

  // RFQ Comparison Modal Handlers
  const handleAddRfqQuote = async (rfqId, payload) => {
    setRfqModal((m) => ({ ...m, busy: true, error: '' }))
    try {
      const res = await purchaseService.addSupplierQuote(rfqId, payload)
      setRfqModal((m) => ({ ...m, rfq: res.data?.data?.record, busy: false }))
      fetchRecords(pagination.page)
      setSuccess(res.data?.message || 'Supplier quotation saved.')
    } catch (err) {
      setRfqModal((m) => ({ ...m, busy: false, error: err?.response?.data?.message || 'Failed to save quote.' }))
    }
  }

  const handleSelectRfqWinner = async (rfqId, quoteId) => {
    setRfqModal((m) => ({ ...m, busy: true, error: '' }))
    try {
      const res = await purchaseService.selectWinningQuote(rfqId, quoteId)
      setRfqModal((m) => ({ ...m, rfq: res.data?.data?.record, busy: false }))
      fetchRecords(pagination.page)
      setSuccess(res.data?.message || 'Winning supplier selected.')
    } catch (err) {
      setRfqModal((m) => ({ ...m, busy: false, error: err?.response?.data?.message || 'Selection failed.' }))
    }
  }

  const handleConvertRfqToPo = async (rfqId) => {
    setRfqModal((m) => ({ ...m, busy: true, error: '' }))
    try {
      const res = await purchaseService.convertRfqToPo(rfqId)
      setRfqModal({ open: false, rfq: null, busy: false, error: '' })
      setSuccess(res.data?.message || 'Purchase Order generated.')
      handleTabChange('orders')
      loadLookups()
    } catch (err) {
      setRfqModal((m) => ({ ...m, busy: false, error: err?.response?.data?.message || 'PO conversion failed.' }))
    }
  }

  // GRN Submit
  const handleCreateGrn = async (payload) => {
    setGrnModal((m) => ({ ...m, saving: true, error: '' }))
    try {
      const res = await purchaseService.createGrn(payload)
      setGrnModal({ open: false, po: null, saving: false, error: '' })
      setSuccess(res.data?.message || 'GRN recorded.')
      handleTabChange('grns')
      loadLookups()
    } catch (err) {
      setGrnModal((m) => ({ ...m, saving: false, error: err?.response?.data?.message || 'Failed to create GRN.' }))
    }
  }

  // Supplier Payment Submit
  const handleRecordPayment = async (payload) => {
    if (!payModal.bill) return
    setPayModal((m) => ({ ...m, saving: true, error: '' }))
    try {
      const res = await purchaseService.recordBillPayment(payModal.bill._id, payload)
      setPayModal({ open: false, bill: null, saving: false, error: '' })
      setSuccess(res.data?.message || 'Supplier payment recorded.')
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setPayModal((m) => ({ ...m, saving: false, error: err?.response?.data?.message || 'Failed to record payment.' }))
    }
  }

  const handleDelete = async (doc) => {
    const num = doc.billNumber || doc.grnNumber || doc.poNumber || doc.rfqNumber || doc.prNumber
    if (!window.confirm(`Delete ${num}? This action cannot be undone.`)) return
    const deleter = {
      requisitions: purchaseService.deleteRequisition,
      rfqs: purchaseService.deleteRfq,
      orders: purchaseService.deleteOrder,
      grns: purchaseService.deleteGrn,
      bills: purchaseService.deleteBill,
      returns: purchaseService.deleteReturn,
    }[activeTab]

    await handleAction(doc._id, () => deleter(doc._id), `${num} deleted.`)
  }

  const stageKpis = useMemo(() => {
    if (activeTab === 'requisitions') {
      return [
        { label: 'Total Requisitions', val: summary.total ?? 0 },
        { label: 'Approved', val: summary.approved ?? 0 },
        { label: 'Estimated Budget', val: formatINR(summary.estimatedValue ?? 0) },
      ]
    }
    if (activeTab === 'rfqs') {
      return [
        { label: 'Total RFQs', val: summary.total ?? 0 },
        { label: 'Awaiting Quotes', val: summary.awaitingQuotes ?? 0 },
        { label: 'Awarded', val: summary.awarded ?? 0 },
      ]
    }
    if (activeTab === 'orders') {
      return [
        { label: 'Total Purchase Orders', val: summary.total ?? 0 },
        { label: 'Pending Goods Receipt', val: summary.pendingReceipt ?? 0 },
        { label: 'Active PO Value', val: formatINR(summary.totalValue ?? 0) },
      ]
    }
    if (activeTab === 'grns') {
      return [
        { label: 'Total GRNs', val: summary.total ?? 0 },
        { label: 'Stock Confirmed', val: summary.confirmed ?? 0 },
        { label: 'Pending Billing', val: summary.pendingBill ?? 0 },
        { label: 'Received Value', val: formatINR(summary.totalValue ?? 0) },
      ]
    }
    if (activeTab === 'bills') {
      return [
        { label: 'Total Bills', val: summary.total ?? 0 },
        { label: 'Total Billed', val: formatINR(summary.totalBilled ?? 0) },
        { label: 'Paid to Vendors', val: formatINR(summary.totalPaid ?? 0) },
        { label: 'Payable Balance', val: formatINR(summary.totalPayable ?? 0) },
      ]
    }
    return [
      { label: 'Total Returns', val: summary.total ?? 0 },
      { label: 'Cash/Bank Refunds', val: summary.refundedCount ?? 0 },
      { label: 'Debit Note Value', val: formatINR(summary.totalValue ?? 0) },
    ]
  }, [activeTab, summary])

  const defaultCompany = useMemo(
    () => (lookups.companies || []).find((c) => c.isDefault) || lookups.companies?.[0] || null,
    [lookups.companies]
  )

  const renderWorkflowAction = (doc) => {
    const busy = busyId === doc._id
    const st = doc.displayStatus || doc.status || ''

    if (activeTab === 'requisitions') {
      if (['Draft', 'Submitted'].includes(st) && canApprove) {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => purchaseService.updateRequisitionStatus(doc._id, 'Approved'), 'Requisition approved.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <CheckCircle2 className="h-3 w-3" /> Approve
          </button>
        )
      }
      if (st === 'Approved' && !doc.convertedRfqId) {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => purchaseService.convertRequisitionToRfq(doc._id), 'Converted PR to RFQ.', 'rfqs')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            To RFQ <ArrowRight className="h-3 w-3" />
          </button>
        )
      }
    }

    if (activeTab === 'rfqs') {
      return (
        <div className="inline-flex items-center gap-1.5 flex-wrap">
          {st === 'Draft' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction(doc._id, () => purchaseService.sendRfq(doc._id), 'RFQ marked as Sent.')}
              className="px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Send className="h-3 w-3" /> Send
            </button>
          )}
          <button
            type="button"
            onClick={() => setRfqModal({ open: true, rfq: doc, busy: false, error: '' })}
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Scale className="h-3 w-3" /> Quotes ({(doc.quotations || []).length})
          </button>
        </div>
      )
    }

    if (activeTab === 'orders') {
      if (['Draft', 'Pending Approval'].includes(st) && canApprove) {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => purchaseService.updateOrderStatus(doc._id, 'Approved'), 'PO approved.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 border border-navy-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <CheckCircle2 className="h-3 w-3" /> Approve PO
          </button>
        )
      }
      if (['Approved', 'Sent', 'Partially Received'].includes(st)) {
        return (
          <button
            type="button"
            onClick={() => setGrnModal({ open: true, po: doc, saving: false, error: '' })}
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <PackageCheck className="h-3 w-3" /> Receive GRN
          </button>
        )
      }
    }

    if (activeTab === 'grns') {
      if (doc.status === 'Draft') {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => purchaseService.confirmGrn(doc._id), 'GRN confirmed & inventory stock updated.')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <CheckCircle2 className="h-3 w-3" /> Confirm Stock
          </button>
        )
      }
      if (doc.status === 'Confirmed' && !doc.convertedBillId) {
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              handleAction(doc._id, () => purchaseService.convertGrnToBill(doc._id), 'Generated Purchase Bill.', 'bills')
            }
            className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            Create Bill <ArrowRight className="h-3 w-3" />
          </button>
        )
      }
    }

    if (activeTab === 'bills' && Number(doc.balanceAmount ?? doc.grandTotal) > 0) {
      return (
        <button
          type="button"
          onClick={() => setPayModal({ open: true, bill: doc, saving: false, error: '' })}
          className="px-2.5 py-1 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <CreditCard className="h-3 w-3" /> Pay
        </button>
      )
    }

    return null
  }

  const activeLabel = TABS.find((t) => t.id === activeTab)?.label || 'Purchase'

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Procurement & Purchase Pipeline
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Purchase Requisition → RFQ & Quotes → Purchase Order → GRN (Stock) → Purchase Bill → Payment
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary py-2 px-4 text-xs sm:text-sm self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {activeTab === 'requisitions'
              ? 'New Requisition'
              : activeTab === 'rfqs'
              ? 'New RFQ'
              : activeTab === 'orders'
              ? 'New Purchase Order'
              : activeTab === 'grns'
              ? 'Receive Goods (GRN)'
              : activeTab === 'bills'
              ? 'New Purchase Bill'
              : 'New Purchase Return'}
          </button>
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

        {/* Feedback */}
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* KPIs */}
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

        {/* Search, Filter, Sort */}
        <div className="card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${activeLabel.toLowerCase()} by #, supplier, reference...`}
              className="input-field pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 lg:flex items-center gap-2 flex-shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="all">All Status</option>
              {(STAGE_STATUS_OPTIONS[activeTab] || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="date">Sort: Date</option>
              <option value="amount">Sort: Amount</option>
              <option value="number">Sort: Number</option>
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="input-field py-2 px-2.5 text-xs sm:text-sm lg:w-auto"
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </div>
        </div>

        {/* List Container */}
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
                  ? 'Clear your search or filters to view records.'
                  : 'Create a new record or convert from the previous procurement stage.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< 768px) */}
              <div className="md:hidden divide-y divide-slate-200">
                {records.map((doc) => {
                  const num = doc.billNumber || doc.grnNumber || doc.poNumber || doc.rfqNumber || doc.prNumber
                  const st = doc.displayStatus || doc.status
                  const dt = doc.billDate || doc.grnDate || doc.poDate || doc.rfqDate || doc.prDate
                  const party = doc.supplierName || doc.selectedSupplierName || doc.department || 'Internal'
                  const canEditDoc =
                    ['requisitions', 'rfqs', 'orders', 'bills'].includes(activeTab) &&
                    !doc.convertedRfqId &&
                    !doc.convertedPoId &&
                    !(activeTab === 'orders' && (doc.grnNumbers?.length > 0 || ['Partially Received', 'Completed'].includes(st))) &&
                    !(activeTab === 'bills' && Number(doc.paidAmount || 0) > 0)

                  return (
                    <div key={doc._id} className="p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-mono font-bold text-slate-900 truncate">{num}</p>
                          <p className="text-xs font-medium text-slate-600 truncate">{party}</p>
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
                          <span className="text-[11px] text-slate-400 block">Amount</span>
                          <span className="font-bold text-navy-900 tabular-nums">{formatINR(doc.grandTotal)}</span>
                        </div>
                        {activeTab === 'bills' && (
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
                        {renderWorkflowAction(doc)}
                        <button
                          type="button"
                          onClick={() => openViewModal(doc)}
                          className="rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => setPrintModal({ open: true, doc })}
                          className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium py-1.5 px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Printer className="h-3.5 w-3.5" /> Print
                        </button>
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
                <table className="w-full min-w-[740px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                      <th className="py-3 px-4">Document #</th>
                      <th className="py-3 px-3">Supplier / Dept</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      {activeTab === 'bills' && <th className="py-3 px-3 text-right">Balance</th>}
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Workflow</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {records.map((doc) => {
                      const num = doc.billNumber || doc.grnNumber || doc.poNumber || doc.rfqNumber || doc.prNumber
                      const st = doc.displayStatus || doc.status
                      const dt = doc.billDate || doc.grnDate || doc.poDate || doc.rfqDate || doc.prDate
                      const party = doc.supplierName || doc.selectedSupplierName || doc.department || 'Internal'
                      const linkedRef =
                        doc.convertedRfqNumber ||
                        doc.linkedPrNumber ||
                        doc.convertedPoNumber ||
                        doc.linkedRfqNumber ||
                        doc.poNumber ||
                        doc.linkedGrnNumber ||
                        doc.linkedPoNumber ||
                        doc.convertedBillNumber ||
                        doc.originalBillNumber
                      const canEditDoc =
                        ['requisitions', 'rfqs', 'orders', 'bills'].includes(activeTab) &&
                        !doc.convertedRfqId &&
                        !doc.convertedPoId &&
                        !(activeTab === 'orders' && (doc.grnNumbers?.length > 0 || ['Partially Received', 'Completed'].includes(st))) &&
                        !(activeTab === 'bills' && Number(doc.paidAmount || 0) > 0)

                      return (
                        <tr key={doc._id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-mono font-semibold text-slate-900 text-xs">{num}</p>
                            {linkedRef && (
                              <p className="text-[11px] text-slate-400 font-mono mt-0.5">Ref: {linkedRef}</p>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-slate-900">{party}</p>
                            <p className="text-xs text-slate-500">
                              {doc.vendorInvoiceNo || doc.priority || (doc.deliveryNoteNo ? `DN: ${doc.deliveryNoteNo}` : '—')}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(dt)}</td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-slate-900">
                            {formatINR(doc.grandTotal)}
                          </td>
                          {activeTab === 'bills' && (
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
                              <button
                                type="button"
                                onClick={() => setPrintModal({ open: true, doc })}
                                title="Print / Download"
                                className="p-1.5 rounded-lg bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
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

              {/* Pagination */}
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

        {/* Modals */}
        <PurchaseDocumentModal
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

        <RfqCompareModal
          open={rfqModal.open}
          rfq={rfqModal.rfq}
          suppliers={lookups.suppliers}
          onClose={() => setRfqModal({ open: false, rfq: null, busy: false, error: '' })}
          onAddQuote={handleAddRfqQuote}
          onSelectWinner={handleSelectRfqWinner}
          onConvertToPo={handleConvertRfqToPo}
          busy={rfqModal.busy}
          serverError={rfqModal.error}
          onClearServerError={() => setRfqModal((m) => ({ ...m, error: '' }))}
        />

        <GrnReceiveModal
          open={grnModal.open}
          preselectedPo={grnModal.po}
          openPos={lookups.openPos}
          onClose={() => setGrnModal({ open: false, po: null, saving: false, error: '' })}
          onSubmit={handleCreateGrn}
          saving={grnModal.saving}
          serverError={grnModal.error}
          onClearServerError={() => setGrnModal((m) => ({ ...m, error: '' }))}
        />

        <SupplierPaymentModal
          open={payModal.open}
          bill={payModal.bill}
          banks={lookups.banks}
          onClose={() => setPayModal({ open: false, bill: null, saving: false, error: '' })}
          onSubmit={handleRecordPayment}
          saving={payModal.saving}
          serverError={payModal.error}
          onClearServerError={() => setPayModal((m) => ({ ...m, error: '' }))}
        />

        <PurchaseDetailModal
          open={detailState.open}
          doc={detailState.doc}
          stage={activeTab}
          payments={detailState.payments}
          returns={detailState.returns}
          onClose={() => setDetailState({ open: false, doc: null, payments: [], returns: [] })}
          onPrint={(doc) => setPrintModal({ open: true, doc })}
          onRecordPayment={(bill) => setPayModal({ open: true, bill, saving: false, error: '' })}
          onNavigateStage={(tabId) => handleTabChange(tabId)}
        />

        <PurchasePrintModal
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

export default PurchasePage
