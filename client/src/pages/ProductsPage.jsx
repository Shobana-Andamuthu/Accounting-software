import React, { useState, useEffect, useCallback } from 'react'
import {
  Package,
  Wrench,
  Search,
  Plus,
  Edit2,
  Trash2,
  AlertTriangle,
  Barcode,
  Layers,
  ArrowUpDown,
  Filter,
  X,
  Save,
  CheckCircle2,
  TrendingUp,
  Percent,
  IndianRupee,
  RefreshCw,
  Boxes,
  Briefcase,
  AlertCircle,
  Tag,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import productService from '../services/productService'

const UNITS = [
  { val: 'pcs', label: 'Pieces (pcs)' },
  { val: 'box', label: 'Boxes (box)' },
  { val: 'kg', label: 'Kilograms (kg)' },
  { val: 'g', label: 'Grams (g)' },
  { val: 'mtr', label: 'Meters (mtr)' },
  { val: 'rolls', label: 'Rolls (rolls)' },
  { val: 'ltr', label: 'Liters (ltr)' },
  { val: 'set', label: 'Sets (set)' },
  { val: 'doz', label: 'Dozens (doz)' },
  { val: 'hrs', label: 'Hours (hrs)' },
  { val: 'nos', label: 'Numbers (nos)' },
]

const GST_RATES = [0, 5, 12, 18, 28]

const initialForm = {
  name: '',
  type: 'product',
  sku: '',
  barcode: '',
  category: 'General',
  unit: 'pcs',
  hsnSac: '',
  sellingPrice: '',
  buyingPrice: '',
  gstRate: 18,
  cess: 0,
  isTaxInclusive: false,
  trackStock: true,
  openingStock: 0,
  currentStock: 0,
  reorderLevel: 10,
  description: '',
}

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`

const ProductsPage = () => {
  const [products, setProducts] = useState([])
  const [stats, setStats] = useState({
    totalItems: 0,
    totalProducts: 0,
    totalServices: 0,
    lowStockCount: 0,
    totalInventoryValue: 0,
    categories: [],
  })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')

  // Modal / Drawer state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(initialForm)
  const [formErrors, setFormErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [alertMsg, setAlertMsg] = useState(null)

  // Fetch product catalog
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true)
      const params = {}
      if (search) params.search = search
      if (typeFilter !== 'all') params.type = typeFilter
      if (categoryFilter !== 'all') params.category = categoryFilter
      if (stockFilter !== 'all') params.stockStatus = stockFilter

      const res = await productService.getProducts(params)
      if (res.data) {
        setProducts(res.data.data || [])
        if (res.data.stats) setStats(res.data.stats)
      }
    } catch (err) {
      console.error('Failed to load products:', err)
      setAlertMsg({ type: 'error', text: 'Failed to load products and services.' })
    } finally {
      setLoading(false)
    }
  }, [search, typeFilter, categoryFilter, stockFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts()
    }, 250)
    return () => clearTimeout(timer)
  }, [fetchProducts])

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingId(null)
    setForm({
      ...initialForm,
      sku: `PRD-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: `890${Math.floor(1000000000 + Math.random() * 9000000000)}`,
    })
    setFormErrors({})
    setModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditingId(item._id)
    setForm({
      name: item.name || '',
      type: item.type || 'product',
      sku: item.sku || '',
      barcode: item.barcode || '',
      category: item.category || 'General',
      unit: item.unit || 'pcs',
      hsnSac: item.hsnSac || '',
      sellingPrice: item.sellingPrice || 0,
      buyingPrice: item.buyingPrice || 0,
      gstRate: item.gstRate !== undefined ? item.gstRate : 18,
      cess: item.cess || 0,
      isTaxInclusive: Boolean(item.isTaxInclusive),
      trackStock: Boolean(item.trackStock),
      openingStock: item.openingStock || 0,
      currentStock: item.currentStock || 0,
      reorderLevel: item.reorderLevel || 10,
      description: item.description || '',
    })
    setFormErrors({})
    setModalOpen(true)
  }

  // Delete product
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return
    try {
      await productService.deleteProduct(id)
      setAlertMsg({ type: 'success', text: `"${name}" removed successfully.` })
      fetchProducts()
    } catch (err) {
      setAlertMsg({ type: 'error', text: 'Failed to delete item.' })
    }
  }

  // Validate form
  const validateForm = () => {
    const errs = {}
    if (!form.name.trim()) errs.name = 'Item name is required'
    if (form.sellingPrice === '' || Number(form.sellingPrice) < 0) {
      errs.sellingPrice = 'Valid selling price is required'
    }
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  // Submit form
  const handleSaveProduct = async (e) => {
    e.preventDefault()
    if (!validateForm()) return

    try {
      setSaving(true)
      const payload = {
        ...form,
        sellingPrice: Number(form.sellingPrice),
        buyingPrice: Number(form.buyingPrice || 0),
        gstRate: Number(form.gstRate),
        openingStock: Number(form.openingStock || 0),
        currentStock: Number(form.currentStock || 0),
        reorderLevel: Number(form.reorderLevel || 0),
      }

      if (editingId) {
        await productService.updateProduct(editingId, payload)
        setAlertMsg({ type: 'success', text: `Item "${form.name}" updated successfully.` })
      } else {
        await productService.createProduct(payload)
        setAlertMsg({ type: 'success', text: `Item "${form.name}" created successfully.` })
      }

      setModalOpen(false)
      fetchProducts()
    } catch (err) {
      setAlertMsg({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to save product details.',
      })
    } finally {
      setSaving(false)
    }
  }

  // Gross profit & margin calculation helper
  const sellingNum = Number(form.sellingPrice) || 0
  const buyingNum = Number(form.buyingPrice) || 0
  const profitPerUnit = sellingNum - buyingNum
  const marginPct = sellingNum > 0 ? Math.round((profitPerUnit / sellingNum) * 100) : 0

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6 max-w-full min-w-0 overflow-x-hidden animate-fade-in pb-12">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                <Package className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Products & Services Directory
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Item catalogs, barcodes, HSN/SAC codes, pricing & inventory tracking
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
              <span>Add Product / Service</span>
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {alertMsg && (
          <div className="animate-slide-up">
            <Alert type={alertMsg.type} message={alertMsg.text} onClose={() => setAlertMsg(null)} />
          </div>
        )}

        {/* ── TOP KPI SUMMARY CARDS ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-navy-50 text-navy-800 flex items-center justify-center flex-shrink-0">
              <Boxes className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Total Catalog</span>
              <span className="text-lg sm:text-xl font-bold text-slate-900">{stats.totalItems}</span>
              <span className="text-[11px] text-slate-400 block truncate">
                {stats.totalProducts} Goods • {stats.totalServices} Services
              </span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Inventory Value</span>
              <span className="text-lg sm:text-xl font-bold text-slate-900 truncate block">
                {formatINR(stats.totalInventoryValue)}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">At cost valuation</span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Low Stock Alert</span>
              <span className="text-lg sm:text-xl font-bold text-rose-600">{stats.lowStockCount}</span>
              <span className="text-[11px] text-rose-700/80 block truncate">Below reorder safety</span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-slate-500 font-medium block truncate">Active Categories</span>
              <span className="text-lg sm:text-xl font-bold text-slate-900">
                {stats.categories?.length || 0}
              </span>
              <span className="text-[11px] text-slate-400 block truncate">Organized groups</span>
            </div>
          </div>
        </div>

        {/* ── SEARCH & FILTER CONTROLS ──────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Item name, SKU, Barcode, HSN or Category..."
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

            {/* Type Filter Buttons */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto flex-shrink-0 text-xs font-semibold">
              {[
                { id: 'all', label: 'All Items' },
                { id: 'product', label: 'Products' },
                { id: 'service', label: 'Services' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTypeFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    typeFilter === t.id
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Secondary Filter Row: Stock & Category Dropdowns */}
          <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-400 font-medium">Quick Filters:</span>

            {/* Stock Filter */}
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-medium focus:outline-none"
            >
              <option value="all">All Stock Status</option>
              <option value="low">⚠️ Low Stock (Under Reorder)</option>
              <option value="out">🛑 Out of Stock (0)</option>
              <option value="in">✅ In Stock</option>
            </select>

            {/* Category Filter */}
            {stats.categories?.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 font-medium focus:outline-none"
              >
                <option value="all">All Categories</option>
                {stats.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            {(search || typeFilter !== 'all' || categoryFilter !== 'all' || stockFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearch('')
                  setTypeFilter('all')
                  setCategoryFilter('all')
                  setStockFilter('all')
                }}
                className="text-navy-700 hover:underline font-semibold ml-auto text-xs"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* ── PRODUCTS DIRECTORY LIST ───────────────────────────────────────── */}
        {loading ? (
          <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-navy-800" />
            <span>Loading product catalog...</span>
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
            <Package className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800 text-base">No items found</h3>
            <p className="text-xs text-slate-500 mt-1">
              Try adjusting your search query or add your first product or service.
            </p>
            <button
              onClick={handleOpenAdd}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Add Item</span>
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
                      <th className="py-3 px-4 min-w-[200px] whitespace-nowrap">Item & SKU</th>
                      <th className="py-3 px-3 whitespace-nowrap">Category</th>
                      <th className="py-3 px-3 whitespace-nowrap">HSN/SAC</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Selling Price</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Buying Price</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">GST</th>
                      <th className="py-3 px-4 min-w-[140px] whitespace-nowrap">Stock Level</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((item) => {
                      const isService = item.type === 'service'
                      const isLow = item.trackStock && item.currentStock <= item.reorderLevel
                      const isOut = item.trackStock && item.currentStock <= 0

                      return (
                        <tr key={item._id} className="hover:bg-slate-50/80 transition-colors group">
                          <td className="py-3 px-4 align-middle">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                  isService
                                    ? 'bg-slate-100 text-slate-900'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {isService ? <Wrench className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-900 truncate block whitespace-nowrap">
                                  {item.name}
                                </span>
                                <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono whitespace-nowrap">
                                  <span>{item.sku || 'No SKU'}</span>
                                  {item.barcode && (
                                    <>
                                      <span>•</span>
                                      <span>{item.barcode}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium whitespace-nowrap">
                              {item.category}
                            </span>
                          </td>

                          <td className="py-3 px-3 font-mono text-[11px] text-slate-600 align-middle whitespace-nowrap">
                            {item.hsnSac || '—'}
                          </td>

                          <td className="py-3 px-3 text-right font-bold text-slate-900 align-middle whitespace-nowrap">
                            {formatINR(item.sellingPrice)}
                            <span className="text-[10px] text-slate-400 block font-normal">
                              /{item.unit}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-right text-slate-600 align-middle whitespace-nowrap">
                            {item.buyingPrice > 0 ? formatINR(item.buyingPrice) : '—'}
                          </td>

                          <td className="py-3 px-3 text-center align-middle whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded font-semibold text-[10px] bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                              {item.gstRate}%
                            </span>
                          </td>

                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            {isService ? (
                              <span className="text-[11px] text-slate-400 italic">Service (N/A)</span>
                            ) : (
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span
                                    className={`font-bold ${
                                      isOut
                                        ? 'text-rose-600'
                                        : isLow
                                        ? 'text-rose-600'
                                        : 'text-blue-700'
                                    }`}
                                  >
                                    {item.currentStock} {item.unit}
                                  </span>
                                  <span className="text-slate-400 text-[10px]">
                                  Min: {item.reorderLevel}
                                </span>
                              </div>
                              <div className="h-1.5 w-24 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    isOut
                                      ? 'bg-rose-500'
                                      : isLow
                                      ? 'bg-rose-500'
                                      : 'bg-blue-600'
                                  }`}
                                  style={{
                                    width: `${Math.min(
                                      Math.round(
                                        (item.currentStock / (item.reorderLevel * 2 || 1)) * 100
                                      ),
                                      100
                                    )}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenEdit(item)}
                              className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-800 border border-amber-200 rounded-lg transition shadow-2xs"
                              title="Edit item"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(item._id, item.name)}
                              className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                              title="Delete item"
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
              {products.map((item) => {
                const isService = item.type === 'service'
                const isLow = item.trackStock && item.currentStock <= item.reorderLevel
                const isOut = item.trackStock && item.currentStock <= 0

                return (
                  <div
                    key={item._id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            isService
                              ? 'bg-slate-100 text-slate-900'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {isService ? <Wrench className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs sm:text-sm text-slate-900 block truncate">
                            {item.name}
                          </span>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono">
                            <span>{item.sku || 'No SKU'}</span>
                            <span>•</span>
                            <span className="text-slate-600 font-sans">{item.category}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-800 border border-amber-200 rounded-lg transition shadow-2xs"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(item._id, item.name)}
                          className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-800 border border-rose-200 rounded-lg transition shadow-2xs"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Pricing & GST details */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 bg-slate-50 p-2 rounded-lg">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Selling Price</span>
                        <span className="font-bold text-slate-900">{formatINR(item.sellingPrice)}</span>
                        <span className="text-[10px] text-slate-400"> / {item.unit}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Tax Rate</span>
                        <span className="inline-block px-1.5 py-0.5 rounded font-semibold text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                          GST {item.gstRate}%
                        </span>
                        {item.hsnSac && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            HSN: {item.hsnSac}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stock tracker on mobile */}
                    {!isService && item.trackStock && (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Current Stock:</span>
                          <span
                            className={`font-bold ${
                              isOut ? 'text-rose-600' : isLow ? 'text-rose-600' : 'text-blue-700'
                            }`}
                          >
                            {item.currentStock} {item.unit}
                            {isOut ? ' (Out)' : isLow ? ' (Low)' : ''}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isOut ? 'bg-rose-500' : isLow ? 'bg-rose-500' : 'bg-blue-600'
                            }`}
                            style={{
                              width: `${Math.min(
                                Math.round((item.currentStock / (item.reorderLevel * 2 || 1)) * 100),
                                100
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ── ADD / EDIT MODAL DRAWER ───────────────────────────────────────── */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto animate-slide-up">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 flex-shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    {form.type === 'service' ? <Wrench className="h-5 w-5" /> : <Package className="h-5 w-5" />}
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {editingId ? 'Edit Product / Service' : 'Add New Product / Service'}
                    </h2>
                    <p className="text-xs text-slate-500">Configure catalog details, pricing & inventory</p>
                  </div>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body Form */}
              <form onSubmit={handleSaveProduct} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {/* Type Toggle: Product vs Service */}
                <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Catalog Item Type *</span>
                  <div className="flex items-center bg-white p-1 rounded-lg border border-slate-200 shadow-sm text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, type: 'product', trackStock: true })}
                      className={`px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${
                        form.type === 'product'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Package className="h-3.5 w-3.5" />
                      <span>Physical Product</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, type: 'service', trackStock: false })}
                      className={`px-3 py-1.5 rounded transition-all flex items-center gap-1.5 ${
                        form.type === 'service'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Service / Labor</span>
                    </button>
                  </div>
                </div>

                {/* Basic Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="sm:col-span-2">
                    <FormField
                      label="Item / Service Name *"
                      name="name"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Cotton Fabric Roll 100m or Web Development"
                      error={formErrors.name}
                      required
                    />
                  </div>

                  <FormField
                    label="SKU (Stock Keeping Unit)"
                    name="sku"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                    placeholder="PRD-1001"
                  />

                  <FormField
                    label="Barcode (EAN / UPC / Code128)"
                    name="barcode"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="8901234567890"
                  />

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Category
                    </label>
                    <input
                      type="text"
                      list="categories-list"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="input-field text-sm"
                      placeholder="e.g. Raw Materials, Electronics"
                    />
                    <datalist id="categories-list">
                      <option value="Raw Materials" />
                      <option value="Finished Goods" />
                      <option value="Packaging" />
                      <option value="Consumables" />
                      <option value="Professional Services" />
                      <option value="IT Support" />
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Measurement Unit *
                    </label>
                    <select
                      value={form.unit}
                      onChange={(e) => setForm({ ...form, unit: e.target.value })}
                      className="input-field text-sm"
                    >
                      {UNITS.map((u) => (
                        <option key={u.val} value={u.val}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Pricing & GST Section */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <IndianRupee className="h-4 w-4 text-slate-900" />
                    <span>Pricing & GST Taxation</span>
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                      label="Selling Price (₹) *"
                      type="number"
                      step="any"
                      min={0}
                      value={form.sellingPrice}
                      onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                      placeholder="0.00"
                      error={formErrors.sellingPrice}
                      required
                    />

                    <FormField
                      label="Buying / Cost Price (₹)"
                      type="number"
                      step="any"
                      min={0}
                      value={form.buyingPrice}
                      onChange={(e) => setForm({ ...form, buyingPrice: e.target.value })}
                      placeholder="0.00"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GST Tax Rate (%)
                      </label>
                      <select
                        value={form.gstRate}
                        onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                        className="input-field text-sm font-semibold"
                      >
                        {GST_RATES.map((r) => (
                          <option key={r} value={r}>
                            {r}% GST
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        label="HSN / SAC Code"
                        value={form.hsnSac}
                        onChange={(e) => setForm({ ...form, hsnSac: e.target.value })}
                        placeholder="e.g. 5208 or 9982"
                      />

                      {/* Live Margin Indicator */}
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Estimated Profit Margin</span>
                          <span className="font-bold text-slate-900">
                            {profitPerUnit >= 0 ? `+${formatINR(profitPerUnit)}` : formatINR(profitPerUnit)}/unit
                          </span>
                        </div>
                        <span
                          className={`font-bold px-2 py-0.5 rounded text-xs ${
                            marginPct >= 20
                              ? 'bg-blue-50 text-blue-700'
                              : marginPct > 0
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {marginPct}% Margin
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stock Tracking (Products Only) */}
                {form.type === 'product' && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Boxes className="h-4 w-4 text-blue-600" />
                        <span>Inventory Tracking</span>
                      </h3>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.trackStock}
                          onChange={(e) => setForm({ ...form, trackStock: e.target.checked })}
                          className="h-4 w-4 accent-blue-600 rounded"
                        />
                        <span>Enable Stock Tracking</span>
                      </label>
                    </div>

                    {form.trackStock && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <FormField
                          label="Current Stock"
                          type="number"
                          value={form.currentStock}
                          onChange={(e) => setForm({ ...form, currentStock: e.target.value })}
                        />

                        <FormField
                          label="Opening Stock"
                          type="number"
                          value={form.openingStock}
                          onChange={(e) => setForm({ ...form, openingStock: e.target.value })}
                        />

                        <FormField
                          label="Reorder Safety Level"
                          type="number"
                          value={form.reorderLevel}
                          onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                          placeholder="10"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Description */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Description & Specifications (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="input-field text-xs"
                    placeholder="Technical specifications, warranty terms, or notes..."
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
                    <span>{saving ? 'Saving...' : editingId ? 'Update Item' : 'Create Item'}</span>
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

export default ProductsPage
