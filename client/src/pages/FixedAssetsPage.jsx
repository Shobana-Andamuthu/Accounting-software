import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building,
  Calculator,
  Trash2,
  Plus,
  Search,
  Eye,
  Pencil,
  ArrowRightLeft,
  Wrench,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import fixedAssetService from '../services/fixedAssetService'
import {
  AssetFormModal,
  AssetDetailModal,
  TransferAssetModal,
  MaintenanceModal,
  DisposalModal,
  CategoryConfigModal,
  AssetReportsModal,
} from '../components/fixedAssets/FixedAssetsModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const TABS = [
  { id: 'register', label: 'Asset Register', icon: Building },
  { id: 'depreciation', label: 'Depreciation', icon: Calculator },
  { id: 'disposal', label: 'Asset Disposal', icon: Trash2 },
]

const STATUS_BADGES = {
  Active: 'badge badge-success',
  'Under Maintenance': 'badge badge-warning',
  'Fully Depreciated': 'badge badge-info',
  Disposed: 'badge badge-danger',
  Inactive: 'badge badge-neutral',
  Calculated: 'badge badge-warning',
  Posted: 'badge badge-success',
  Reversed: 'badge badge-neutral',
}

const getCurrentFY = () => {
  const d = new Date()
  const yr = d.getFullYear()
  const mo = d.getMonth() + 1
  const startYr = mo >= 4 ? yr : yr - 1
  return `${startYr}-${String((startYr + 1) % 100).padStart(2, '0')}`
}

const FixedAssetsPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'register'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const handleTabChange = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id })
  }

  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({ categories: [], suppliers: [], accounts: [], banks: [], employees: [], eligiblePurchaseBills: [] })
  const [kpis, setKpis] = useState({})
  const [assets, setAssets] = useState([])
  const [assetPagination, setAssetPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [depRecords, setDepRecords] = useState([])
  const [depPagination, setDepPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [allActiveAssets, setAllActiveAssets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Register filters
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [sortBy, setSortBy] = useState('purchaseDate')
  const [sortOrder, setSortOrder] = useState('desc')

  // Depreciation Run & Filters
  const [runPeriodType, setRunPeriodType] = useState('monthly')
  const [runMonth, setRunMonth] = useState(new Date().toISOString().slice(0, 7))
  const [runFY, setRunFY] = useState(getCurrentFY())
  const [depStatusFilter, setDepStatusFilter] = useState('all')
  const [depSummaryMsg, setDepSummaryMsg] = useState('')
  const [calculatingDep, setCalculatingDep] = useState(false)

  // Modals
  const [formModal, setFormModal] = useState({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
  const [pendingDocs, setPendingDocs] = useState([])
  const [detailModal, setDetailModal] = useState({ open: false, asset: null, depHistory: [] })
  const [transferModal, setTransferModal] = useState({ open: false, asset: null, form: {}, saving: false, err: '' })
  const [maintModal, setMaintModal] = useState({ open: false, asset: null, form: {}, saving: false, err: '' })
  const [disposalModal, setDisposalModal] = useState({ open: false, form: {}, saving: false, err: '' })
  const [pendingDisposalDoc, setPendingDisposalDoc] = useState(null)
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [reportsModal, setReportsModal] = useState({ open: false, data: null })
  const [confirmDlg, setConfirmDlg] = useState({ open: false, title: '', message: '', onConfirm: null, saving: false })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3200)
    return () => clearTimeout(t)
  }, [success])

  const loadLookupsAndKpis = useCallback(async () => {
    try {
      const [lk, kp, actRes] = await Promise.all([
        fixedAssetService.getLookups(),
        fixedAssetService.getKpis(),
        fixedAssetService.getAssets({ limit: 100, status: 'all' }),
      ])
      setLookups(lk.data?.data || {})
      setKpis(kp.data?.data?.kpis || {})
      setAllActiveAssets(actRes.data?.data?.records || [])
    } catch {
      // Non-blocking
    }
  }, [])

  const fetchAssets = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const effStatus = activeTab === 'disposal' ? 'Disposed' : statusFilter
        const res = await fixedAssetService.getAssets({
          page,
          limit: 15,
          search: search.trim() || undefined,
          category: categoryFilter,
          status: effStatus,
          depreciationMethod: methodFilter,
          sortBy,
          sortOrder,
        })
        setAssets(res.data?.data?.records || [])
        setAssetPagination(res.data?.data?.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        if (res.data?.data?.kpis) setKpis(res.data.data.kpis)
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load fixed assets.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, search, categoryFilter, statusFilter, methodFilter, sortBy, sortOrder]
  )

  const fetchDepreciations = useCallback(
    async (page = 1) => {
      setLoading(true)
      setError('')
      try {
        const res = await fixedAssetService.getDepreciations({
          page,
          limit: 15,
          search: search.trim() || undefined,
          status: depStatusFilter,
        })
        setDepRecords(res.data?.data?.records || [])
        setDepPagination(res.data?.data?.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load depreciation entries.')
      } finally {
        setLoading(false)
      }
    },
    [search, depStatusFilter]
  )

  useEffect(() => {
    loadLookupsAndKpis()
  }, [loadLookupsAndKpis])

  useEffect(() => {
    if (activeTab === 'depreciation') {
      fetchDepreciations(1)
    } else {
      fetchAssets(1)
    }
  }, [activeTab, fetchAssets, fetchDepreciations])

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10)
    const defaultCat = (lookups.categories || []).find((c) => c.isDepreciable) || (lookups.categories || [])[0]
    setPendingDocs([])
    setFormModal({
      open: true,
      editing: null,
      form: {
        name: '',
        category: defaultCat?._id || '',
        purchaseDate: today,
        putToUseDate: today,
        purchaseCost: '',
        residualValue: '0',
        usefulLifeYears: defaultCat?.defaultUsefulLifeYears ?? 5,
        depreciationMethod: defaultCat?.defaultDepreciationMethod || 'SLM',
        depreciationRatePct: defaultCat?.defaultDepreciationRatePct ?? 15,
        proratePolicy: 'actual_days',
        supplier: '',
        location: '',
        department: '',
        assignedEmployee: '',
        serialNumber: '',
        postAcquisitionToAccounting: false,
        acquisitionPaymentMode: 'payable',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const openEditModal = (asset) => {
    setPendingDocs([])
    setFormModal({
      open: true,
      editing: asset,
      form: {
        name: asset.name || '',
        description: asset.description || '',
        category: asset.category?._id || asset.category || '',
        purchaseDate: asset.purchaseDate ? String(asset.purchaseDate).slice(0, 10) : '',
        putToUseDate: asset.putToUseDate ? String(asset.putToUseDate).slice(0, 10) : '',
        purchaseCost: asset.purchaseCost ?? '',
        residualValue: asset.residualValue ?? 0,
        usefulLifeYears: asset.usefulLifeYears ?? 5,
        depreciationMethod: asset.depreciationMethod || 'SLM',
        depreciationRatePct: asset.depreciationRatePct ?? 0,
        proratePolicy: asset.proratePolicy || 'actual_days',
        supplier: asset.supplier?._id || asset.supplier || '',
        supplierName: asset.supplierName || '',
        vendorInvoiceNo: asset.vendorInvoiceNo || '',
        location: asset.location || '',
        department: asset.department || '',
        assignedEmployee: asset.assignedEmployee?._id || asset.assignedEmployee || '',
        serialNumber: asset.serialNumber || '',
        warrantyExpiry: asset.warrantyExpiry ? String(asset.warrantyExpiry).slice(0, 10) : '',
        warrantyProvider: asset.warrantyProvider || '',
        status: asset.status || 'Active',
      },
      errors: {},
      saving: false,
      err: '',
    })
  }

  const handleSaveAsset = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!String(formModal.form.name || '').trim()) errs.name = 'Asset name is required'
    if (!formModal.form.category) errs.category = 'Category is required'
    if (!(Number(formModal.form.purchaseCost) > 0)) errs.purchaseCost = 'Purchase cost must be > 0'
    if (Object.keys(errs).length > 0) {
      setFormModal((p) => ({ ...p, errors: errs }))
      return
    }

    setFormModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      let savedAsset
      if (formModal.editing) {
        const res = await fixedAssetService.updateAsset(formModal.editing._id, formModal.form)
        savedAsset = res.data?.data?.record
      } else {
        const res = await fixedAssetService.createAsset(formModal.form)
        savedAsset = res.data?.data?.record
        if (savedAsset?._id && pendingDocs.length > 0) {
          for (const doc of pendingDocs) {
            await fixedAssetService.uploadAttachment(savedAsset._id, doc)
          }
        }
      }
      setFormModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })
      setSuccess(formModal.editing ? `Updated asset ${savedAsset?.assetCode || ''}` : `Registered asset ${savedAsset?.assetCode || ''}`)
      await Promise.all([loadLookupsAndKpis(), fetchAssets(assetPagination.page)])
    } catch (err) {
      setFormModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save fixed asset.' }))
    }
  }

  const handleOpenDetail = async (id) => {
    try {
      const res = await fixedAssetService.getAssetById(id)
      setDetailModal({
        open: true,
        asset: res.data?.data?.record,
        depHistory: res.data?.data?.depreciationHistory || [],
      })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load asset details.')
    }
  }

  const handleSaveTransfer = async (e) => {
    e.preventDefault()
    setTransferModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      await fixedAssetService.transferAsset(transferModal.asset._id, transferModal.form)
      const assetId = transferModal.asset._id
      setTransferModal({ open: false, asset: null, form: {}, saving: false, err: '' })
      setSuccess('Asset movement & custodian assignment updated.')
      await Promise.all([loadLookupsAndKpis(), fetchAssets(assetPagination.page)])
      if (detailModal.open && detailModal.asset?._id === assetId) {
        await handleOpenDetail(assetId)
      }
    } catch (err) {
      setTransferModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Transfer failed.' }))
    }
  }

  const handleSaveMaintenance = async (e) => {
    e.preventDefault()
    setMaintModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      await fixedAssetService.recordMaintenance(maintModal.asset._id, maintModal.form)
      const assetId = maintModal.asset._id
      setMaintModal({ open: false, asset: null, form: {}, saving: false, err: '' })
      setSuccess('Maintenance record logged.')
      await Promise.all([loadLookupsAndKpis(), fetchAssets(assetPagination.page)])
      if (detailModal.open && detailModal.asset?._id === assetId) {
        await handleOpenDetail(assetId)
      }
    } catch (err) {
      setMaintModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Maintenance log failed.' }))
    }
  }

  const handleCalculateDepreciation = async () => {
    setCalculatingDep(true)
    setError('')
    setDepSummaryMsg('')
    try {
      const res = await fixedAssetService.calculateDepreciation({
        periodType: runPeriodType,
        month: runPeriodType === 'monthly' ? runMonth : undefined,
        financialYear: runPeriodType === 'yearly' ? runFY : undefined,
        saveDrafts: true,
      })
      const data = res.data?.data || {}
      setSuccess(res.data?.message || 'Depreciation calculated.')
      if ((data.skipped || []).length > 0) {
        setDepSummaryMsg(
          `Skipped ${data.skipped.length} asset(s): ` +
            data.skipped.slice(0, 3).map((s) => `${s.assetCode} (${s.reason})`).join('; ')
        )
      }
      await fetchDepreciations(1)
    } catch (err) {
      setError(err?.response?.data?.message || 'Depreciation calculation failed.')
    } finally {
      setCalculatingDep(false)
    }
  }

  const handlePostDepreciation = (dep) => {
    setConfirmDlg({
      open: true,
      title: `Post Depreciation ${dep.depreciationNumber}`,
      message: `Post ${formatINR(dep.depreciationAmount)} (${dep.method}) for ${dep.assetCode} (${dep.periodKey}) to Accounting Ledger?`,
      saving: false,
      onConfirm: async () => {
        await fixedAssetService.postDepreciation(dep._id)
        setSuccess(`Depreciation ${dep.depreciationNumber} posted cleanly.`)
        await Promise.all([loadLookupsAndKpis(), fetchDepreciations(depPagination.page)])
      },
    })
  }

  const handleBatchPost = () => {
    const calculatedIds = depRecords.filter((d) => d.status === 'Calculated').map((d) => d._id)
    if (calculatedIds.length === 0) return
    setConfirmDlg({
      open: true,
      title: `Post ${calculatedIds.length} Calculated Entries`,
      message: `Post all ${calculatedIds.length} calculated depreciation entry(ies) visible on this page to Accounting Ledger?`,
      saving: false,
      onConfirm: async () => {
        const res = await fixedAssetService.batchPostDepreciation(calculatedIds)
        setSuccess(res.data?.message || 'Batch depreciation posted.')
        await Promise.all([loadLookupsAndKpis(), fetchDepreciations(depPagination.page)])
      },
    })
  }

  const handleReverseDepreciation = (dep) => {
    setConfirmDlg({
      open: true,
      title: `Reverse Depreciation ${dep.depreciationNumber}`,
      message: `Create a balancing reversal journal for ${dep.depreciationNumber} (${formatINR(dep.depreciationAmount)}) and restore ${dep.assetCode} book value?`,
      saving: false,
      onConfirm: async () => {
        await fixedAssetService.reverseDepreciation(dep._id)
        setSuccess(`Depreciation ${dep.depreciationNumber} reversed cleanly.`)
        await Promise.all([loadLookupsAndKpis(), fetchDepreciations(depPagination.page)])
      },
    })
  }

  const handleConfirmDisposal = async () => {
    setDisposalModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await fixedAssetService.disposeAsset(disposalModal.form.assetId, disposalModal.form)
      if (pendingDisposalDoc && disposalModal.form.assetId) {
        await fixedAssetService.uploadAttachment(disposalModal.form.assetId, pendingDisposalDoc)
      }
      setDisposalModal({ open: false, form: {}, saving: false, err: '' })
      setPendingDisposalDoc(null)
      setSuccess(res.data?.message || 'Asset disposed cleanly.')
      await Promise.all([loadLookupsAndKpis(), fetchAssets(1)])
    } catch (err) {
      setDisposalModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Disposal failed.' }))
    }
  }

  const handleOpenReports = async () => {
    try {
      const res = await fixedAssetService.getReports()
      setReportsModal({ open: true, data: res.data?.data })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load asset reports.')
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              Fixed Assets Management
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Asset Register, SLM / WDV Depreciation Schedules &amp; Balanced Disposal Accounting
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleOpenReports} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4" /> Asset Reports
            </button>
            {canApprove && (
              <button type="button" onClick={() => setCatModalOpen(true)} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-4 w-4" /> Categories
              </button>
            )}
            {canApprove && activeTab === 'disposal' ? (
              <button
                type="button"
                onClick={() => {
                  setPendingDisposalDoc(null)
                  setDisposalModal({
                    open: true,
                    form: {
                      assetId: '',
                      disposalDate: new Date().toISOString().slice(0, 10),
                      disposalReason: 'Sold',
                      settlementMode: 'bank',
                      disposalProceeds: '0',
                    },
                    saving: false,
                    err: '',
                  })
                }}
                className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-4 w-4" /> Dispose Asset
              </button>
            ) : (
              <button type="button" onClick={openCreateModal} className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Register Asset
              </button>
            )}
          </div>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* 6 KPI Summary Cards */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Total Asset Cost</p>
            <p className="text-base sm:text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatINR(kpis.totalAssetCost || 0)}</p>
          </div>
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Accumulated Dep.</p>
            <p className="text-base sm:text-lg font-bold text-amber-700 mt-1 tabular-nums">{formatINR(kpis.accumulatedDepreciation || 0)}</p>
          </div>
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Current Net Book</p>
            <p className="text-base sm:text-lg font-bold text-emerald-700 mt-1 tabular-nums">{formatINR(kpis.currentNetBookValue || 0)}</p>
          </div>
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Active Assets</p>
            <p className="text-base sm:text-lg font-bold text-navy-800 mt-1 tabular-nums">{kpis.activeAssets || 0}</p>
          </div>
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Fully Depreciated</p>
            <p className="text-base sm:text-lg font-bold text-indigo-700 mt-1 tabular-nums">{kpis.fullyDepreciatedAssets || 0}</p>
          </div>
          <div className="card p-3.5 min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">Disposed Assets</p>
            <p className="text-base sm:text-lg font-bold text-rose-700 mt-1 tabular-nums">{kpis.disposedAssets || 0}</p>
          </div>
        </div>

        {/* 3 Submodule Tabs */}
        <div className="card p-1.5 flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active ? 'bg-navy-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Tab-Specific Controls & Filters */}
        {activeTab === 'depreciation' ? (
          <div className="card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 flex-1">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search DEP #, asset..."
                    className="input-field pl-9 py-2 text-xs sm:text-sm"
                  />
                </div>
                <select value={runPeriodType} onChange={(e) => setRunPeriodType(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                  <option value="monthly">Monthly Run</option>
                  <option value="yearly">Yearly Run (FY)</option>
                </select>
                {runPeriodType === 'monthly' ? (
                  <input
                    type="month"
                    value={runMonth}
                    onChange={(e) => setRunMonth(e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                ) : (
                  <input
                    type="text"
                    value={runFY}
                    onChange={(e) => setRunFY(e.target.value)}
                    placeholder="YYYY-YY (e.g., 2026-27)"
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                )}
                <select value={depStatusFilter} onChange={(e) => setDepStatusFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                  <option value="all">All Statuses</option>
                  <option value="Calculated">Calculated (Pending Post)</option>
                  <option value="Posted">Posted</option>
                  <option value="Reversed">Reversed</option>
                </select>
              </div>
              {canApprove && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={calculatingDep}
                    onClick={handleCalculateDepreciation}
                    className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5" /> {calculatingDep ? 'Calculating...' : 'Calculate Period Dep.'}
                  </button>
                  {depRecords.some((d) => d.status === 'Calculated') && (
                    <button type="button" onClick={handleBatchPost} className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Post All Calculated
                    </button>
                  )}
                </div>
              )}
            </div>
            {depSummaryMsg && <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">{depSummaryMsg}</p>}
          </div>
        ) : (
          <div className="card p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search FA #, name, serial #, location, dept..."
                  className="input-field pl-9 py-2 text-xs sm:text-sm"
                />
              </div>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Categories</option>
                {(lookups.categories || []).map((c) => (
                  <option key={c._id} value={c.name}>{c.name}</option>
                ))}
              </select>
              {activeTab === 'register' && (
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                  <option value="all">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Under Maintenance">Under Maintenance</option>
                  <option value="Fully Depreciated">Fully Depreciated</option>
                  <option value="Disposed">Disposed</option>
                  <option value="Inactive">Inactive</option>
                </select>
              )}
              <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Methods</option>
                <option value="SLM">SLM</option>
                <option value="WDV">WDV</option>
                <option value="None">Non-Depreciable</option>
              </select>
              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [sb, so] = e.target.value.split(':')
                  setSortBy(sb)
                  setSortOrder(so)
                }}
                className="input-field py-2 text-xs sm:text-sm"
              >
                <option value="purchaseDate:desc">Newest Purchase</option>
                <option value="purchaseDate:asc">Oldest Purchase</option>
                <option value="purchaseCost:desc">Highest Cost</option>
                <option value="currentBookValue:desc">Highest Book Value</option>
                <option value="assetCode:asc">Asset Code (A-Z)</option>
              </select>
            </div>
          </div>
        )}

        {/* Content List / Table */}
        {loading ? (
          <div className="card py-14 flex items-center justify-center">
            <LoadingSpinner text="Loading fixed asset data..." />
          </div>
        ) : activeTab === 'depreciation' ? (
          <div className="card overflow-hidden">
            {depRecords.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                No depreciation entries found. Select a period above and click <strong>Calculate Period Dep.</strong>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100">
                  {depRecords.map((d) => (
                    <div key={d._id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{d.depreciationNumber} · {d.assetCode}</span>
                        <span className={STATUS_BADGES[d.status] || 'badge badge-neutral'}>{d.status}</span>
                      </div>
                      <p className="font-medium text-slate-800 truncate">{d.assetName}</p>
                      <div className="flex justify-between text-slate-600">
                        <span>{d.periodKey} ({d.method})</span>
                        <span className="font-bold text-amber-700">{formatINR(d.depreciationAmount)}</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Open: {formatINR(d.openingBookValue)}</span>
                        <span>Close: {formatINR(d.closingBookValue)}</span>
                      </div>
                      {canApprove && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {d.status === 'Calculated' && (
                            <button type="button" onClick={() => handlePostDepreciation(d)} className="btn-primary text-[11px] py-1 px-2.5">
                              Post to Ledger
                            </button>
                          )}
                          {d.status === 'Posted' && (
                            <button type="button" onClick={() => handleReverseDepreciation(d)} className="btn-secondary text-[11px] py-1 px-2.5">
                              Reverse
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3">Dep #</th>
                        <th className="p-3">Asset</th>
                        <th className="p-3">Period</th>
                        <th className="p-3">Method</th>
                        <th className="p-3 text-right">Opening Book</th>
                        <th className="p-3 text-right">Depreciation</th>
                        <th className="p-3 text-right">Closing Book</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {depRecords.map((d) => (
                        <tr key={d._id} className="hover:bg-slate-50/70">
                          <td className="p-3 font-mono font-semibold">{d.depreciationNumber}</td>
                          <td className="p-3">
                            <p className="font-semibold text-slate-900">{d.assetCode}</p>
                            <p className="text-[11px] text-slate-500">{d.assetName}</p>
                          </td>
                          <td className="p-3">{d.periodKey}</td>
                          <td className="p-3">{d.method} ({d.ratePct}%)</td>
                          <td className="p-3 text-right tabular-nums">{formatINR(d.openingBookValue)}</td>
                          <td className="p-3 text-right font-bold text-amber-700 tabular-nums">{formatINR(d.depreciationAmount)}</td>
                          <td className="p-3 text-right font-semibold text-navy-800 tabular-nums">{formatINR(d.closingBookValue)}</td>
                          <td className="p-3">
                            <span className={STATUS_BADGES[d.status] || 'badge badge-neutral'}>{d.status}</span>
                            {d.journalEntryId?.entryNumber && (
                              <span className="block text-[10px] text-slate-500 mt-0.5">{d.journalEntryId.entryNumber}</span>
                            )}
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            {canApprove && d.status === 'Calculated' && (
                              <button
                                type="button"
                                onClick={() => handlePostDepreciation(d)}
                                className="btn-primary text-[11px] py-1 px-2.5 inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Post
                              </button>
                            )}
                            {canApprove && d.status === 'Posted' && (
                              <button
                                type="button"
                                onClick={() => handleReverseDepreciation(d)}
                                className="btn-secondary text-[11px] py-1 px-2.5 inline-flex items-center gap-1"
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> Reverse
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Page {depPagination.page} of {depPagination.totalPages} · {depPagination.total} record(s)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={depPagination.page <= 1}
                      onClick={() => fetchDepreciations(depPagination.page - 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={depPagination.page >= depPagination.totalPages}
                      onClick={() => fetchDepreciations(depPagination.page + 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="card overflow-hidden">
            {assets.length === 0 ? (
              <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                {activeTab === 'disposal'
                  ? 'No disposed fixed assets yet.'
                  : 'No fixed assets registered yet. Click Register Asset to add one.'}
              </div>
            ) : (
              <>
                {/* Mobile Cards (< 768px) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {assets.map((a) => (
                    <div key={a._id} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-navy-800">{a.assetCode}</span>
                        <span className={STATUS_BADGES[a.status] || 'badge badge-neutral'}>{a.status}</span>
                      </div>
                      <p className="font-semibold text-slate-900">{a.name}</p>
                      <p className="text-slate-500">
                        {a.categoryName} · {a.depreciationMethod} · {a.location || a.department || 'Unassigned'}
                      </p>
                      <div className="flex justify-between text-slate-700">
                        <span>Cost: <strong>{formatINR(a.purchaseCost)}</strong></span>
                        {a.status === 'Disposed' ? (
                          <span>
                            {a.disposal?.disposalType === 'gain' ? 'Gain' : 'Loss'}:{' '}
                            <strong>{formatINR(Math.abs(a.disposal?.profitOrLoss || 0))}</strong>
                          </span>
                        ) : (
                          <span>Book: <strong className="text-emerald-700">{formatINR(a.currentBookValue)}</strong></span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button type="button" onClick={() => handleOpenDetail(a._id)} className="btn-secondary text-[11px] py-1 px-2.5">
                          View Details
                        </button>
                        {a.status !== 'Disposed' && (
                          <>
                            <button type="button" onClick={() => openEditModal(a)} className="btn-secondary text-[11px] py-1 px-2.5">
                              Edit
                            </button>
                            {canApprove && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingDisposalDoc(null)
                                  setDisposalModal({
                                    open: true,
                                    form: {
                                      assetId: a._id,
                                      disposalDate: new Date().toISOString().slice(0, 10),
                                      disposalReason: 'Sold',
                                      settlementMode: 'bank',
                                      disposalProceeds: '0',
                                    },
                                    saving: false,
                                    err: '',
                                  })
                                }}
                                className="btn-secondary text-[11px] py-1 px-2.5 text-rose-700"
                              >
                                Dispose
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= 768px) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3">Asset # / Name</th>
                        <th className="p-3">Category / Method</th>
                        <th className="p-3">Location / Custodian</th>
                        <th className="p-3 text-right">Original Cost</th>
                        <th className="p-3 text-right">Accum. Dep</th>
                        <th className="p-3 text-right">
                          {activeTab === 'disposal' ? 'Proceeds / Gain-Loss' : 'Book Value'}
                        </th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {assets.map((a) => (
                        <tr key={a._id} className="hover:bg-slate-50/70">
                          <td className="p-3">
                            <p className="font-mono font-bold text-navy-800">{a.assetCode}</p>
                            <p className="font-semibold text-slate-900">{a.name}</p>
                            <p className="text-[11px] text-slate-500">{formatDate(a.purchaseDate)}</p>
                          </td>
                          <td className="p-3">
                            <p className="font-medium text-slate-800">{a.categoryName}</p>
                            <p className="text-[11px] text-slate-500">
                              {a.depreciationMethod} {a.isDepreciable ? `· ${a.usefulLifeYears}y / ${a.depreciationRatePct}%` : ''}
                            </p>
                          </td>
                          <td className="p-3">
                            <p className="text-slate-800">{a.location || '—'}</p>
                            <p className="text-[11px] text-slate-500">
                              {a.department || 'General'} {a.assignedEmployeeName ? `· ${a.assignedEmployeeName}` : ''}
                            </p>
                          </td>
                          <td className="p-3 text-right tabular-nums font-medium">{formatINR(a.purchaseCost)}</td>
                          <td className="p-3 text-right tabular-nums text-amber-700">{formatINR(a.accumulatedDepreciation)}</td>
                          <td className="p-3 text-right tabular-nums">
                            {a.status === 'Disposed' ? (
                              <div>
                                <p className="font-semibold text-slate-900">{formatINR(a.disposal?.disposalProceeds || 0)}</p>
                                <p className={`text-[11px] font-bold ${(a.disposal?.profitOrLoss || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                  {(a.disposal?.profitOrLoss || 0) >= 0 ? 'Gain' : 'Loss'}: {formatINR(Math.abs(a.disposal?.profitOrLoss || 0))}
                                </p>
                              </div>
                            ) : (
                              <span className="font-bold text-emerald-700">{formatINR(a.currentBookValue)}</span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className={STATUS_BADGES[a.status] || 'badge badge-neutral'}>{a.status}</span>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              title="View Details & Schedule"
                              onClick={() => handleOpenDetail(a._id)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {a.status !== 'Disposed' && (
                              <>
                                <button
                                  type="button"
                                  title="Edit Asset"
                                  onClick={() => openEditModal(a)}
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Transfer / Assign"
                                  onClick={() =>
                                    setTransferModal({
                                      open: true,
                                      asset: a,
                                      form: {
                                        toLocation: a.location || '',
                                        toDepartment: a.department || '',
                                        toEmployee: a.assignedEmployee?._id || a.assignedEmployee || '',
                                        reason: '',
                                      },
                                      saving: false,
                                      err: '',
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                                >
                                  <ArrowRightLeft className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Record Maintenance"
                                  onClick={() =>
                                    setMaintModal({
                                      open: true,
                                      asset: a,
                                      form: {
                                        maintenanceDate: new Date().toISOString().slice(0, 10),
                                        description: '',
                                        vendorName: '',
                                        cost: '0',
                                        setStatus: '',
                                      },
                                      saving: false,
                                      err: '',
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                                >
                                  <Wrench className="h-4 w-4" />
                                </button>
                                {canApprove && (
                                  <button
                                    type="button"
                                    title="Dispose Asset"
                                    onClick={() => {
                                      setPendingDisposalDoc(null)
                                      setDisposalModal({
                                        open: true,
                                        form: {
                                          assetId: a._id,
                                          disposalDate: new Date().toISOString().slice(0, 10),
                                          disposalReason: 'Sold',
                                          settlementMode: 'bank',
                                          disposalProceeds: '0',
                                        },
                                        saving: false,
                                        err: '',
                                      })
                                    }}
                                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                  <span>
                    Page {assetPagination.page} of {assetPagination.totalPages} · {assetPagination.total} asset(s)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={assetPagination.page <= 1}
                      onClick={() => fetchAssets(assetPagination.page - 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={assetPagination.page >= assetPagination.totalPages}
                      onClick={() => fetchAssets(assetPagination.page + 1)}
                      className="btn-secondary py-1 px-2.5 disabled:opacity-40"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <AssetFormModal
        open={formModal.open}
        editing={formModal.editing}
        form={formModal.form}
        setForm={(updater) =>
          setFormModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))
        }
        errors={formModal.errors}
        errMsg={formModal.err}
        saving={formModal.saving}
        lookups={lookups}
        pendingDocs={pendingDocs}
        setPendingDocs={setPendingDocs}
        onClose={() => setFormModal({ open: false, editing: null, form: {}, errors: {}, saving: false, err: '' })}
        onSubmit={handleSaveAsset}
      />

      <AssetDetailModal
        open={detailModal.open}
        asset={detailModal.asset}
        depreciationHistory={detailModal.depHistory}
        onClose={() => setDetailModal({ open: false, asset: null, depHistory: [] })}
        onOpenTransfer={(a) =>
          setTransferModal({
            open: true,
            asset: a,
            form: {
              toLocation: a.location || '',
              toDepartment: a.department || '',
              toEmployee: a.assignedEmployee?._id || a.assignedEmployee || '',
              reason: '',
            },
            saving: false,
            err: '',
          })
        }
        onOpenMaintenance={(a) =>
          setMaintModal({
            open: true,
            asset: a,
            form: {
              maintenanceDate: new Date().toISOString().slice(0, 10),
              description: '',
              vendorName: '',
              cost: '0',
              setStatus: '',
            },
            saving: false,
            err: '',
          })
        }
        onRefreshAsset={handleOpenDetail}
      />

      <TransferAssetModal
        open={transferModal.open}
        asset={transferModal.asset}
        form={transferModal.form}
        setForm={(updater) =>
          setTransferModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))
        }
        saving={transferModal.saving}
        errMsg={transferModal.err}
        employees={lookups.employees}
        onClose={() => setTransferModal({ open: false, asset: null, form: {}, saving: false, err: '' })}
        onSubmit={handleSaveTransfer}
      />

      <MaintenanceModal
        open={maintModal.open}
        asset={maintModal.asset}
        form={maintModal.form}
        setForm={(updater) =>
          setMaintModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))
        }
        saving={maintModal.saving}
        errMsg={maintModal.err}
        onClose={() => setMaintModal({ open: false, asset: null, form: {}, saving: false, err: '' })}
        onSubmit={handleSaveMaintenance}
      />

      <DisposalModal
        open={disposalModal.open}
        assetsList={allActiveAssets}
        banks={lookups.banks}
        form={disposalModal.form}
        setForm={(updater) =>
          setDisposalModal((p) => ({ ...p, form: typeof updater === 'function' ? updater(p.form) : updater }))
        }
        pendingDisposalDoc={pendingDisposalDoc}
        setPendingDisposalDoc={setPendingDisposalDoc}
        saving={disposalModal.saving}
        errMsg={disposalModal.err}
        onClose={() => setDisposalModal({ open: false, form: {}, saving: false, err: '' })}
        onSubmit={handleConfirmDisposal}
      />

      <CategoryConfigModal
        open={catModalOpen}
        categories={lookups.categories}
        accounts={lookups.accounts}
        onClose={() => setCatModalOpen(false)}
        onSaved={loadLookupsAndKpis}
      />

      <AssetReportsModal
        open={reportsModal.open}
        reports={reportsModal.data}
        onClose={() => setReportsModal({ open: false, data: null })}
      />

      {/* Confirmation Dialog */}
      {confirmDlg.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmDlg.title}</h3>
            <p className="text-xs sm:text-sm text-slate-600">{confirmDlg.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={confirmDlg.saving}
                onClick={() => setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })}
                className="btn-secondary text-xs py-2 px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmDlg.saving}
                onClick={async () => {
                  setConfirmDlg((p) => ({ ...p, saving: true }))
                  try {
                    await confirmDlg.onConfirm()
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  } catch (err) {
                    setError(err?.response?.data?.message || 'Operation failed.')
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  }
                }}
                className="btn-primary text-xs py-2 px-4"
              >
                {confirmDlg.saving ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default FixedAssetsPage
