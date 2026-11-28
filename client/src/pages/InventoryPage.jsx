import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Boxes,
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
  Send,
  Package,
  ArrowRightLeft,
  SlidersHorizontal,
  PieChart,
  BarChart3,
  Layers,
  ArrowDown,
  ArrowUp,
  Warehouse,
  FileSpreadsheet,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import inventoryService from '../services/inventoryService'
import productService from '../services/productService'
import companyService from '../services/companyService'

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const WAREHOUSES = [
  'Main Warehouse',
  'Retail Store / Showroom',
  'Godown A (Bulk Storage)',
  'Godown B (Transit Facility)',
  'Defective & Quarantine Bay',
]

const ADJUSTMENT_REASONS = [
  { value: 'physical_count_discrepancy', label: 'Physical Count Discrepancy' },
  { value: 'damaged_goods', label: 'Damaged Goods / Transit Breakage' },
  { value: 'expired_goods', label: 'Expired / Obsolete Material' },
  { value: 'theft_or_shrinkage', label: 'Stock Shrinkage / Theft Loss' },
  { value: 'quality_rejection', label: 'Quality Audit Rejection' },
  { value: 'sample_distribution', label: 'Marketing Sample Distribution' },
  { value: 'internal_consumption', label: 'Internal Business Consumption' },
  { value: 'opening_correction', label: 'Opening Balance Correction' },
  { value: 'other', label: 'Other Operational Adjustment' },
]

const InventoryPage = () => {
  // Navigation tabs: 'stock' | 'movements' | 'adjustments' | 'transfers' | 'valuation'
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const validTabs = useMemo(() => ['stock', 'movements', 'adjustments', 'transfers', 'valuation'], [])
  const initialTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'stock'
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
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const [overview, setOverview] = useState(null)
  const [items, setItems] = useState([])
  const [movements, setMovements] = useState([])
  const [adjustments, setAdjustments] = useState([])
  const [transfers, setTransfers] = useState([])
  const [valuationData, setValuationData] = useState(null)
  const [company, setCompany] = useState(null)

  // Catalog for pickers
  const [productsCatalog, setProductsCatalog] = useState([])

  // Available products for dropdown pickers (merges productsCatalog and items)
  const availableProducts = useMemo(() => {
    if (productsCatalog && productsCatalog.length > 0) return productsCatalog
    if (items && items.length > 0) return items
    return []
  }, [productsCatalog, items])

  // Filters
  const [stockSearch, setStockSearch] = useState('')
  const [stockCategory, setStockCategory] = useState('all')
  const [stockStatus, setStockStatus] = useState('all')

  const [movementSearch, setMovementSearch] = useState('')
  const [movementType, setMovementType] = useState('all')
  const [movementVoucherType, setMovementVoucherType] = useState('all')

  // Modals
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false)
  const [transferModalOpen, setTransferModalOpen] = useState(false)
  const [openingStockModalOpen, setOpeningStockModalOpen] = useState(false)
  const [viewDocModalOpen, setViewDocModalOpen] = useState(false)
  const [activeDoc, setActiveDoc] = useState(null)
  const [saving, setSaving] = useState(false)

  // Forms
  const [adjustmentForm, setAdjustmentForm] = useState({
    adjustmentDate: new Date().toISOString().split('T')[0],
    reason: 'physical_count_discrepancy',
    location: 'Main Warehouse',
    items: [
      {
        product: '',
        productName: '',
        sku: '',
        unit: 'pcs',
        bookStock: 0,
        adjustedQuantity: 0,
        finalStock: 0,
        rate: 0,
        totalValue: 0,
      },
    ],
    notes: '',
  })

  const [transferForm, setTransferForm] = useState({
    transferDate: new Date().toISOString().split('T')[0],
    fromLocation: 'Main Warehouse',
    toLocation: 'Retail Store / Showroom',
    driverName: '',
    vehicleNumber: '',
    items: [
      {
        product: '',
        productName: '',
        sku: '',
        unit: 'pcs',
        availableStock: 0,
        quantity: 1,
        rate: 0,
        totalValue: 0,
      },
    ],
    notes: '',
  })

  const [openingStockForm, setOpeningStockForm] = useState({
    productId: '',
    productName: '',
    unit: 'pcs',
    currentStock: 0,
    openingStock: 0,
    openingStockRate: 0,
    notes: '',
  })

  // Load All Inventory Data
  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setError(null)

      const [overviewRes, itemsRes, movementsRes, adjustmentsRes, transfersRes, valRes, compRes, prodRes] =
        await Promise.allSettled([
          inventoryService.getInventoryOverview(),
          inventoryService.getInventoryItems(),
          inventoryService.getStockMovements(),
          inventoryService.getStockAdjustments(),
          inventoryService.getStockTransfers(),
          inventoryService.getValuationReport(),
          companyService.getCompany ? companyService.getCompany() : (companyService.getCompanyProfile ? companyService.getCompanyProfile() : Promise.resolve({ data: { data: null } })),
          productService.getProducts ? productService.getProducts() : Promise.resolve({ data: { data: [] } }),
        ])

      let anySuccess = false
      if (overviewRes.status === 'fulfilled' && overviewRes.value.data?.success) {
        setOverview(overviewRes.value.data.data)
        anySuccess = true
      }
      let loadedItems = []
      if (itemsRes.status === 'fulfilled' && (itemsRes.value.data?.success || Array.isArray(itemsRes.value.data?.data))) {
        loadedItems = itemsRes.value.data.data || []
        setItems(loadedItems)
        anySuccess = true
      }
      if (movementsRes.status === 'fulfilled' && movementsRes.value.data?.success) {
        setMovements(movementsRes.value.data.data)
        anySuccess = true
      }
      if (adjustmentsRes.status === 'fulfilled' && adjustmentsRes.value.data?.success) {
        setAdjustments(adjustmentsRes.value.data.data)
        anySuccess = true
      }
      if (transfersRes.status === 'fulfilled' && transfersRes.value.data?.success) {
        setTransfers(transfersRes.value.data.data)
        anySuccess = true
      }
      if (valRes.status === 'fulfilled' && valRes.value.data?.success) {
        setValuationData(valRes.value.data.data)
        anySuccess = true
      }
      if (compRes.status === 'fulfilled' && compRes.value.data?.data) {
        setCompany(compRes.value.data.data)
      }

      let catalogList = []
      if (prodRes.status === 'fulfilled') {
        const rawList = Array.isArray(prodRes.value.data?.data)
          ? prodRes.value.data.data
          : Array.isArray(prodRes.value.data)
            ? prodRes.value.data
            : []
        catalogList = rawList.filter((p) => p.type !== 'service' && p.trackStock !== false)
      }
      if (catalogList.length === 0 && loadedItems.length > 0) {
        catalogList = loadedItems
      }
      setProductsCatalog(catalogList)

      if (!anySuccess && overviewRes.status === 'rejected' && itemsRes.status === 'rejected') {
        setError('Failed to fetch inventory information. Please check your backend connection.')
      }
    } catch (err) {
      console.error('Error loading inventory data:', err)
      setError('Failed to fetch inventory information. Please check your connection.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Filtered Stock Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (stockCategory !== 'all' && item.category !== stockCategory) return false
      if (stockStatus !== 'all' && item.stockStatus !== stockStatus) return false
      if (stockSearch.trim()) {
        const q = stockSearch.toLowerCase()
        const matchName = item.name?.toLowerCase().includes(q)
        const matchSku = item.sku?.toLowerCase().includes(q)
        const matchBarcode = item.barcode?.toLowerCase().includes(q)
        const matchHsn = item.hsnSac?.toLowerCase().includes(q)
        if (!matchName && !matchSku && !matchBarcode && !matchHsn) return false
      }
      return true
    })
  }, [items, stockCategory, stockStatus, stockSearch])

  // Filtered Stock Movements
  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      if (movementType !== 'all' && m.movementType !== movementType) return false
      if (movementVoucherType !== 'all' && m.voucherType !== movementVoucherType) return false
      if (movementSearch.trim()) {
        const q = movementSearch.toLowerCase()
        const matchName = m.productName?.toLowerCase().includes(q)
        const matchSku = m.sku?.toLowerCase().includes(q)
        const matchVoucher = m.voucherNumber?.toLowerCase().includes(q)
        const matchLoc = m.location?.toLowerCase().includes(q)
        if (!matchName && !matchSku && !matchVoucher && !matchLoc) return false
      }
      return true
    })
  }, [movements, movementType, movementVoucherType, movementSearch])

  // Unique categories
  const categories = useMemo(() => {
    const set = new Set(items.map((i) => i.category || 'General'))
    return Array.from(set).sort()
  }, [items])

  // ══════════════════════════════════════════════════════════════════
  // HANDLERS FOR ADJUSTMENTS
  // ══════════════════════════════════════════════════════════════════
  const handleOpenAdjustment = (preselectedProduct = null) => {
    let initialItems = [
      {
        product: '',
        productName: '',
        sku: '',
        unit: 'pcs',
        bookStock: 0,
        adjustedQuantity: 0,
        finalStock: 0,
        rate: 0,
        totalValue: 0,
      },
    ]

    const sel = preselectedProduct || (availableProducts.length > 0 ? availableProducts[0] : null)
    if (sel) {
      initialItems = [
        {
          product: sel._id,
          productName: sel.name,
          sku: sel.sku || '',
          unit: sel.unit || 'pcs',
          bookStock: sel.currentStock || 0,
          adjustedQuantity: 0,
          finalStock: sel.currentStock || 0,
          rate: sel.buyingPrice || sel.openingStockRate || 0,
          totalValue: 0,
        },
      ]
    }

    setAdjustmentForm({
      adjustmentDate: new Date().toISOString().split('T')[0],
      reason: 'physical_count_discrepancy',
      location: 'Main Warehouse',
      items: initialItems,
      notes: '',
    })
    setAdjustmentModalOpen(true)
  }

  const handleAdjustmentProductChange = (idx, productId) => {
    const prod = availableProducts.find((p) => p._id === productId)
    if (!prod) return

    const newItems = [...adjustmentForm.items]
    const bookStock = prod.currentStock || 0
    const adjQty = newItems[idx].adjustedQuantity || 0
    const rate = prod.buyingPrice || prod.openingStockRate || 0

    newItems[idx] = {
      ...newItems[idx],
      product: prod._id,
      productName: prod.name,
      sku: prod.sku || '',
      unit: prod.unit || 'pcs',
      bookStock: bookStock,
      finalStock: bookStock + adjQty,
      rate: rate,
      totalValue: adjQty * rate,
    }
    setAdjustmentForm({ ...adjustmentForm, items: newItems })
  }

  const handleAdjustmentQtyChange = (idx, rawQty) => {
    const newItems = [...adjustmentForm.items]
    const adjQty = Number(rawQty) || 0
    const book = newItems[idx].bookStock || 0
    const rate = newItems[idx].rate || 0

    newItems[idx].adjustedQuantity = adjQty
    newItems[idx].finalStock = book + adjQty
    newItems[idx].totalValue = adjQty * rate
    setAdjustmentForm({ ...adjustmentForm, items: newItems })
  }

  const handleAdjustmentPhysicalCountChange = (idx, physicalCount) => {
    const newItems = [...adjustmentForm.items]
    const pCount = Number(physicalCount) || 0
    const book = newItems[idx].bookStock || 0
    const diff = pCount - book
    const rate = newItems[idx].rate || 0

    newItems[idx].adjustedQuantity = diff
    newItems[idx].finalStock = pCount
    newItems[idx].totalValue = diff * rate
    setAdjustmentForm({ ...adjustmentForm, items: newItems })
  }

  const handleAddAdjustmentItem = () => {
    setAdjustmentForm({
      ...adjustmentForm,
      items: [
        ...adjustmentForm.items,
        {
          product: '',
          productName: '',
          sku: '',
          unit: 'pcs',
          bookStock: 0,
          adjustedQuantity: 0,
          finalStock: 0,
          rate: 0,
          totalValue: 0,
        },
      ],
    })
  }

  const handleRemoveAdjustmentItem = (idx) => {
    if (adjustmentForm.items.length <= 1) return
    const newItems = adjustmentForm.items.filter((_, i) => i !== idx)
    setAdjustmentForm({ ...adjustmentForm, items: newItems })
  }

  const handleSubmitAdjustment = async (e) => {
    e.preventDefault()
    try {
      setSaving(true)
      const validItems = adjustmentForm.items.filter(
        (it) => it.product && it.adjustedQuantity !== 0
      )
      if (validItems.length === 0) {
        setError('Please select products and specify non-zero adjusted quantities.')
        setSaving(false)
        return
      }

      const res = await inventoryService.createStockAdjustment({
        ...adjustmentForm,
        items: validItems,
      })

      if (res.data?.success) {
        setSuccess(res.data.message || 'Stock adjustment recorded successfully!')
        setAdjustmentModalOpen(false)
        fetchData(true)
      }
    } catch (err) {
      console.error('Error saving adjustment:', err)
      setError(err.response?.data?.message || 'Failed to record stock adjustment')
    } finally {
      setSaving(false)
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // HANDLERS FOR TRANSFERS
  // ══════════════════════════════════════════════════════════════════
  const handleOpenTransfer = (preselectedProduct = null) => {
    let initialItems = [
      {
        product: '',
        productName: '',
        sku: '',
        unit: 'pcs',
        availableStock: 0,
        quantity: 1,
        rate: 0,
        totalValue: 0,
      },
    ]

    const sel = preselectedProduct || (availableProducts.length > 0 ? availableProducts[0] : null)
    if (sel) {
      initialItems = [
        {
          product: sel._id,
          productName: sel.name,
          sku: sel.sku || '',
          unit: sel.unit || 'pcs',
          availableStock: sel.currentStock || 0,
          quantity: 1,
          rate: sel.buyingPrice || 0,
          totalValue: sel.buyingPrice || 0,
        },
      ]
    }

    setTransferForm({
      transferDate: new Date().toISOString().split('T')[0],
      fromLocation: 'Main Warehouse',
      toLocation: 'Retail Store / Showroom',
      driverName: '',
      vehicleNumber: '',
      items: initialItems,
      notes: '',
    })
    setTransferModalOpen(true)
  }

  const handleTransferProductChange = (idx, productId) => {
    const prod = availableProducts.find((p) => p._id === productId)
    if (!prod) return

    const newItems = [...transferForm.items]
    const qty = newItems[idx].quantity || 1
    const rate = prod.buyingPrice || 0

    newItems[idx] = {
      ...newItems[idx],
      product: prod._id,
      productName: prod.name,
      sku: prod.sku || '',
      unit: prod.unit || 'pcs',
      availableStock: prod.currentStock || 0,
      quantity: qty,
      rate: rate,
      totalValue: qty * rate,
    }
    setTransferForm({ ...transferForm, items: newItems })
  }

  const handleTransferQtyChange = (idx, rawQty) => {
    const newItems = [...transferForm.items]
    const qty = Math.max(0.01, Number(rawQty) || 0)
    const rate = newItems[idx].rate || 0

    newItems[idx].quantity = qty
    newItems[idx].totalValue = qty * rate
    setTransferForm({ ...transferForm, items: newItems })
  }

  const handleAddTransferItem = () => {
    setTransferForm({
      ...transferForm,
      items: [
        ...transferForm.items,
        {
          product: '',
          productName: '',
          sku: '',
          unit: 'pcs',
          availableStock: 0,
          quantity: 1,
          rate: 0,
          totalValue: 0,
        },
      ],
    })
  }

  const handleRemoveTransferItem = (idx) => {
    if (transferForm.items.length <= 1) return
    const newItems = transferForm.items.filter((_, i) => i !== idx)
    setTransferForm({ ...transferForm, items: newItems })
  }

  const handleSubmitTransfer = async (e) => {
    e.preventDefault()
    try {
      setSaving(true)
      if (transferForm.fromLocation === transferForm.toLocation) {
        setError('Source and destination locations cannot be the same warehouse.')
        setSaving(false)
        return
      }

      const validItems = transferForm.items.filter((it) => it.product && it.quantity > 0)
      if (validItems.length === 0) {
        setError('Please select products and valid transfer quantities.')
        setSaving(false)
        return
      }

      const res = await inventoryService.createStockTransfer({
        ...transferForm,
        items: validItems,
      })

      if (res.data?.success) {
        setSuccess(res.data.message || 'Stock transfer recorded successfully!')
        setTransferModalOpen(false)
        fetchData(true)
      }
    } catch (err) {
      console.error('Error saving transfer:', err)
      setError(err.response?.data?.message || 'Failed to record stock transfer')
    } finally {
      setSaving(false)
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // HANDLERS FOR OPENING STOCK
  // ══════════════════════════════════════════════════════════════════
  const handleOpenOpeningStock = async (product = null) => {
    let prods = availableProducts
    if (prods.length === 0) {
      try {
        const res = await productService.getProducts()
        const raw = Array.isArray(res.data?.data) ? res.data.data : (Array.isArray(res.data) ? res.data : [])
        const cat = raw.filter((p) => p.type !== 'service' && p.trackStock !== false)
        if (cat.length > 0) {
          setProductsCatalog(cat)
          prods = cat
        }
      } catch (err) {
        console.error('Error fetching catalog for opening stock:', err)
      }
    }
    const targetProduct = product || (prods.length > 0 ? prods[0] : null)
    if (targetProduct) {
      setOpeningStockForm({
        productId: targetProduct._id,
        productName: targetProduct.name,
        unit: targetProduct.unit || 'pcs',
        currentStock: targetProduct.currentStock || 0,
        openingStock: targetProduct.openingStock || 0,
        openingStockRate: targetProduct.openingStockRate || targetProduct.buyingPrice || 0,
        notes: '',
      })
    } else {
      setOpeningStockForm({
        productId: '',
        productName: '',
        unit: 'pcs',
        currentStock: 0,
        openingStock: 0,
        openingStockRate: 0,
        notes: '',
      })
    }
    setOpeningStockModalOpen(true)
  }

  const handleSubmitOpeningStock = async (e) => {
    e.preventDefault()
    try {
      setSaving(true)
      if (!openingStockForm.productId) {
        setError('Please select a product')
        setSaving(false)
        return
      }

      const res = await inventoryService.updateOpeningStock({
        productId: openingStockForm.productId,
        openingStock: Number(openingStockForm.openingStock) || 0,
        openingStockRate: Number(openingStockForm.openingStockRate) || 0,
        notes: openingStockForm.notes,
      })

      if (res.data?.success) {
        setSuccess('Opening stock updated and synchronized successfully!')
        setOpeningStockModalOpen(false)
        fetchData(true)
      }
    } catch (err) {
      console.error('Error updating opening stock:', err)
      setError(err.response?.data?.message || 'Failed to update opening stock')
    } finally {
      setSaving(false)
    }
  }

  // View Doc (Adjustment or Transfer)
  const handleViewDoc = (doc, type = 'adjustment') => {
    setActiveDoc({ ...doc, docKind: type })
    setViewDocModalOpen(true)
  }

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6">
        {/* ══════════════════════════════════════════════════════════════
            TOP HEADER BAR
            ══════════════════════════════════════════════════════════════ */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 sm:p-3 bg-navy-50 text-navy-800 rounded-xl border border-navy-100 flex-shrink-0">
              <Boxes className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">
                Inventory & Stock Management
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                Live stock balances, inward/outward movement ledger, multi-warehouse transfers, physical count adjustments, and real-time inventory valuation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-nowrap flex-shrink-0 overflow-x-auto pb-1 xl:pb-0">
            <button
              onClick={() => handleOpenOpeningStock()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <Package className="h-3.5 w-3.5" />
              <span>Opening Stock</span>
            </button>

            <button
              onClick={() => handleOpenTransfer()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>Transfer Stock</span>
            </button>

            <button
              onClick={() => handleOpenAdjustment()}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition active:scale-[0.98] whitespace-nowrap flex-shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Adjust Stock</span>
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError(null)} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess(null)} />}

        {/* ══════════════════════════════════════════════════════════════
            KEY PERFORMANCE METRICS (KPIs)
            ══════════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {/* Card 1: Total Valuation (Cost) */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs space-y-0.5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Inventory Value</span>
              <div className="p-1 bg-blue-50 text-blue-700 rounded-lg">
                <IndianRupee className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">
              {formatINR(overview?.kpis?.totalStockValue || 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-blue-700 font-medium flex items-center gap-1">
              <span>Potential Margin: {overview?.kpis?.potentialMarginPct || 0}%</span>
            </div>
          </div>

          {/* Card 2: Retail Value */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs space-y-0.5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Retail Value</span>
              <div className="p-1 bg-blue-50 text-blue-700 rounded-lg">
                <BarChart3 className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-lg sm:text-xl font-bold text-blue-900">
              {formatINR(overview?.kpis?.totalRetailValue || 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
              Gross: {formatINR(overview?.kpis?.potentialProfit || 0)}
            </div>
          </div>

          {/* Card 3: Tracked Items */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs space-y-0.5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Tracked SKUs</span>
              <div className="p-1 bg-blue-50 text-blue-700 rounded-lg">
                <Layers className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900">
              {overview?.kpis?.totalItemsTracked || 0}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-500">
              Adequate: <strong className="text-blue-700">{overview?.kpis?.adequateStockCount || 0}</strong> items
            </div>
          </div>

          {/* Card 4: Low Stock & Reorder Alerts */}
          <div className="bg-white p-2.5 sm:p-3 rounded-xl border border-slate-200 shadow-xs space-y-0.5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Reorder Alerts</span>
              <div className="p-1 bg-rose-50 text-rose-700 rounded-lg">
                <AlertTriangle className="h-3.5 w-3.5" />
              </div>
            </div>
            <div className="text-lg sm:text-xl font-bold text-rose-700">
              {(overview?.kpis?.lowStockCount || 0) + (overview?.kpis?.outOfStockCount || 0)}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-500 flex items-center gap-2">
              <span className="text-rose-600 font-semibold">{overview?.kpis?.outOfStockCount || 0} Out</span>
              <span>•</span>
              <span className="text-blue-600 font-semibold">{overview?.kpis?.lowStockCount || 0} Low</span>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            TABBED NAVIGATION
            ══════════════════════════════════════════════════════════════ */}
        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1 text-xs sm:text-sm font-semibold">
          <button
            onClick={() => handleTabChange('stock')}
            className={`px-3.5 py-2.5 rounded-t-lg transition whitespace-nowrap flex items-center gap-2 border-b-2 ${activeTab === 'stock'
              ? 'border-blue-600 text-blue-700 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <Boxes className="h-4 w-4" />
            <span>Stock on Hand ({items.length})</span>
          </button>

          <button
            onClick={() => handleTabChange('movements')}
            className={`px-3.5 py-2.5 rounded-t-lg transition whitespace-nowrap flex items-center gap-2 border-b-2 ${activeTab === 'movements'
              ? 'border-blue-600 text-blue-700 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Inward / Outward Ledger ({movements.length})</span>
          </button>

          <button
            onClick={() => handleTabChange('adjustments')}
            className={`px-3.5 py-2.5 rounded-t-lg transition whitespace-nowrap flex items-center gap-2 border-b-2 ${activeTab === 'adjustments'
              ? 'border-blue-600 text-blue-700 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Adjustments ({adjustments.length})</span>
          </button>

          <button
            onClick={() => handleTabChange('transfers')}
            className={`px-3.5 py-2.5 rounded-t-lg transition whitespace-nowrap flex items-center gap-2 border-b-2 ${activeTab === 'transfers'
              ? 'border-blue-600 text-blue-700 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <ArrowRightLeft className="h-4 w-4" />
            <span>Transfers ({transfers.length})</span>
          </button>

          <button
            onClick={() => handleTabChange('valuation')}
            className={`px-3.5 py-2.5 rounded-t-lg transition whitespace-nowrap flex items-center gap-2 border-b-2 ${activeTab === 'valuation'
              ? 'border-blue-600 text-blue-700 bg-white'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <PieChart className="h-4 w-4" />
            <span>Valuation Reports</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            TAB 1: STOCK ON HAND & REORDER TRACKING
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'stock' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by item name, SKU, barcode, HSN..."
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={stockCategory}
                  onChange={(e) => setStockCategory(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none"
                >
                  <option value="all">All Stock Statuses</option>
                  <option value="low_stock">Low Stock Alerts</option>
                  <option value="out_of_stock">Out of Stock Only</option>
                  <option value="adequate">Adequate Stock</option>
                  <option value="overstock">Surplus / Overstock</option>
                </select>
              </div>
            </div>

            {/* Mobile View (< 768px: 360, 375, 393, 412, 427, 440px) */}
            <div className="block md:hidden space-y-3">
              {filteredItems.length === 0 ? (
                <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-400 text-xs">
                  No stock items match your filter criteria.
                </div>
              ) : (
                filteredItems.map((item) => (
                  <div
                    key={item._id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{item.name}</div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-1.5">
                          <span>{item.sku || 'No SKU'}</span>
                          <span>•</span>
                          <span className="text-slate-600">{item.category}</span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${item.stockStatus === 'out_of_stock'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : item.stockStatus === 'low_stock'
                            ? 'bg-blue-100 text-blue-800 border border-blue-200'
                            : item.stockStatus === 'overstock'
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : 'bg-blue-100 text-blue-800 border border-blue-200'
                          }`}
                      >
                        {item.stockStatus === 'out_of_stock'
                          ? 'Out of Stock'
                          : item.stockStatus === 'low_stock'
                            ? 'Low Stock'
                            : item.stockStatus === 'overstock'
                              ? 'Overstock'
                              : 'Adequate'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                          On Hand Stock
                        </span>
                        <span
                          className={`font-bold text-sm ${item.currentStock <= 0
                            ? 'text-rose-700'
                            : item.currentStock <= item.reorderLevel
                              ? 'text-blue-700'
                              : 'text-slate-900'
                            }`}
                        >
                          {item.currentStock} {item.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                          Reorder Level
                        </span>
                        <span className="font-medium text-slate-700">
                          {item.reorderLevel} {item.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                          Buying Cost
                        </span>
                        <span className="font-medium text-slate-700">
                          {formatINR(item.buyingPrice)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">
                          Stock Valuation
                        </span>
                        <span className="font-bold text-blue-700">
                          {formatINR(item.costValuation)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-[11px] text-slate-500">
                        Suggest: <strong className="text-slate-800">+{item.suggestedReorder} {item.unit}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenAdjustment(item)}
                          className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition"
                        >
                          Adjust
                        </button>
                        <button
                          onClick={() => handleOpenTransfer(item)}
                          className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition"
                        >
                          Transfer
                        </button>
                        <button
                          onClick={() => handleOpenOpeningStock(item)}
                          className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition"
                        >
                          Opening
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table View (>= 768px: 768, 960, 1032, 1280px) */}
            <div className="hidden md:block bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 min-w-[200px] whitespace-nowrap">Item & SKU</th>
                      <th className="py-3.5 px-3 min-w-[120px] whitespace-nowrap">Category</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Current Stock</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Reorder Level</th>
                      <th className="py-3.5 px-3 text-center min-w-[120px] whitespace-nowrap">Stock Status</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Buying Cost</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Selling Price</th>
                      <th className="py-3.5 px-4 text-right min-w-[140px] whitespace-nowrap">Stock Valuation</th>
                      <th className="py-3.5 px-4 text-center min-w-[180px] whitespace-nowrap">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No stock items match your filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredItems.map((item) => (
                        <tr key={item._id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="font-bold text-slate-900">{item.name}</div>
                            <div className="text-xs text-slate-400 font-mono flex items-center gap-2">
                              <span>{item.sku || 'No SKU'}</span>
                              {item.hsnSac && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-1 rounded">
                                  HSN: {item.hsnSac}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 align-middle whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                              {item.category}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap">
                            <span
                              className={`font-extrabold text-sm ${item.currentStock <= 0
                                ? 'text-rose-700'
                                : item.currentStock <= item.reorderLevel
                                  ? 'text-blue-700'
                                  : 'text-slate-900'
                                }`}
                            >
                              {item.currentStock}
                            </span>
                            <span className="text-xs text-slate-400 ml-1 uppercase">{item.unit}</span>
                          </td>

                          <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap text-slate-600 font-medium">
                            {item.reorderLevel} <span className="text-slate-400 text-xs">{item.unit}</span>
                          </td>

                          <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${item.stockStatus === 'out_of_stock'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : item.stockStatus === 'low_stock'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : item.stockStatus === 'overstock'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                            >
                              {item.stockStatus === 'out_of_stock'
                                ? 'Out of Stock'
                                : item.stockStatus === 'low_stock'
                                  ? `Low (${item.currentStock}/${item.reorderLevel})`
                                  : item.stockStatus === 'overstock'
                                    ? 'Overstock'
                                    : 'Adequate'}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap text-slate-700 font-medium">
                            {formatINR(item.buyingPrice)}
                          </td>

                          <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap text-slate-900 font-medium">
                            {formatINR(item.sellingPrice)}
                          </td>

                          <td className="py-3.5 px-4 text-right align-middle whitespace-nowrap">
                            <div className="font-extrabold text-blue-700 text-sm">
                              {formatINR(item.costValuation)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Retail: {formatINR(item.sellingValuation)}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleOpenAdjustment(item)}
                                className="px-2.5 py-1 bg-blue-600 text-white hover:bg-blue-700 rounded text-xs font-semibold transition"
                                title="Adjust inventory discrepancy"
                              >
                                Adjust
                              </button>
                              <button
                                onClick={() => handleOpenTransfer(item)}
                                className="px-2.5 py-1 bg-blue-600 text-white hover:bg-blue-700 rounded text-xs font-semibold transition"
                                title="Transfer to another warehouse"
                              >
                                Transfer
                              </button>
                              <button
                                onClick={() => handleOpenOpeningStock(item)}
                                className="p-1 text-slate-400 hover:text-slate-700"
                                title="Edit Opening Stock Balance"
                              >
                                <Package className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 2: INWARD / OUTWARD MOVEMENT LEDGER
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'movements' && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search movements by item, SKU, voucher #, warehouse..."
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none"
                >
                  <option value="all">All Movement Types</option>
                  <option value="inward">Inward Receipts (+)</option>
                  <option value="outward">Outward Issues (-)</option>
                  <option value="transfer">Inter-Warehouse Transfers</option>
                </select>

                <select
                  value={movementVoucherType}
                  onChange={(e) => setMovementVoucherType(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 focus:outline-none"
                >
                  <option value="all">All Voucher Types</option>
                  <option value="purchase_bill">Purchase Bills</option>
                  <option value="sales_invoice">Sales Invoices</option>
                  <option value="sales_return">Sales Returns (Credit Notes)</option>
                  <option value="purchase_return">Purchase Returns (Debit Notes)</option>
                  <option value="stock_adjustment">Stock Adjustments</option>
                  <option value="stock_transfer">Stock Transfers</option>
                  <option value="opening_stock">Opening Stock</option>
                </select>
              </div>
            </div>

            {/* Desktop Table View */}
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[950px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3.5 px-4 min-w-[190px] whitespace-nowrap">Product / Item</th>
                      <th className="py-3.5 px-3 text-center whitespace-nowrap">Type</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Voucher / Ref #</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">In Qty</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Out Qty</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Unit Rate (₹)</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Total Value (₹)</th>
                      <th className="py-3.5 px-4 min-w-[160px] whitespace-nowrap">Warehouse / Location</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No stock movements found.
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => {
                        const isInward = m.movementType === 'inward'
                        const isTransfer = m.movementType === 'transfer'

                        return (
                          <tr key={m._id} className="hover:bg-slate-50/70 transition">
                            <td className="py-3.5 px-4 whitespace-nowrap align-middle text-slate-600 font-mono text-xs">
                              {new Date(m.date).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </td>

                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                              <div className="font-bold text-slate-900">{m.productName}</div>
                              {m.sku && (
                                <span className="text-[10px] text-slate-400 font-mono">{m.sku}</span>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${isTransfer
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : isInward
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                              >
                                {isTransfer ? (
                                  <ArrowRightLeft className="h-3 w-3" />
                                ) : isInward ? (
                                  <ArrowDown className="h-3 w-3" />
                                ) : (
                                  <ArrowUp className="h-3 w-3" />
                                )}
                                <span>
                                  {isTransfer
                                    ? 'Transfer'
                                    : isInward
                                      ? 'Inward'
                                      : 'Outward'}
                                </span>
                              </span>
                            </td>

                            <td className="py-3.5 px-4 font-mono font-bold text-slate-800 align-middle whitespace-nowrap">
                              <div>{m.voucherNumber}</div>
                              <span className="text-[10px] text-slate-400 font-sans font-normal uppercase">
                                {m.voucherType.replace(/_/g, ' ')}
                              </span>
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap">
                              {isInward ? (
                                <span className="font-bold text-blue-700">
                                  +{m.quantity} {m.unit}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap">
                              {!isInward && !isTransfer ? (
                                <span className="font-bold text-rose-700">
                                  -{m.quantity} {m.unit}
                                </span>
                              ) : isTransfer ? (
                                <span className="font-bold text-blue-700">
                                  {m.quantity} {m.unit}
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>

                            <td className="py-3.5 px-3 text-right align-middle whitespace-nowrap text-slate-600 font-medium">
                              {formatINR(m.rate)}
                            </td>

                            <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 align-middle whitespace-nowrap">
                              {formatINR(m.totalValue)}
                            </td>

                            <td className="py-3.5 px-4 align-middle whitespace-nowrap text-slate-600 text-xs">
                              {isTransfer ? (
                                <div>
                                  <span className="text-slate-400">From:</span> {m.fromLocation}
                                  <br />
                                  <span className="text-slate-400">To:</span> {m.toLocation}
                                </div>
                              ) : (
                                <span>{m.location}</span>
                              )}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 3: PHYSICAL ADJUSTMENTS & RECONCILIATION
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'adjustments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-800">Physical Stock Adjustments</h3>
                <p className="text-xs text-slate-500">
                  Reconcile warehouse counts, correct shrinkage, damage, and count discrepancies
                </p>
              </div>
              <button
                onClick={() => handleOpenAdjustment()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
              >
                <Plus className="h-4 w-4" />
                <span>Record Stock Adjustment</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 whitespace-nowrap">Adjustment #</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Reason</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Warehouse</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Items Count</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Net Qty</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Value Impact (₹)</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adjustments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          No stock adjustments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      adjustments.map((adj) => (
                        <tr key={adj._id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap align-middle">
                            {adj.adjustmentNumber}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                            {new Date(adj.adjustmentDate).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
                              {adj.reason.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap align-middle">
                            {adj.location}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-slate-800 whitespace-nowrap align-middle">
                            {adj.totalItems} items
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold whitespace-nowrap align-middle">
                            <span
                              className={
                                adj.netQuantityAdjusted >= 0 ? 'text-blue-700' : 'text-rose-700'
                              }
                            >
                              {adj.netQuantityAdjusted > 0 ? `+${adj.netQuantityAdjusted}` : adj.netQuantityAdjusted}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold whitespace-nowrap align-middle">
                            <span
                              className={
                                adj.netValueAdjusted >= 0 ? 'text-blue-700' : 'text-rose-700'
                              }
                            >
                              {formatINR(Math.abs(adj.netValueAdjusted))}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                            <button
                              onClick={() => handleViewDoc(adj, 'adjustment')}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded"
                              title="View Adjustment Details"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 4: INTER-WAREHOUSE TRANSFERS
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'transfers' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-800">Inter-Warehouse Stock Transfers</h3>
                <p className="text-xs text-slate-500">
                  Transfer inventory between central godowns, retail showrooms, and transit hubs
                </p>
              </div>
              <button
                onClick={() => handleOpenTransfer()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
              >
                <Plus className="h-4 w-4" />
                <span>New Stock Transfer</span>
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4 whitespace-nowrap">Transfer #</th>
                      <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                      <th className="py-3.5 px-4 min-w-[160px] whitespace-nowrap">From (Source)</th>
                      <th className="py-3.5 px-4 min-w-[160px] whitespace-nowrap">To (Destination)</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Total Units</th>
                      <th className="py-3.5 px-4 text-right whitespace-nowrap">Transfer Value (₹)</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Status</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transfers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          No stock transfers recorded yet.
                        </td>
                      </tr>
                    ) : (
                      transfers.map((trf) => (
                        <tr key={trf._id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3.5 px-4 font-mono font-bold text-blue-900 whitespace-nowrap align-middle">
                            {trf.transferNumber}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap align-middle">
                            {new Date(trf.transferDate).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 font-semibold whitespace-nowrap align-middle">
                            {trf.fromLocation}
                          </td>
                          <td className="py-3.5 px-4 text-slate-800 font-semibold whitespace-nowrap align-middle">
                            {trf.toLocation}
                          </td>
                          <td className="py-3.5 px-4 text-center font-bold text-slate-900 whitespace-nowrap align-middle">
                            {trf.totalQuantity} units
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-blue-900 whitespace-nowrap align-middle">
                            {formatINR(trf.totalValue)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              {trf.status || 'Completed'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap align-middle">
                            <button
                              onClick={() => handleViewDoc(trf, 'transfer')}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded"
                              title="View Transfer Delivery Challan"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            TAB 5: VALUATION REPORTS & BREAKDOWN
            ══════════════════════════════════════════════════════════════ */}
        {activeTab === 'valuation' && (
          <div className="space-y-4">
            {/* Valuation Methods Comparison Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">
                  FIFO Method Valuation
                </span>
                <div className="text-xl sm:text-2xl font-extrabold text-blue-700">
                  {formatINR(valuationData?.summary?.fifoTotal || overview?.kpis?.totalStockValue || 0)}
                </div>
                <p className="text-[11px] text-slate-400">First-In First-Out cost matching</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">
                  Weighted Average Cost (WAC)
                </span>
                <div className="text-xl sm:text-2xl font-extrabold text-blue-900">
                  {formatINR(valuationData?.summary?.wacTotal || overview?.kpis?.totalStockValue || 0)}
                </div>
                <p className="text-[11px] text-slate-400">Average inward procurement rate</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">
                  Latest Cost Valuation
                </span>
                <div className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  {formatINR(valuationData?.summary?.latestCostTotal || overview?.kpis?.totalStockValue || 0)}
                </div>
                <p className="text-[11px] text-slate-400">Replacement purchase rate</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-1">
                <span className="text-xs font-semibold text-slate-500 uppercase">
                  Expected Gross Margin
                </span>
                <div className="text-xl sm:text-2xl font-extrabold text-blue-700">
                  {formatINR(valuationData?.summary?.potentialGrossMargin || 0)}
                </div>
                <p className="text-[11px] text-slate-400">Potential profit on current inventory</p>
              </div>
            </div>

            {/* Category Breakdown Table */}
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200">
                <h4 className="font-bold text-slate-800 text-sm">
                  Valuation Breakdown by Product Category
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[750px] text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50/50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-center">Tracked Items</th>
                      <th className="py-3 px-4 text-right">Total Quantity</th>
                      <th className="py-3 px-4 text-right">Cost Valuation (₹)</th>
                      <th className="py-3 px-4 text-right">Retail Potential (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview?.categoryBreakdown?.map((cat) => (
                      <tr key={cat.name} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">{cat.name}</td>
                        <td className="py-3 px-4 text-center text-slate-600">{cat.itemCount} items</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-800">
                          {cat.totalQty}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-blue-700">
                          {formatINR(cat.totalCostValuation)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-blue-900">
                          {formatINR(cat.totalRetailValuation)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 1: STOCK ADJUSTMENT (PHYSICAL COUNT DISCREPANCY)
            ══════════════════════════════════════════════════════════════ */}
        {adjustmentModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <SlidersHorizontal className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold">New Physical Stock Adjustment</h3>
                    <p className="text-xs text-slate-400">
                      Reconcile book count vs physical inventory, adjust for damage, leakage, or shrinkage
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setAdjustmentModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitAdjustment} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-4">
                {/* Header Info - Uniform 3-Column Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Adjustment Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={adjustmentForm.adjustmentDate}
                      onChange={(e) =>
                        setAdjustmentForm({ ...adjustmentForm, adjustmentDate: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Reason for Adjustment <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={adjustmentForm.reason}
                      onChange={(e) => setAdjustmentForm({ ...adjustmentForm, reason: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      {ADJUSTMENT_REASONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Warehouse Location <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={adjustmentForm.location}
                      onChange={(e) =>
                        setAdjustmentForm({ ...adjustmentForm, location: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      {WAREHOUSES.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Items Table */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Discrepancy Line Items
                    </h4>
                    <button
                      type="button"
                      onClick={handleAddAdjustmentItem}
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
                            <th className="py-2.5 px-3 min-w-[200px]">Product / Item</th>
                            <th className="py-2.5 px-3 w-24 text-right">Book Stock</th>
                            <th className="py-2.5 px-3 w-28 text-right">Physical Count</th>
                            <th className="py-2.5 px-3 w-24 text-right">Adjust (+ / -)</th>
                            <th className="py-2.5 px-3 w-24 text-right">Final Stock</th>
                            <th className="py-2.5 px-3 w-24 text-right">Cost Rate (₹)</th>
                            <th className="py-2.5 px-3 w-28 text-right">Value Impact</th>
                            <th className="py-2.5 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {adjustmentForm.items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3">
                                <select
                                  value={item.product || ''}
                                  onChange={(e) => handleAdjustmentProductChange(idx, e.target.value)}
                                  className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs bg-white text-slate-800 focus:outline-none"
                                  required
                                >
                                  <option value="">-- Choose Item from Catalog --</option>
                                  {availableProducts.map((p) => (
                                    <option key={p._id} value={p._id}>
                                      {p.name} (Stock: {p.currentStock ?? 0} {p.unit || 'pcs'})
                                    </option>
                                  ))}
                                </select>
                              </td>

                              <td className="py-2 px-3 text-right font-medium text-slate-600">
                                {item.bookStock} {item.unit}
                              </td>

                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="Counted"
                                  value={item.finalStock}
                                  onChange={(e) =>
                                    handleAdjustmentPhysicalCountChange(idx, e.target.value)
                                  }
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-right font-bold text-slate-900"
                                />
                              </td>

                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder="+/-"
                                  value={item.adjustedQuantity}
                                  onChange={(e) => handleAdjustmentQtyChange(idx, e.target.value)}
                                  className={`w-full px-2 py-1 border rounded text-xs text-right font-extrabold ${item.adjustedQuantity > 0
                                    ? 'text-blue-700 border-blue-300 bg-blue-50/50'
                                    : item.adjustedQuantity < 0
                                      ? 'text-rose-700 border-rose-300 bg-rose-50/50'
                                      : 'text-slate-600 border-slate-200'
                                    }`}
                                />
                              </td>

                              <td className="py-2 px-3 text-right font-bold text-slate-900">
                                {item.finalStock} {item.unit}
                              </td>

                              <td className="py-2 px-3 text-right font-mono text-slate-600">
                                {formatINR(item.rate)}
                              </td>

                              <td className="py-2 px-3 text-right font-extrabold">
                                <span
                                  className={
                                    item.totalValue >= 0 ? 'text-blue-700' : 'text-rose-700'
                                  }
                                >
                                  {formatINR(item.totalValue)}
                                </span>
                              </td>

                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAdjustmentItem(idx)}
                                  disabled={adjustmentForm.items.length <= 1}
                                  className="text-slate-400 hover:text-rose-600 disabled:opacity-30"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Adjustment Notes / Audit Observations
                  </label>
                  <input
                    type="text"
                    value={adjustmentForm.notes}
                    onChange={(e) => setAdjustmentForm({ ...adjustmentForm, notes: e.target.value })}
                    placeholder="e.g. Annual physical inventory reconciliation by Audit Team"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-xs"
                  />
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setAdjustmentModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Post Adjustment & Sync Stock</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 2: INTER-WAREHOUSE STOCK TRANSFER
            ══════════════════════════════════════════════════════════════ */}
        {transferModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <ArrowRightLeft className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold">New Inter-Warehouse Stock Transfer</h3>
                    <p className="text-xs text-slate-400">
                      Transfer inventory stock between multiple warehouses, retail floors, and godowns
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setTransferModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitTransfer} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-4">
                {/* Header Info - Uniform 4-Column Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Transfer Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={transferForm.transferDate}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, transferDate: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Source Warehouse <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={transferForm.fromLocation}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, fromLocation: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      {WAREHOUSES.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Destination Warehouse <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={transferForm.toLocation}
                      onChange={(e) => setTransferForm({ ...transferForm, toLocation: e.target.value })}
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                      required
                    >
                      {WAREHOUSES.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Vehicle / Driver
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. TN-38-AX-9021"
                      value={transferForm.vehicleNumber}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, vehicleNumber: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>
                </div>

                {/* Items to Transfer */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Transfer Line Items
                    </h4>
                    <button
                      type="button"
                      onClick={handleAddTransferItem}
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
                            <th className="py-2.5 px-3 min-w-[200px]">Product / Item</th>
                            <th className="py-2.5 px-3 w-28 text-right">Available Stock</th>
                            <th className="py-2.5 px-3 w-28 text-right">Transfer Qty</th>
                            <th className="py-2.5 px-3 w-28 text-right">Unit Rate (₹)</th>
                            <th className="py-2.5 px-3 w-28 text-right">Total Value (₹)</th>
                            <th className="py-2.5 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {transferForm.items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50">
                              <td className="py-2 px-3">
                                <select
                                  value={item.product || ''}
                                  onChange={(e) => handleTransferProductChange(idx, e.target.value)}
                                  className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs bg-white text-slate-800 focus:outline-none"
                                  required
                                >
                                  <option value="">-- Choose Item from Catalog --</option>
                                  {availableProducts.map((p) => (
                                    <option key={p._id} value={p._id}>
                                      {p.name} (Stock: {p.currentStock ?? 0} {p.unit || 'pcs'})
                                    </option>
                                  ))}
                                </select>
                              </td>

                              <td className="py-2 px-3 text-right font-medium text-slate-600">
                                {item.availableStock} {item.unit}
                              </td>

                              <td className="py-2 px-3 text-right">
                                <input
                                  type="number"
                                  step="any"
                                  min="0.01"
                                  value={item.quantity}
                                  onChange={(e) => handleTransferQtyChange(idx, e.target.value)}
                                  className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-right font-bold text-blue-900"
                                  required
                                />
                              </td>

                              <td className="py-2 px-3 text-right font-mono text-slate-600">
                                {formatINR(item.rate)}
                              </td>

                              <td className="py-2 px-3 text-right font-extrabold text-blue-900">
                                {formatINR(item.totalValue)}
                              </td>

                              <td className="py-2 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTransferItem(idx)}
                                  disabled={transferForm.items.length <= 1}
                                  className="text-slate-400 hover:text-rose-600 disabled:opacity-30"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Delivery Challan / Transit Notes
                  </label>
                  <input
                    type="text"
                    value={transferForm.notes}
                    onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                    placeholder="e.g. Stock transfer for weekend promotional display"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 shadow-xs"
                  />
                </div>

                {/* Footer */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setTransferModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Issue Transfer Challan</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 3: OPENING STOCK SETUP & EDIT
            ══════════════════════════════════════════════════════════════ */}
        {openingStockModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Set Opening Stock Balance</h3>
                    <p className="text-xs text-slate-400">Initialize financial year opening stock</p>
                  </div>
                </div>
                <button
                  onClick={() => setOpeningStockModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitOpeningStock} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Select Product <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={openingStockForm.productId}
                    onChange={(e) => {
                      const prod = availableProducts.find((p) => p._id === e.target.value)
                      if (prod) {
                        setOpeningStockForm({
                          ...openingStockForm,
                          productId: prod._id,
                          productName: prod.name,
                          unit: prod.unit || 'pcs',
                          currentStock: prod.currentStock || 0,
                          openingStock: prod.openingStock || 0,
                          openingStockRate: prod.openingStockRate || prod.buyingPrice || 0,
                        })
                      }
                    }}
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-medium"
                    required
                  >
                    <option value="">-- Choose Item from Catalog --</option>
                    {availableProducts.length === 0 ? (
                      <option value="" disabled>No products in inventory catalog. Please add products first.</option>
                    ) : (
                      availableProducts.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} (Current: {p.currentStock ?? 0} {p.unit || 'pcs'})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Opening Qty <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={openingStockForm.openingStock}
                      onChange={(e) =>
                        setOpeningStockForm({ ...openingStockForm, openingStock: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Opening Cost Rate (₹)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={openingStockForm.openingStockRate}
                      onChange={(e) =>
                        setOpeningStockForm({ ...openingStockForm, openingStockRate: e.target.value })
                      }
                      className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs font-mono"
                    />
                  </div>
                </div>

                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 text-xs flex justify-between items-center">
                  <span className="text-blue-800 font-medium">Opening Valuation:</span>
                  <span className="font-extrabold text-blue-900">
                    {formatINR(
                      (Number(openingStockForm.openingStock) || 0) *
                      (Number(openingStockForm.openingStockRate) || 0)
                    )}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label>
                  <input
                    type="text"
                    value={openingStockForm.notes}
                    onChange={(e) =>
                      setOpeningStockForm({ ...openingStockForm, notes: e.target.value })
                    }
                    placeholder="e.g. Audited opening count for FY 2026-27"
                    className="w-full h-10 px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:outline-none shadow-xs"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpeningStockModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    <span>Save Opening Stock</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODAL 4: VIEW ADJUSTMENT / TRANSFER VOUCHER
            ══════════════════════════════════════════════════════════════ */}
        {viewDocModalOpen && activeDoc && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold">
                    {activeDoc.docKind === 'transfer' ? 'Stock Transfer Challan' : 'Stock Adjustment Voucher'}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    {activeDoc.transferNumber || activeDoc.adjustmentNumber}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                    title="Print Document"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setViewDocModalOpen(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
                <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="font-bold text-base text-slate-900">
                      {company?.companyName || 'AccuBooks Enterprise'}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {company?.address?.city}, {company?.address?.state} - GSTIN: {company?.gstin || 'N/A'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-mono font-bold text-sm text-slate-900 block">
                      {activeDoc.transferNumber || activeDoc.adjustmentNumber}
                    </span>
                    <span className="text-xs text-slate-500">
                      Date: {new Date(activeDoc.transferDate || activeDoc.adjustmentDate).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                </div>

                {activeDoc.docKind === 'transfer' ? (
                  <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-400 block font-semibold">Source (From):</span>
                      <span className="font-bold text-slate-800">{activeDoc.fromLocation}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-semibold">Destination (To):</span>
                      <span className="font-bold text-slate-800">{activeDoc.toLocation}</span>
                    </div>
                    {activeDoc.vehicleNumber && (
                      <div>
                        <span className="text-slate-400 block font-semibold">Vehicle #:</span>
                        <span className="font-mono text-slate-700">{activeDoc.vehicleNumber}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-400 block font-semibold">Reason:</span>
                      <span className="font-bold text-slate-800 uppercase">
                        {activeDoc.reason?.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-semibold">Warehouse:</span>
                      <span className="font-bold text-slate-800">{activeDoc.location}</span>
                    </div>
                  </div>
                )}

                {/* Items */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Item Description</th>
                        <th className="py-2 px-3 text-right">Quantity</th>
                        <th className="py-2 px-3 text-right">Rate (₹)</th>
                        <th className="py-2 px-3 text-right">Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeDoc.items?.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {item.productName}
                            {item.sku && <span className="text-slate-400 font-mono text-[10px] ml-1">({item.sku})</span>}
                          </td>
                          <td className="py-2 px-3 text-right font-bold">
                            {item.quantity || item.adjustedQuantity} {item.unit}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600">
                            {formatINR(item.rate)}
                          </td>
                          <td className="py-2 px-3 text-right font-extrabold text-slate-900">
                            {formatINR(item.totalValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <span className="font-bold text-slate-700">Total Valuation Impact:</span>
                  <span className="font-extrabold text-base text-slate-900">
                    {formatINR(activeDoc.totalValue || Math.abs(activeDoc.netValueAdjusted || 0))}
                  </span>
                </div>

                {activeDoc.notes && (
                  <p className="text-xs text-slate-500 italic bg-slate-50 p-2.5 rounded border border-slate-100">
                    Notes: {activeDoc.notes}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

export default InventoryPage
