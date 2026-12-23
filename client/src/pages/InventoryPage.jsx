import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Boxes,
  Warehouse as WarehouseIcon,
  ArrowLeftRight,
  SlidersHorizontal,
  History,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Printer,
  CheckCircle2,
  Truck,
  PackageCheck,
  AlertTriangle,
  RefreshCw,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import inventoryService from '../services/inventoryService'
import {
  StockEntryModal,
  WarehouseModal,
  TransferModal,
  TransferReceiveModal,
  AdjustmentModal,
} from '../components/inventory/InventoryFormModals'
import {
  InventoryDetailModal,
  InventoryPrintReportModal,
} from '../components/inventory/InventoryDetailPrintModal'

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
  { id: 'stock', label: 'Stock & Valuation', icon: Boxes },
  { id: 'warehouses', label: 'Warehouses', icon: WarehouseIcon },
  { id: 'transfers', label: 'Stock Transfers', icon: ArrowLeftRight },
  { id: 'adjustments', label: 'Stock Adjustments', icon: SlidersHorizontal },
  { id: 'movements', label: 'Movement History', icon: History },
]

const alertBadge = (status) => {
  if (status === 'out_of_stock') return { label: 'Out of Stock', cls: 'bg-red-50 text-red-700 border-red-200' }
  if (status === 'low_stock') return { label: 'Low Stock', cls: 'bg-amber-50 text-amber-700 border-amber-200' }
  if (status === 'overstock') return { label: 'Overstock', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
  return { label: 'Healthy', cls: 'bg-navy-50 text-navy-800 border-navy-200' }
}

const workflowBadgeClass = (st) => {
  const s = String(st || '').toLowerCase()
  if (['received', 'posted', 'approved'].includes(s)) return 'bg-navy-800 text-white border-navy-800'
  if (['in transit', 'partially received', 'pending', 'pending approval'].includes(s)) {
    return 'bg-navy-50 text-navy-800 border-navy-200'
  }
  if (['cancelled', 'rejected'].includes(s)) return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-slate-100 text-slate-700 border-slate-200'
}

const InventoryPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'stock'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const isAdmin = ['super_admin', 'admin'].includes(user?.role)
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({ warehouses: [], products: [], companies: [], warehouseStocks: [] })
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState({})
  const [lowStockAlerts, setLowStockAlerts] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState('')
  const [syncing, setSyncing] = useState(false)

  // Filters
  const [search, setSearch] = useState('')
  const [warehouseFilter, setWarehouseFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [alertFilter, setAlertFilter] = useState('all')
  const [sortBy, setSortBy] = useState('name')
  const [sortOrder, setSortOrder] = useState('asc')

  // Modals
  const [entryModal, setEntryModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [whModal, setWhModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [trModal, setTrModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [rxModal, setRxModal] = useState({ open: false, transfer: null, items: [], saving: false, err: '' })
  const [adjModal, setAdjModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [detailItem, setDetailItem] = useState(null)
  const [reportState, setReportState] = useState({ open: false, report: null })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookups = useCallback(async () => {
    try {
      const res = await inventoryService.getLookups()
      setLookups(res.data?.data || { warehouses: [], products: [], companies: [], warehouseStocks: [] })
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
          warehouseId: warehouseFilter,
          status: statusFilter,
          alertStatus: alertFilter,
          sortBy,
          sortOrder,
        }
        const fetcher = {
          stock: inventoryService.getStock,
          warehouses: inventoryService.getWarehouses,
          transfers: inventoryService.getTransfers,
          adjustments: inventoryService.getAdjustments,
          movements: inventoryService.getMovements,
        }[activeTab]

        const res = await fetcher(params)
        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setSummary(d.summary || {})
        if (activeTab === 'stock') setLowStockAlerts(d.lowStockAlerts || [])
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load inventory records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, search, warehouseFilter, statusFilter, alertFilter, sortBy, sortOrder]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setSearch('')
    setStatusFilter('all')
    setAlertFilter('all')
    setError('')
  }

  const handleSync = async () => {
    setSyncing(true)
    setError('')
    try {
      const res = await inventoryService.syncModuleInventory()
      setSuccess(res.data?.message || 'Inventory synced with Sales & Purchase.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  const openPrimaryCreate = () => {
    loadLookups()
    const defaultWh = lookups.warehouses?.find((w) => w.isDefault)?._id || lookups.warehouses?.[0]?._id || ''
    if (activeTab === 'stock' || activeTab === 'movements') {
      setEntryModal({
        open: true,
        form: {
          product: '',
          warehouse: defaultWh,
          movementType: 'inward',
          quantity: '',
          unitCost: '',
          minStockLevel: 10,
          maxStockLevel: 500,
          binLocation: '',
          notes: '',
        },
        errors: {},
        saving: false,
        err: '',
      })
    } else if (activeTab === 'warehouses') {
      setWhModal({
        open: true,
        editing: null,
        form: { code: '', name: '', type: 'branch', contactPerson: '', phone: '', email: '', address: {}, company: '', isDefault: false, isActive: true },
        errors: {},
        saving: false,
        err: '',
      })
    } else if (activeTab === 'transfers') {
      const secondWh = lookups.warehouses?.find((w) => w._id !== defaultWh)?._id || ''
      setTrModal({
        open: true,
        editing: null,
        form: {
          fromWarehouse: defaultWh,
          toWarehouse: secondWh,
          transferDate: new Date().toISOString().slice(0, 10),
          status: 'Pending',
          items: [{ product: '', quantity: 1, notes: '' }],
          vehicleNumber: '',
          notes: '',
        },
        errors: {},
        saving: false,
        err: '',
      })
    } else if (activeTab === 'adjustments') {
      setAdjModal({
        open: true,
        editing: null,
        form: {
          warehouse: defaultWh,
          adjustmentDate: new Date().toISOString().slice(0, 10),
          adjustmentType: 'increase',
          reason: 'Stock Correction',
          allowNegative: false,
          postImmediately: canApprove,
          items: [{ product: '', quantity: 1, markDamaged: false }],
          notes: '',
        },
        errors: {},
        saving: false,
        err: '',
      })
    }
  }

  /* ── Submit Handlers ──────────────────────────────────────────────────────── */

  const submitStockEntry = async (e) => {
    e.preventDefault()
    const f = entryModal.form
    const errs = {}
    if (!f.product) errs.product = 'Select product'
    if (!f.warehouse) errs.warehouse = 'Select warehouse'
    if (!f.quantity || Number(f.quantity) <= 0) errs.quantity = 'Enter qty > 0'
    if (Object.keys(errs).length) return setEntryModal((m) => ({ ...m, errors: errs }))

    setEntryModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const res = await inventoryService.createStockEntry({
        ...f,
        quantity: Number(f.quantity),
        unitCost: f.unitCost !== '' ? Number(f.unitCost) : undefined,
        minStockLevel: f.minStockLevel !== '' ? Number(f.minStockLevel) : undefined,
        maxStockLevel: f.maxStockLevel !== '' ? Number(f.maxStockLevel) : undefined,
      })
      setEntryModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(res.data?.message || 'Stock entry recorded.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setEntryModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to record stock.' }))
    }
  }

  const submitWarehouse = async (e) => {
    e.preventDefault()
    const f = whModal.form
    const errs = {}
    if (!(f.code || '').trim()) errs.code = 'Warehouse code is required'
    if (!(f.name || '').trim()) errs.name = 'Warehouse name is required'
    if (Object.keys(errs).length) return setWhModal((m) => ({ ...m, errors: errs }))

    setWhModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = { ...f, company: f.company || undefined }
      if (whModal.editing) await inventoryService.updateWarehouse(whModal.editing._id, payload)
      else await inventoryService.createWarehouse(payload)
      setWhModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(whModal.editing ? 'Warehouse updated.' : 'Warehouse created.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setWhModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to save warehouse.' }))
    }
  }

  const submitTransfer = async (e) => {
    e.preventDefault()
    const f = trModal.form
    const errs = {}
    if (!f.fromWarehouse) errs.fromWarehouse = 'Select source warehouse'
    if (!f.toWarehouse) errs.toWarehouse = 'Select destination warehouse'
    if (f.fromWarehouse && f.toWarehouse && f.fromWarehouse === f.toWarehouse) {
      errs.toWarehouse = 'Source & destination must differ'
    }
    const cleanItems = (f.items || []).filter((i) => i.product && Number(i.quantity) > 0)
    if (cleanItems.length === 0) errs.items = 'Add at least one valid product & quantity'
    if (Object.keys(errs).length) return setTrModal((m) => ({ ...m, errors: errs }))

    setTrModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = {
        ...f,
        items: cleanItems.map((i) => ({ product: i.product, quantity: Number(i.quantity), notes: i.notes || '' })),
      }
      if (trModal.editing) await inventoryService.updateTransfer(trModal.editing._id, payload)
      else await inventoryService.createTransfer(payload)
      setTrModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(trModal.editing ? 'Transfer updated.' : 'Stock transfer created.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setTrModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to save transfer.' }))
    }
  }

  const openReceiveTransfer = (tr) => {
    const items = (tr.items || [])
      .map((it) => {
        const pendingQty = Math.max(0, Number(it.quantity) - Number(it.receivedQuantity || 0))
        return {
          itemId: it._id,
          product: it.product,
          productName: it.productName,
          orderedQty: it.quantity,
          receivedQty: it.receivedQuantity || 0,
          pendingQty,
          quantity: pendingQty,
        }
      })
      .filter((x) => x.pendingQty > 0)
    setRxModal({ open: true, transfer: tr, items, saving: false, err: '' })
  }

  const submitReceiveTransfer = async (e) => {
    e.preventDefault()
    const recvItems = rxModal.items.filter((i) => Number(i.quantity) > 0)
    if (recvItems.length === 0) return setRxModal((m) => ({ ...m, err: 'Enter at least one quantity > 0' }))

    setRxModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const res = await inventoryService.receiveTransfer(rxModal.transfer._id, {
        items: recvItems.map((i) => ({ itemId: i.itemId, product: i.product, quantity: Number(i.quantity) })),
      })
      setRxModal({ open: false, transfer: null, items: [], saving: false, err: '' })
      setSuccess(res.data?.message || 'Transfer receipt confirmed.')
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setRxModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to receive transfer.' }))
    }
  }

  const submitAdjustment = async (e) => {
    e.preventDefault()
    const f = adjModal.form
    const errs = {}
    if (!f.warehouse) errs.warehouse = 'Select warehouse'
    const cleanItems = (f.items || []).filter((i) => i.product && Number(i.quantity) > 0)
    if (cleanItems.length === 0) errs.items = 'Add at least one product with qty > 0'
    if (Object.keys(errs).length) return setAdjModal((m) => ({ ...m, errors: errs }))

    setAdjModal((m) => ({ ...m, saving: true, err: '' }))
    try {
      const payload = {
        ...f,
        items: cleanItems.map((i) => ({
          product: i.product,
          quantity: Number(i.quantity),
          markDamaged: Boolean(i.markDamaged || f.adjustmentType === 'damage_writeoff'),
          lineNotes: i.lineNotes || '',
        })),
      }
      if (adjModal.editing) await inventoryService.updateAdjustment(adjModal.editing._id, payload)
      else await inventoryService.createAdjustment(payload)
      setAdjModal((m) => ({ ...m, open: false, saving: false }))
      setSuccess(adjModal.editing ? 'Adjustment updated.' : 'Stock adjustment recorded.')
      fetchRecords(1)
      loadLookups()
    } catch (err) {
      setAdjModal((m) => ({ ...m, saving: false, err: err?.response?.data?.message || 'Failed to save adjustment.' }))
    }
  }

  const runRowAction = async (id, fn) => {
    setBusyId(id)
    setError('')
    try {
      const res = await fn()
      setSuccess(res.data?.message || 'Action completed.')
      fetchRecords(pagination.page)
      loadLookups()
    } catch (err) {
      setError(err?.response?.data?.message || 'Operation failed.')
    } finally {
      setBusyId('')
    }
  }

  const openStockValuationReport = () => {
    const rows = records.map((r) => [
      r.sku,
      r.name,
      `${r.openingQty} ${r.unit}`,
      `+${r.incomingQty}`,
      `-${r.outgoingQty}`,
      `${r.availableQty} ${r.unit}`,
      `${r.reservedQty} / ${r.damagedQty}`,
      formatINR(r.valuationCost),
      alertBadge(r.alertStatus).label,
    ])
    setReportState({
      open: true,
      report: {
        filename: 'Stock_Valuation_Report',
        title: 'Inventory Stock & Valuation Report',
        subtitle: `Total SKUs: ${summary.totalSkus || records.length} · Available Units: ${summary.totalUnits || 0} · Cost Valuation: ${formatINR(summary.totalValuationCost)}`,
        headers: ['SKU', 'Product', 'Opening', 'Inward', 'Outward', 'Closing Avail.', 'Resv / Dmg', 'Valuation (Cost)', 'Status'],
        rows,
        footerRow: ['Total', `${records.length} Item(s)`, '', '', '', `${summary.totalUnits || 0}`, '', formatINR(summary.totalValuationCost), ''],
      },
    })
  }

  const openWarehouseReport = async (wh) => {
    try {
      const res = await inventoryService.getWarehouseStockReport(wh._id)
      const d = res.data?.data || {}
      setReportState({
        open: true,
        report: {
          filename: `Warehouse_${wh.code}_Stock`,
          title: `Warehouse Stock Report — ${wh.code} (${wh.name})`,
          subtitle: `SKUs: ${d.summary?.totalSkus || 0} · Units: ${d.summary?.totalUnits || 0} · Valuation: ${formatINR(d.summary?.totalValuation)}`,
          headers: ['SKU', 'Product', 'Bin', 'Available', 'Reserved', 'Damaged', 'Min Level', 'Valuation'],
          rows: (d.items || []).map((it) => [
            it.sku,
            it.productName,
            it.binLocation || '—',
            `${it.availableQty} ${it.unit}`,
            it.reservedQty,
            it.damagedQty,
            it.minStockLevel,
            formatINR(it.valuationCost),
          ]),
          footerRow: ['Total', '', '', `${d.summary?.totalUnits || 0}`, '', '', '', formatINR(d.summary?.totalValuation)],
        },
      })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to generate warehouse report.')
    }
  }

  const kpis = useMemo(() => {
    if (activeTab === 'stock') {
      return [
        { label: 'Active SKUs', val: summary.totalSkus || 0 },
        { label: 'Available Units', val: summary.totalUnits || 0 },
        { label: 'Low / Out Alerts', val: `${summary.lowStockCount || 0} Low · ${summary.outOfStockCount || 0} Out` },
        { label: 'Stock Valuation (Cost)', val: formatINR(summary.totalValuationCost || 0) },
      ]
    }
    if (activeTab === 'warehouses') {
      return [
        { label: 'Total Warehouses', val: pagination.total || records.length },
        { label: 'Active Facilities', val: records.filter((w) => w.isActive !== false).length },
        { label: 'Total Stored Units', val: records.reduce((s, w) => s + Number(w.stockStats?.totalQty || 0), 0) },
      ]
    }
    if (activeTab === 'transfers') {
      return [
        { label: 'Total Transfers', val: summary.total || 0 },
        { label: 'Active / In Transit', val: summary.inTransitCount || 0 },
        { label: 'Units Moved', val: summary.totalTransferQty || 0 },
      ]
    }
    if (activeTab === 'adjustments') {
      return [
        { label: 'Total Adjustments', val: summary.total || 0 },
        { label: 'Pending Approval', val: summary.pendingCount || 0 },
        { label: 'Posted Adjustment Value', val: formatINR(summary.postedValue || 0) },
      ]
    }
    return [
      { label: 'Total Movement Logs', val: pagination.total || 0 },
      { label: 'Page Inward Entries', val: records.filter((m) => m.movementType === 'inward').length },
      { label: 'Page Outward Entries', val: records.filter((m) => m.movementType === 'outward').length },
    ]
  }, [activeTab, summary, pagination.total, records])

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-5 animate-fade-in pb-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
              Inventory & Multi-Warehouse Control
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Stock Tracking → Multi-Warehouse → Inter-Warehouse Transfers → Adjustments & Valuation
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canApprove && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync GRN & Sales
              </button>
            )}
            {activeTab === 'stock' && (
              <button
                type="button"
                onClick={openStockValuationReport}
                className="btn-secondary py-2 px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" /> Stock Report
              </button>
            )}
            <button
              type="button"
              onClick={openPrimaryCreate}
              className="btn-primary py-2 px-4 text-xs sm:text-sm whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {activeTab === 'warehouses'
                ? 'New Warehouse'
                : activeTab === 'transfers'
                ? 'New Transfer'
                : activeTab === 'adjustments'
                ? 'New Adjustment'
                : 'Stock Entry'}
            </button>
          </div>
        </div>

        {/* Scrollable Tabs */}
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

        {/* Low Stock Alert Strip on Stock Tab */}
        {activeTab === 'stock' && lowStockAlerts.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>Stock Alert:</strong> {lowStockAlerts.slice(0, 3).map((a) => `${a.name} (${a.availableQty}/${a.minStockLevel})`).join(', ')}
                {lowStockAlerts.length > 3 ? ` +${lowStockAlerts.length - 3} more` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAlertFilter('low_stock')}
              className="text-xs font-semibold text-amber-800 underline"
            >
              Filter Low Stock
            </button>
          </div>
        )}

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

        {/* Search & Filters */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
            <div className="relative lg:col-span-2 min-w-0">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, product, warehouse, doc #..."
                className="input-field py-2 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            {activeTab !== 'warehouses' && (
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="input-field py-2 px-2.5 text-xs sm:text-sm"
              >
                <option value="all">All Warehouses</option>
                {(lookups.warehouses || []).map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'stock' && (
              <>
                <select
                  value={alertFilter}
                  onChange={(e) => setAlertFilter(e.target.value)}
                  className="input-field py-2 px-2.5 text-xs sm:text-sm"
                >
                  <option value="all">All Stock Alerts</option>
                  <option value="healthy">Healthy Stock</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="out_of_stock">Out of Stock</option>
                  <option value="overstock">Overstock</option>
                </select>
                <select
                  value={`${sortBy}:${sortOrder}`}
                  onChange={(e) => {
                    const [sb, so] = e.target.value.split(':')
                    setSortBy(sb)
                    setSortOrder(so)
                  }}
                  className="input-field py-2 px-2.5 text-xs sm:text-sm"
                >
                  <option value="name:asc">Name A → Z</option>
                  <option value="stock:desc">Stock High → Low</option>
                  <option value="stock:asc">Stock Low → High</option>
                  <option value="valuation:desc">Valuation High → Low</option>
                </select>
              </>
            )}

            {activeTab === 'transfers' && (
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                <option value="all">All Status</option>
                {['Draft', 'Pending', 'Approved', 'In Transit', 'Partially Received', 'Received', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            )}

            {activeTab === 'adjustments' && (
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 px-2.5 text-xs sm:text-sm">
                <option value="all">All Status</option>
                {['Draft', 'Pending Approval', 'Approved', 'Posted', 'Rejected'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="p-10 flex justify-center"><LoadingSpinner /></div>
          ) : records.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">No records found</p>
              <p className="text-xs text-slate-500">Adjust filters or create a new entry using the button above.</p>
            </div>
          ) : activeTab === 'stock' ? (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {records.map((r) => {
                  const ab = alertBadge(r.alertStatus)
                  return (
                    <div key={r._id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{r.name}</p>
                          <p className="text-xs text-slate-500">{r.sku} · {r.category}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ab.cls}`}>{ab.label}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-700">
                        <span>Avail: <strong>{r.availableQty} {r.unit}</strong> (Min {r.minStockLevel})</span>
                        <span className="font-bold text-navy-900 tabular-nums">{formatINR(r.valuationCost)}</span>
                      </div>
                      <div className="flex justify-end">
                        <button type="button" onClick={() => setDetailItem(r)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">SKU / Product</th>
                      <th className="py-3 px-4 text-right">Opening</th>
                      <th className="py-3 px-4 text-right">In / Out</th>
                      <th className="py-3 px-4 text-right">Available</th>
                      <th className="py-3 px-4 text-right">Resv / Dmg</th>
                      <th className="py-3 px-4 text-right">Min / Max</th>
                      <th className="py-3 px-4 text-right">Valuation</th>
                      <th className="py-3 px-4">Alert</th>
                      <th className="py-3 px-4 text-right">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {records.map((r) => {
                      const ab = alertBadge(r.alertStatus)
                      return (
                        <tr key={r._id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{r.name}</p>
                            <p className="text-[11px] text-slate-500">{r.sku} · {r.category}</p>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums text-slate-600">{r.openingQty} {r.unit}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-xs">
                            <span className="text-emerald-700">+{r.incomingQty}</span> / <span className="text-amber-700">-{r.outgoingQty}</span>
                          </td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{r.availableQty} {r.unit}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-600">{r.reservedQty} / {r.damagedQty}</td>
                          <td className="py-3 px-4 text-right tabular-nums text-xs text-slate-500">{r.minStockLevel} / {r.maxStockLevel}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900">{formatINR(r.valuationCost)}</td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ab.cls}`}>{ab.label}</span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button type="button" onClick={() => setDetailItem(r)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100">
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : activeTab === 'warehouses' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Code / Warehouse</th>
                    <th className="py-3 px-4">Contact / Location</th>
                    <th className="py-3 px-4 text-right">SKUs</th>
                    <th className="py-3 px-4 text-right">Units</th>
                    <th className="py-3 px-4 text-right">Valuation</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((w) => (
                    <tr key={w._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{w.name}</p>
                        <p className="text-[11px] text-slate-500">{w.code} · {w.type} {w.isDefault ? '· Default' : ''}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <p>{w.contactPerson || '—'} {w.phone ? `· ${w.phone}` : ''}</p>
                        <p className="text-[11px] text-slate-400">{[w.address?.city, w.address?.state].filter(Boolean).join(', ') || 'No address'}</p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{w.stockStats?.skuCount || 0}</td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900">{w.stockStats?.totalQty || 0}</td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatINR(w.stockStats?.valuation || 0)}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${w.isActive !== false ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                          {w.isActive !== false ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={() => openWarehouseReport(w)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100" title="Warehouse Stock Report">
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => setWhModal({ open: true, editing: w, form: { ...w, company: w.company?._id || w.company || '' }, errors: {}, saving: false, err: '' })}
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                              title="Edit"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && !w.isDefault && (
                            <button
                              type="button"
                              disabled={busyId === w._id}
                              onClick={() => runRowAction(w._id, () => inventoryService.deleteWarehouse(w._id))}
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
          ) : activeTab === 'transfers' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Transfer #</th>
                    <th className="py-3 px-4">Route (From → To)</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Qty / Value</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Workflow & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((t) => (
                    <tr key={t._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{t.transferNumber}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <strong>{t.fromWarehouseName}</strong> → <strong>{t.toWarehouseName}</strong>
                        <p className="text-[11px] text-slate-500">{t.items?.length || 0} item(s)</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(t.transferDate)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <p className="font-bold text-navy-900">{t.totalQuantity} units</p>
                        <p className="text-[11px] text-slate-500">{formatINR(t.totalValue)}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${workflowBadgeClass(t.status)}`}>
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {['Draft', 'Pending'].includes(t.status) && canApprove && (
                            <button
                              type="button"
                              disabled={busyId === t._id}
                              onClick={() => runRowAction(t._id, () => inventoryService.updateTransferStatus(t._id, { status: 'Approved' }))}
                              className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                          )}
                          {t.status === 'Approved' && canApprove && (
                            <button
                              type="button"
                              disabled={busyId === t._id}
                              onClick={() => runRowAction(t._id, () => inventoryService.updateTransferStatus(t._id, { status: 'In Transit' }))}
                              className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Truck className="h-3 w-3" /> Dispatch
                            </button>
                          )}
                          {['Approved', 'In Transit', 'Partially Received'].includes(t.status) && (
                            <button
                              type="button"
                              onClick={() => openReceiveTransfer(t)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <PackageCheck className="h-3 w-3" /> Receive
                            </button>
                          )}
                          {['Draft', 'Pending'].includes(t.status) && (
                            <button
                              type="button"
                              onClick={() =>
                                setTrModal({
                                  open: true,
                                  editing: t,
                                  form: {
                                    ...t,
                                    fromWarehouse: t.fromWarehouse?._id || t.fromWarehouse,
                                    toWarehouse: t.toWarehouse?._id || t.toWarehouse,
                                    transferDate: toDateInput(t.transferDate),
                                    items: (t.items || []).map((i) => ({ product: i.product, quantity: i.quantity, notes: i.notes })),
                                  },
                                  errors: {},
                                  saving: false,
                                  err: '',
                                })
                              }
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && ['Draft', 'Pending', 'Cancelled'].includes(t.status) && (
                            <button
                              type="button"
                              disabled={busyId === t._id}
                              onClick={() => runRowAction(t._id, () => inventoryService.deleteTransfer(t._id))}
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
          ) : activeTab === 'adjustments' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Adjustment #</th>
                    <th className="py-3 px-4">Warehouse / Type</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4 text-right">Qty / Value</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((a) => (
                    <tr key={a._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{a.adjustmentNumber}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(a.adjustmentDate)}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="font-semibold text-slate-900">{a.warehouseName}</p>
                        <p className="text-[11px] text-slate-500 capitalize">{a.adjustmentType?.replace('_', ' ')}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{a.reason}</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <p className="font-bold text-navy-900">{a.totalQuantity} units</p>
                        <p className="text-[11px] text-slate-500">{formatINR(a.totalValue)}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${workflowBadgeClass(a.status)}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {['Draft', 'Pending Approval'].includes(a.status) && canApprove && (
                            <button
                              type="button"
                              disabled={busyId === a._id}
                              onClick={() => runRowAction(a._id, () => inventoryService.approveAdjustment(a._id, { postImmediately: true }))}
                              className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve & Post
                            </button>
                          )}
                          {a.status === 'Approved' && canApprove && (
                            <button
                              type="button"
                              disabled={busyId === a._id}
                              onClick={() => runRowAction(a._id, () => inventoryService.postAdjustment(a._id))}
                              className="px-2.5 py-1 rounded-lg bg-navy-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Post Stock
                            </button>
                          )}
                          {['Draft', 'Pending Approval'].includes(a.status) && canApprove && (
                            <button
                              type="button"
                              disabled={busyId === a._id}
                              onClick={() => runRowAction(a._id, () => inventoryService.rejectAdjustment(a._id, { reason: 'Rejected' }))}
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100"
                              title="Reject"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {['Draft', 'Pending Approval'].includes(a.status) && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdjModal({
                                  open: true,
                                  editing: a,
                                  form: {
                                    ...a,
                                    warehouse: a.warehouse?._id || a.warehouse,
                                    adjustmentDate: toDateInput(a.adjustmentDate),
                                    items: (a.items || []).map((i) => ({ product: i.product, quantity: i.quantity, markDamaged: i.markDamaged })),
                                  },
                                  errors: {},
                                  saving: false,
                                  err: '',
                                })
                              }
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {isAdmin && !a.stockPosted && (
                            <button
                              type="button"
                              disabled={busyId === a._id}
                              onClick={() => runRowAction(a._id, () => inventoryService.deleteAdjustment(a._id))}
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
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Voucher / Type</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {records.map((m) => (
                    <tr key={m._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">{formatDate(m.date)}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{m.productName}</p>
                        <p className="text-[11px] text-slate-500">{m.sku}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="font-medium text-slate-800">{m.voucherNumber || '—'}</p>
                        <p className="text-[11px] text-slate-500">{m.voucherType}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {m.location || 'Main Warehouse'}
                        {(m.fromLocation || m.toLocation) && (
                          <p className="text-[11px] text-slate-400">{m.fromLocation} → {m.toLocation}</p>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-right font-bold tabular-nums ${m.movementType === 'inward' ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {m.movementType === 'inward' ? '+' : '-'}{m.quantity} {m.unit}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-800">{formatINR(m.totalValue)}</td>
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
      </div>

      {/* Modals */}
      <StockEntryModal
        open={entryModal.open}
        form={entryModal.form}
        setForm={(fn) => setEntryModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={entryModal.errors}
        serverError={entryModal.err}
        onClearError={() => setEntryModal((m) => ({ ...m, err: '' }))}
        saving={entryModal.saving}
        lookups={lookups}
        onSubmit={submitStockEntry}
        onClose={() => setEntryModal((m) => ({ ...m, open: false }))}
      />

      <WarehouseModal
        open={whModal.open}
        isEditing={Boolean(whModal.editing)}
        form={whModal.form}
        setForm={(fn) => setWhModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={whModal.errors}
        serverError={whModal.err}
        onClearError={() => setWhModal((m) => ({ ...m, err: '' }))}
        saving={whModal.saving}
        companies={lookups.companies}
        onSubmit={submitWarehouse}
        onClose={() => setWhModal((m) => ({ ...m, open: false }))}
      />

      <TransferModal
        open={trModal.open}
        isEditing={Boolean(trModal.editing)}
        form={trModal.form}
        setForm={(fn) => setTrModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={trModal.errors}
        serverError={trModal.err}
        onClearError={() => setTrModal((m) => ({ ...m, err: '' }))}
        saving={trModal.saving}
        lookups={lookups}
        canApprove={canApprove}
        onSubmit={submitTransfer}
        onClose={() => setTrModal((m) => ({ ...m, open: false }))}
      />

      <TransferReceiveModal
        open={rxModal.open}
        transfer={rxModal.transfer}
        items={rxModal.items}
        setItems={(fn) => setRxModal((m) => ({ ...m, items: typeof fn === 'function' ? fn(m.items) : fn }))}
        saving={rxModal.saving}
        error={rxModal.err}
        onClearError={() => setRxModal((m) => ({ ...m, err: '' }))}
        onSubmit={submitReceiveTransfer}
        onClose={() => setRxModal({ open: false, transfer: null, items: [], saving: false, err: '' })}
      />

      <AdjustmentModal
        open={adjModal.open}
        isEditing={Boolean(adjModal.editing)}
        form={adjModal.form}
        setForm={(fn) => setAdjModal((m) => ({ ...m, form: typeof fn === 'function' ? fn(m.form) : fn }))}
        errors={adjModal.errors}
        serverError={adjModal.err}
        onClearError={() => setAdjModal((m) => ({ ...m, err: '' }))}
        saving={adjModal.saving}
        lookups={lookups}
        canApprove={canApprove}
        onSubmit={submitAdjustment}
        onClose={() => setAdjModal((m) => ({ ...m, open: false }))}
      />

      <InventoryDetailModal open={Boolean(detailItem)} item={detailItem} onClose={() => setDetailItem(null)} />
      <InventoryPrintReportModal
        open={reportState.open}
        report={reportState.report}
        onClose={() => setReportState({ open: false, report: null })}
      />
    </DashboardLayout>
  )
}

export default InventoryPage

