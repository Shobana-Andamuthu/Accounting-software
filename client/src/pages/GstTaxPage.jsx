import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  FileSpreadsheet,
  FileCheck2,
  Truck,
  Percent,
  BadgeIndianRupee,
  Plus,
  RefreshCw,
  Search,
  Send,
  Eye,
  Download,
  RotateCcw,
  CheckCircle2,
  SlidersHorizontal,
  XCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import gstService from '../services/gstService'
import {
  ManualGstModal,
  ItcClassifyModal,
  PrepareEinvoiceModal,
  EinvoiceDetailModal,
  PrepareEwayModal,
  ExtendEwayModal,
  TaxRuleModal,
  RecordTdsTcsModal,
  GstReportsModal,
} from '../components/gst/GstModals'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

const TABS = [
  { id: 'gst', label: 'GST Management', icon: FileSpreadsheet },
  { id: 'einvoice', label: 'E-Invoice', icon: FileCheck2 },
  { id: 'ewaybill', label: 'E-Way Bill', icon: Truck },
  { id: 'tds', label: 'TDS Management', icon: Percent },
  { id: 'tcs', label: 'TCS Management', icon: BadgeIndianRupee },
]

const BADGE_CLASSES = {
  output: 'badge badge-info',
  input: 'badge badge-success',
  eligible: 'badge badge-success',
  ineligible: 'badge badge-warning',
  blocked_17_5: 'badge badge-danger',
  not_applicable: 'badge badge-neutral',
  Generated: 'badge badge-success',
  Extended: 'badge badge-info',
  Ready: 'badge badge-info',
  Draft: 'badge badge-neutral',
  'Pending Portal Integration': 'badge badge-warning',
  Failed: 'badge badge-danger',
  Cancelled: 'badge badge-neutral',
  Deducted: 'badge badge-warning',
  Collected: 'badge badge-warning',
  Deposited: 'badge badge-success',
  Reversed: 'badge badge-neutral',
}

const GstTaxPage = () => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = TABS.some((t) => t.id === urlTab) ? urlTab : 'gst'

  const [activeTab, setActiveTab] = useState(validTab)
  useEffect(() => {
    if (urlTab && TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const isAdmin = ['super_admin', 'admin'].includes(user?.role)
  const canApprove = ['super_admin', 'admin', 'accountant'].includes(user?.role)

  const [lookups, setLookups] = useState({
    companies: [],
    customers: [],
    suppliers: [],
    salesInvoices: [],
    purchaseBills: [],
    taxSlabs: [],
    rules: [],
    portalStatus: null,
  })
  const [kpis, setKpis] = useState({})
  const [records, setRecords] = useState([])
  const [tabSummary, setTabSummary] = useState({})
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [directionFilter, setDirectionFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fyFilter, setFyFilter] = useState('all')
  const [quarterFilter, setQuarterFilter] = useState('all')
  const [taxPeriodFilter, setTaxPeriodFilter] = useState('')
  const [tdsSubView, setTdsSubView] = useState('transactions') // 'transactions' | 'rules'

  // Modals
  const [manualGstModal, setManualGstModal] = useState({ open: false, form: {}, errors: {}, saving: false, err: '' })
  const [itcModal, setItcModal] = useState({ open: false, doc: null, form: {}, saving: false })
  const [prepEinvModal, setPrepEinvModal] = useState({ open: false, form: {}, saving: false, err: '' })
  const [viewEinvModal, setViewEinvModal] = useState({ open: false, record: null })
  const [prepEwbModal, setPrepEwbModal] = useState({ open: false, form: {}, saving: false, err: '' })
  const [extendEwbModal, setExtendEwbModal] = useState({ open: false, record: null, form: {}, saving: false })
  const [ruleModal, setRuleModal] = useState({ open: false, editing: null, form: {}, saving: false, err: '' })
  const [tdsTcsModal, setTdsTcsModal] = useState({ open: false, form: {}, preview: null, saving: false, err: '' })
  const [reportsModal, setReportsModal] = useState({ open: false, data: null })
  const [confirmDlg, setConfirmDlg] = useState({ open: false, title: '', message: '', onConfirm: null, saving: false })

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => setSuccess(''), 3000)
    return () => clearTimeout(t)
  }, [success])

  const loadLookupsAndKpis = useCallback(async () => {
    try {
      const [lkRes, kpiRes] = await Promise.all([gstService.getLookups(), gstService.getKpis()])
      setLookups(lkRes.data?.data || {})
      setKpis(kpiRes.data?.data?.kpis || {})
    } catch {
      // Non-blocking initial load
    }
  }, [])

  useEffect(() => {
    loadLookupsAndKpis()
  }, [loadLookupsAndKpis])

  const fetchTabRecords = useCallback(
    async (pageNum = 1) => {
      setLoading(true)
      setError('')
      try {
        const params = {
          page: pageNum,
          limit: 15,
          search: search.trim(),
          direction: directionFilter,
          status: statusFilter,
          financialYear: fyFilter,
          quarter: quarterFilter,
          taxPeriod: taxPeriodFilter || 'all',
        }

        let res
        if (activeTab === 'gst') {
          res = await gstService.getTransactions(params)
        } else if (activeTab === 'einvoice') {
          res = await gstService.getEinvoices(params)
        } else if (activeTab === 'ewaybill') {
          res = await gstService.getEwayBills(params)
        } else {
          const cat = activeTab === 'tcs' ? 'TCS' : 'TDS'
          if (tdsSubView === 'rules') {
            res = await gstService.getRules({ ruleType: cat })
            setRecords(res.data?.data?.records || [])
            setPagination({ total: (res.data?.data?.records || []).length, page: 1, limit: 50, totalPages: 1 })
            setLoading(false)
            return
          }
          res = await gstService.getTdsTcs({ ...params, taxCategory: cat })
        }

        const d = res.data?.data || {}
        setRecords(d.records || [])
        setPagination(d.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 })
        setTabSummary(d.summary || {})
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load GST & Tax records.')
      } finally {
        setLoading(false)
      }
    },
    [activeTab, tdsSubView, search, directionFilter, statusFilter, fyFilter, quarterFilter, taxPeriodFilter]
  )

  useEffect(() => {
    const t = setTimeout(() => fetchTabRecords(1), 200)
    return () => clearTimeout(t)
  }, [fetchTabRecords])

  const handleTabChange = (tabId) => {
    setActiveTab(tabId)
    setSearchParams({ tab: tabId })
    setSearch('')
    setStatusFilter('all')
    setDirectionFilter('all')
    setTdsSubView('transactions')
    setError('')
  }

  const handleSyncGst = async () => {
    setSyncing(true)
    try {
      const res = await gstService.syncTransactions()
      setSuccess(res.data?.message || 'GST ledger synced with Sales & Purchase.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
    } catch (err) {
      setError(err?.response?.data?.message || 'Sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  const handleOpenReports = async () => {
    try {
      const res = await gstService.getReports({
        taxPeriod: taxPeriodFilter || 'all',
        financialYear: fyFilter,
      })
      setReportsModal({ open: true, data: res.data?.data })
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load GST summary reports.')
    }
  }

  const handleSaveManualGst = async (e) => {
    e.preventDefault()
    if (!manualGstModal.form.taxableValue && manualGstModal.form.taxableValue !== 0) {
      setManualGstModal((p) => ({ ...p, errors: { taxableValue: 'Taxable value is required.' } }))
      return
    }
    setManualGstModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await gstService.createManualEntry(manualGstModal.form)
      setManualGstModal({ open: false, form: {}, errors: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'GST entry recorded.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
    } catch (err) {
      setManualGstModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save entry.' }))
    }
  }

  const handleSaveItc = async (e) => {
    e.preventDefault()
    setItcModal((p) => ({ ...p, saving: true }))
    try {
      const res = await gstService.classifyItc(itcModal.doc._id, itcModal.form)
      setItcModal({ open: false, doc: null, form: {}, saving: false })
      setSuccess(res.data?.message || 'ITC status updated.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
    } catch (err) {
      setItcModal((p) => ({ ...p, saving: false }))
      setError(err?.response?.data?.message || 'Failed to update ITC eligibility.')
    }
  }

  const handlePrepareEinvoice = async (e) => {
    e.preventDefault()
    setPrepEinvModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await gstService.prepareEinvoice(prepEinvModal.form)
      setPrepEinvModal({ open: false, form: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'E-Invoice prepared.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
    } catch (err) {
      setPrepEinvModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Preparation failed.' }))
    }
  }

  const handlePrepareEway = async (e) => {
    e.preventDefault()
    setPrepEwbModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await gstService.prepareEwayBill(prepEwbModal.form)
      setPrepEwbModal({ open: false, form: {}, saving: false, err: '' })
      setSuccess(res.data?.message || 'E-Way Bill prepared.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
    } catch (err) {
      setPrepEwbModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Preparation failed.' }))
    }
  }

  const handleExtendEway = async (e) => {
    e.preventDefault()
    setExtendEwbModal((p) => ({ ...p, saving: true }))
    try {
      const res = await gstService.extendEwayBill(extendEwbModal.record._id, extendEwbModal.form)
      setExtendEwbModal({ open: false, record: null, form: {}, saving: false })
      setSuccess(res.data?.message || 'E-Way Bill extended.')
      await fetchTabRecords(pagination.page)
    } catch (err) {
      setExtendEwbModal((p) => ({ ...p, saving: false }))
      setError(err?.response?.data?.message || 'Extension failed.')
    }
  }

  const handleSaveRule = async (e) => {
    e.preventDefault()
    setRuleModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      if (ruleModal.editing) {
        await gstService.updateRule(ruleModal.editing._id, ruleModal.form)
        setSuccess('Tax configuration rule updated.')
      } else {
        await gstService.createRule(ruleModal.form)
        setSuccess('Tax configuration rule added.')
      }
      setRuleModal({ open: false, editing: null, form: {}, saving: false, err: '' })
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
    } catch (err) {
      setRuleModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to save tax rule.' }))
    }
  }

  const handlePreviewTdsTcs = async () => {
    try {
      const res = await gstService.previewTdsTcs(tdsTcsModal.form)
      setTdsTcsModal((p) => ({ ...p, preview: res.data?.data, err: '' }))
    } catch (err) {
      setTdsTcsModal((p) => ({ ...p, err: err?.response?.data?.message || 'Calculation check failed.' }))
    }
  }

  const handleConfirmPostTdsTcs = async () => {
    setTdsTcsModal((p) => ({ ...p, saving: true, err: '' }))
    try {
      const res = await gstService.createTdsTcs(tdsTcsModal.form)
      setTdsTcsModal({ open: false, form: {}, preview: null, saving: false, err: '' })
      setSuccess(res.data?.message || 'Tax entry recorded & posted to Accounting.')
      await Promise.all([loadLookupsAndKpis(), fetchTabRecords(1)])
      return true
    } catch (err) {
      setTdsTcsModal((p) => ({ ...p, saving: false, err: err?.response?.data?.message || 'Failed to record TDS/TCS.' }))
      return false
    }
  }

  const exportTdsTcsCsv = () => {
    const headers = ['Voucher #,Category,Section,Rate %,Party,PAN,FY,Quarter,Taxable,Tax Amount,Net,Challan #,Status']
    const lines = records.map((r) =>
      [
        r.transactionNumber,
        r.taxCategory,
        r.sectionCode,
        r.rate,
        `"${String(r.partyName || '').replace(/"/g, '""')}"`,
        r.partyPan || '',
        r.financialYear,
        r.quarter,
        r.taxableAmount,
        r.taxAmount,
        r.netAmount,
        r.challanNumber || '',
        r.status,
      ].join(',')
    )
    const blob = new Blob([[...headers, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${activeTab}-register-${fyFilter}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const irpReady = lookups.portalStatus?.irp?.configured
  const ewbReady = lookups.portalStatus?.ewb?.configured

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
              GST &amp; Direct Tax Compliance
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Output GST, Input Tax Credit (ITC), IRP E-Invoice, E-Way Bill, Configurable TDS &amp; TCS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncGst}
              className="btn-secondary text-xs sm:text-sm py-2 px-3 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              Sync GST Ledger
            </button>
            <button
              type="button"
              onClick={handleOpenReports}
              className="btn-secondary text-xs sm:text-sm py-2 px-3 inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="h-4 w-4" />
              GSTR-1 / 3B Reports
            </button>
          </div>
        </div>

        {/* Portal Integration Readiness Banner */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <ShieldCheck className="h-4 w-4 text-navy-700 shrink-0" />
            <span>
              <strong>Portal Integration Status:</strong> NIC IRP E-Invoice:{' '}
              <span className={irpReady ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {irpReady ? 'Connected' : 'Credentials Required (Prep Mode)'}
              </span>{' '}
              · E-Way Bill Portal:{' '}
              <span className={ewbReady ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {ewbReady ? 'Connected' : 'Credentials Required (Prep Mode)'}
              </span>
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Government API keys stay server-side only; zero fake IRNs/EWB numbers generated.
          </span>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* 5 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">
              {kpis.netGstReceivable > 0 ? 'Net GST Credit (Receivable)' : 'Net GST Payable'}
            </p>
            <p className={`text-xl font-bold mt-1 ${kpis.netGstReceivable > 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
              {kpis.netGstReceivable > 0 ? formatINR(kpis.netGstReceivable) : formatINR(kpis.netGstPayable || 0)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Output minus Eligible ITC</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Output GST (Sales)</p>
            <p className="text-xl font-bold text-navy-800 mt-1">{formatINR(kpis.outputGst || 0)}</p>
            <p className="text-[11px] text-slate-500 mt-1">{kpis.einvoiceCount || 0} E-Invoice(s) tracked</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">Eligible ITC (Purchases)</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">{formatINR(kpis.eligibleItc || 0)}</p>
            <p className="text-[11px] text-amber-700 mt-1">Ineligible: {formatINR(kpis.ineligibleItc || 0)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">TDS Payable</p>
            <p className="text-xl font-bold text-rose-700 mt-1">{formatINR(kpis.tdsPayable || 0)}</p>
            <p className="text-[11px] text-slate-500 mt-1">Deposited: {formatINR(kpis.tdsDeposited || 0)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-slate-500 font-medium">TCS Payable</p>
            <p className="text-xl font-bold text-amber-700 mt-1">{formatINR(kpis.tcsPayable || 0)}</p>
            <p className="text-[11px] text-slate-500 mt-1">Deposited: {formatINR(kpis.tcsDeposited || 0)}</p>
          </div>
        </div>

        {/* 5 Submodule Tabs */}
        <div className="card p-1.5 flex flex-wrap items-center gap-1">
          {TABS.map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active ? 'bg-navy-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                {t.label}
              </button>
            )
          })}
        </div>

        {/* Sub-Toolbar & Primary Actions per Submodule */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {(activeTab === 'tds' || activeTab === 'tcs') ? (
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1">
              {[
                { id: 'transactions', label: `${activeTab.toUpperCase()} Register` },
                { id: 'rules', label: 'Configured Section Rules' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setTdsSubView(v.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    tdsSubView === v.id ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'gst' && canApprove && (
              <button
                type="button"
                onClick={() =>
                  setManualGstModal({
                    open: true,
                    form: { direction: 'output', gstRate: 18, documentDate: new Date().toISOString().slice(0, 10), postToLedger: true },
                    errors: {},
                    saving: false,
                    err: '',
                  })
                }
                className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Manual GST / RCM Entry
              </button>
            )}
            {activeTab === 'einvoice' && (
              <button
                type="button"
                onClick={() => setPrepEinvModal({ open: true, form: { saleId: '', companyId: '' }, saving: false, err: '' })}
                className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Prepare E-Invoice
              </button>
            )}
            {activeTab === 'ewaybill' && (
              <button
                type="button"
                onClick={() =>
                  setPrepEwbModal({
                    open: true,
                    form: { sourceType: 'sale', supplyDirection: 'Outward', transportMode: 'Road', approxDistanceKm: 100 },
                    saving: false,
                    err: '',
                  })
                }
                className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Prepare E-Way Bill
              </button>
            )}
            {(activeTab === 'tds' || activeTab === 'tcs') && (
              <>
                {tdsSubView === 'transactions' && records.length > 0 && (
                  <button
                    type="button"
                    onClick={exportTdsTcsCsv}
                    className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                  >
                    <Download className="h-4 w-4" /> Export Return CSV
                  </button>
                )}
                {canApprove && (
                  <button
                    type="button"
                    onClick={() =>
                      setRuleModal({
                        open: true,
                        editing: null,
                        form: {
                          ruleType: activeTab.toUpperCase(),
                          sectionCode: '',
                          name: '',
                          rate: activeTab === 'tcs' ? 0.1 : 2,
                          noPanRate: 20,
                          singleThreshold: 30000,
                          annualThreshold: activeTab === 'tcs' ? 5000000 : 100000,
                          effectiveFrom: '2026-04-01',
                          isActive: true,
                        },
                        saving: false,
                        err: '',
                      })
                    }
                    className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                  >
                    <SlidersHorizontal className="h-4 w-4" /> Add {activeTab.toUpperCase()} Section Rule
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setTdsTcsModal({
                      open: true,
                      form: {
                        taxCategory: activeTab.toUpperCase(),
                        transactionDate: new Date().toISOString().slice(0, 10),
                        sourceModel: 'Manual',
                      },
                      preview: null,
                      saving: false,
                      err: '',
                    })
                  }
                  className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" /> Record {activeTab.toUpperCase()}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search & Filters */}
        {!(tdsSubView === 'rules' && (activeTab === 'tds' || activeTab === 'tcs')) && (
          <div className="card p-3 sm:p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search doc #, party, GSTIN, PAN, IRN, EWB..."
                  className="input-field pl-9 py-2 text-xs sm:text-sm"
                />
              </div>

              {activeTab === 'gst' && (
                <>
                  <select
                    value={directionFilter}
                    onChange={(e) => setDirectionFilter(e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="all">Output &amp; Input GST</option>
                    <option value="output">Output GST (Sales)</option>
                    <option value="input">Input GST (Purchases / ITC)</option>
                  </select>
                  <input
                    type="month"
                    value={taxPeriodFilter}
                    onChange={(e) => setTaxPeriodFilter(e.target.value)}
                    className="input-field py-2 text-xs sm:text-sm"
                  />
                </>
              )}

              {(activeTab === 'tds' || activeTab === 'tcs') && (
                <>
                  <select value={fyFilter} onChange={(e) => setFyFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                    <option value="all">All Financial Years</option>
                    <option value="2026-27">FY 2026-27</option>
                    <option value="2025-26">FY 2025-26</option>
                  </select>
                  <select value={quarterFilter} onChange={(e) => setQuarterFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                    <option value="all">All Quarters</option>
                    <option value="Q1">Q1 (Apr-Jun)</option>
                    <option value="Q2">Q2 (Jul-Sep)</option>
                    <option value="Q3">Q3 (Oct-Dec)</option>
                    <option value="Q4">Q4 (Jan-Mar)</option>
                  </select>
                </>
              )}

              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-2 text-xs sm:text-sm">
                <option value="all">All Statuses</option>
                {activeTab === 'gst' && (
                  <>
                    <option value="Recorded">Recorded</option>
                    <option value="Posted">Posted</option>
                  </>
                )}
                {(activeTab === 'einvoice' || activeTab === 'ewaybill') && (
                  <>
                    <option value="Ready">Ready</option>
                    <option value="Pending Portal Integration">Pending Portal Integration</option>
                    <option value="Generated">Generated</option>
                    <option value="Draft">Draft</option>
                    <option value="Cancelled">Cancelled</option>
                  </>
                )}
                {(activeTab === 'tds' || activeTab === 'tcs') && (
                  <>
                    <option value={activeTab === 'tds' ? 'Deducted' : 'Collected'}>
                      {activeTab === 'tds' ? 'Deducted (Payable)' : 'Collected (Payable)'}
                    </option>
                    <option value="Deposited">Deposited</option>
                    <option value="Reversed">Reversed</option>
                  </>
                )}
              </select>
            </div>
          </div>
        )}

        {/* Content Views */}
        {loading ? (
          <div className="card p-12 flex flex-col items-center justify-center">
            <LoadingSpinner size="lg" />
            <p className="text-xs text-slate-500 mt-3">Loading GST &amp; Tax records...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="card p-10 text-center space-y-2">
            <FileSpreadsheet className="h-9 w-9 text-slate-300 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-800">No records found in {TABS.find((t) => t.id === activeTab)?.label}</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use the action button above to configure rules, prepare documents from Sales/Purchase, or sync ERP GST entries.
            </p>
          </div>
        ) : activeTab === 'gst' ? (
          /* ── GST TRANSACTIONS TABLE & MOBILE CARDS ────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-2.5 xl:px-3">Doc # &amp; Date</th>
                    <th className="py-2.5 px-2.5 xl:px-3">Type</th>
                    <th className="py-2.5 px-2.5 xl:px-3">Party &amp; GSTIN</th>
                    <th className="py-2.5 px-2 xl:px-3 text-right">Taxable</th>
                    <th className="py-2.5 px-2 xl:px-3 text-right">CGST</th>
                    <th className="py-2.5 px-2 xl:px-3 text-right">SGST</th>
                    <th className="py-2.5 px-2 xl:px-3 text-right">IGST</th>
                    <th className="py-2.5 px-2 xl:px-3">ITC</th>
                    <th className="py-2.5 px-2.5 xl:px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-2.5 xl:px-3 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900">{r.documentNumber}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(r.documentDate)} · {r.taxPeriod}</p>
                      </td>
                      <td className="py-2.5 px-2.5 xl:px-3 whitespace-nowrap">
                        <span className={BADGE_CLASSES[r.direction] || 'badge badge-neutral'}>
                          {r.direction === 'output' ? 'Output GST' : 'Input GST'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 xl:px-3 max-w-[160px] truncate">
                        <p className="font-medium text-slate-900 truncate">{r.partyName}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">{r.partyGstin || 'Unregistered / B2C'}</p>
                      </td>
                      <td className="py-2.5 px-2 xl:px-3 text-right whitespace-nowrap">{formatINR(r.taxableValue)}</td>
                      <td className="py-2.5 px-2 xl:px-3 text-right whitespace-nowrap">{formatINR(r.cgstAmount)}</td>
                      <td className="py-2.5 px-2 xl:px-3 text-right whitespace-nowrap">{formatINR(r.sgstAmount)}</td>
                      <td className="py-2.5 px-2 xl:px-3 text-right whitespace-nowrap">{formatINR(r.igstAmount)}</td>
                      <td className="py-2.5 px-2 xl:px-3 whitespace-nowrap">
                        <span className={BADGE_CLASSES[r.itcEligibility] || 'badge badge-neutral'}>
                          {r.direction === 'input' ? r.itcEligibility : r.supplyCategory}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 xl:px-3 text-right whitespace-nowrap">
                        {r.direction === 'input' && canApprove && (
                          <button
                            type="button"
                            onClick={() =>
                              setItcModal({
                                open: true,
                                doc: r,
                                form: { itcEligibility: r.itcEligibility, itcReason: r.itcReason },
                                saving: false,
                              })
                            }
                            className="text-navy-700 hover:underline font-semibold text-xs"
                          >
                            Classify ITC
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r._id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono font-semibold text-sm text-slate-900">{r.documentNumber}</p>
                      <p className="text-slate-600">{r.partyName}</p>
                    </div>
                    <span className={BADGE_CLASSES[r.direction]}>{r.direction === 'output' ? 'Output' : 'Input'}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-lg p-2.5">
                    <div><span className="text-slate-500">Taxable:</span> <strong>{formatINR(r.taxableValue)}</strong></div>
                    <div><span className="text-slate-500">GST:</span> <strong>{formatINR(r.totalGst)}</strong></div>
                  </div>
                  {r.direction === 'input' && canApprove && (
                    <div className="flex justify-between items-center">
                      <span className={BADGE_CLASSES[r.itcEligibility]}>{r.itcEligibility}</span>
                      <button
                        type="button"
                        onClick={() => setItcModal({ open: true, doc: r, form: { itcEligibility: r.itcEligibility, itcReason: r.itcReason }, saving: false })}
                        className="btn-secondary text-xs py-1 px-2.5"
                      >
                        Classify ITC
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'einvoice' ? (
          /* ── E-INVOICE VIEW ──────────────────────────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Buyer &amp; GSTIN</th>
                    <th className="py-3 px-4 text-right">Invoice Value</th>
                    <th className="py-3 px-4">IRN Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900">{r.invoiceNumber}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(r.invoiceDate)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{r.buyerName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{r.buyerGstin || 'Missing Buyer GSTIN'}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold whitespace-nowrap">{formatINR(r.totalInvoiceValue)}</td>
                      <td className="py-3 px-4">
                        <span className={BADGE_CLASSES[r.status] || 'badge badge-neutral'}>{r.status}</span>
                        {r.irn && <p className="text-[10px] font-mono text-emerald-700 mt-1 break-all">IRN: {r.irn}</p>}
                        {r.lastError && <p className="text-[10px] text-amber-700 mt-1 max-w-xs truncate">{r.lastError}</p>}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button type="button" onClick={() => setViewEinvModal({ open: true, record: r })} className="btn-secondary text-xs py-1 px-2.5 inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" /> Inspect
                        </button>
                        {canApprove && !['Generated', 'Cancelled'].includes(r.status) && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDlg({
                                open: true,
                                title: `Submit ${r.invoiceNumber} to IRP`,
                                message: 'Send prepared IRP JSON to authorized GST Portal API (no fake IRN will be generated if credentials are unconfigured)?',
                                onConfirm: async () => {
                                  const res = await gstService.submitEinvoice(r._id)
                                  setSuccess(res.data?.message)
                                  await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
                                },
                              })
                            }
                            className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                          >
                            <Send className="h-3.5 w-3.5" /> Submit IRP
                          </button>
                        )}
                        {canApprove && r.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDlg({
                                open: true,
                                title: `Cancel E-Invoice ${r.invoiceNumber}`,
                                message: 'Confirm cancellation of this E-Invoice record?',
                                onConfirm: async () => {
                                  const res = await gstService.cancelEinvoice(r._id, { cancelReason: '1' })
                                  setSuccess(res.data?.message)
                                  await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
                                },
                              })
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r._id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-mono font-semibold text-sm">{r.invoiceNumber}</p>
                      <p className="text-slate-600">{r.buyerName}</p>
                    </div>
                    <span className={BADGE_CLASSES[r.status]}>{r.status}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <strong>{formatINR(r.totalInvoiceValue)}</strong>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setViewEinvModal({ open: true, record: r })} className="btn-secondary text-xs py-1 px-2.5">Inspect</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : activeTab === 'ewaybill' ? (
          /* ── E-WAY BILL VIEW ─────────────────────────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Document #</th>
                    <th className="py-3 px-4">Route (Consignor → Consignee)</th>
                    <th className="py-3 px-4">Transport &amp; Vehicle</th>
                    <th className="py-3 px-4 text-right">Value</th>
                    <th className="py-3 px-4">EWB Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900">{r.documentNumber}</p>
                        <p className="text-[11px] text-slate-500">{r.supplyDirection} · {formatDate(r.documentDate)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 truncate max-w-xs">{r.consignor?.name} → {r.consignee?.name}</p>
                        <p className="text-[11px] text-slate-500">{r.approxDistanceKm} km</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-slate-800">{r.transportMode} {r.vehicleNumber ? `· ${r.vehicleNumber}` : ''}</p>
                        <p className="text-[11px] text-slate-500">{r.transporterName || 'Own / Direct'}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold whitespace-nowrap">{formatINR(r.totalValue)}</td>
                      <td className="py-3 px-4">
                        <span className={BADGE_CLASSES[r.status] || 'badge badge-neutral'}>{r.status}</span>
                        {r.ewayBillNumber && <p className="text-[10px] font-mono text-emerald-700 mt-1">EWB: {r.ewayBillNumber}</p>}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        {canApprove && !['Generated', 'Extended', 'Cancelled'].includes(r.status) && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDlg({
                                open: true,
                                title: `Submit E-Way Bill (${r.documentNumber})`,
                                message: 'Transmit validated E-Way Bill payload to authorized EWB Portal API?',
                                onConfirm: async () => {
                                  const res = await gstService.submitEwayBill(r._id)
                                  setSuccess(res.data?.message)
                                  await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
                                },
                              })
                            }
                            className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
                          >
                            <Send className="h-3.5 w-3.5" /> Generate EWB
                          </button>
                        )}
                        {canApprove && r.status !== 'Cancelled' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setExtendEwbModal({
                                  open: true,
                                  record: r,
                                  form: { remainingDistanceKm: r.approxDistanceKm, vehicleNumber: r.vehicleNumber, reason: '' },
                                  saving: false,
                                })
                              }
                              title="Extend Validity"
                              className="p-1.5 rounded-lg text-navy-700 hover:bg-navy-50 inline-flex items-center"
                            >
                              <Clock className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDlg({
                                  open: true,
                                  title: `Cancel E-Way Bill (${r.documentNumber})`,
                                  message: 'Cancel this E-Way Bill record?',
                                  onConfirm: async () => {
                                    const res = await gstService.cancelEwayBill(r._id, { cancelReason: 'Order Cancelled' })
                                    setSuccess(res.data?.message)
                                    await fetchTabRecords(pagination.page)
                                  },
                                })
                              }
                              title="Cancel EWB"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r._id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-mono font-semibold text-sm">{r.documentNumber}</p>
                      <p className="text-slate-600">{r.consignor?.name} → {r.consignee?.name}</p>
                    </div>
                    <span className={BADGE_CLASSES[r.status]}>{r.status}</span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>{r.transportMode} {r.vehicleNumber} · {r.approxDistanceKm}km</span>
                    <strong className="text-slate-900">{formatINR(r.totalValue)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : tdsSubView === 'rules' ? (
          /* ── CONFIGURABLE TDS / TCS RULES VIEW ──────────────────────────── */
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                    <th className="py-3 px-4">Section</th>
                    <th className="py-3 px-4">Nature / Description</th>
                    <th className="py-3 px-4 text-right">Rate</th>
                    <th className="py-3 px-4 text-right">No-PAN</th>
                    <th className="py-3 px-4 text-right">Single Limit</th>
                    <th className="py-3 px-4 text-right">Annual Limit</th>
                    <th className="py-3 px-4">Effective From</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r._id}>
                      <td className="py-3 px-4 font-mono font-semibold">{r.sectionCode}</td>
                      <td className="py-3 px-4">{r.name}</td>
                      <td className="py-3 px-4 text-right font-semibold">{r.rate}%</td>
                      <td className="py-3 px-4 text-right">{r.noPanRate}%</td>
                      <td className="py-3 px-4 text-right">{formatINR(r.singleThreshold)}</td>
                      <td className="py-3 px-4 text-right">{formatINR(r.annualThreshold)}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{formatDate(r.effectiveFrom)}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canApprove && (
                          <button
                            type="button"
                            onClick={() =>
                              setRuleModal({
                                open: true,
                                editing: r,
                                form: { ...r, effectiveFrom: r.effectiveFrom ? r.effectiveFrom.slice(0, 10) : '', effectiveTo: r.effectiveTo ? r.effectiveTo.slice(0, 10) : '' },
                                saving: false,
                                err: '',
                              })
                            }
                            className="text-navy-700 hover:underline font-semibold"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* ── TDS / TCS TRANSACTIONS REGISTER ────────────────────────────── */
          <div className="card overflow-hidden">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Voucher #</th>
                    <th className="py-3 px-4">Party &amp; PAN</th>
                    <th className="py-3 px-4">Section &amp; Period</th>
                    <th className="py-3 px-4 text-right">Taxable</th>
                    <th className="py-3 px-4 text-right">{activeTab.toUpperCase()} Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900">{r.transactionNumber}</p>
                        <p className="text-[11px] text-slate-500">{formatDate(r.transactionDate)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{r.partyName}</p>
                        <p className="text-[11px] font-mono text-slate-500">{r.partyPan || 'PAN Missing'}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono font-semibold">Sec {r.sectionCode}</span> ({r.rate}%)
                        <p className="text-[11px] text-slate-500">{r.financialYear} · {r.quarter}</p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">{formatINR(r.taxableAmount)}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900 whitespace-nowrap">{formatINR(r.taxAmount)}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={BADGE_CLASSES[r.status] || 'badge badge-neutral'}>{r.status}</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        {canApprove && ['Deducted', 'Collected'].includes(r.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDlg({
                                  open: true,
                                  title: `Mark ${r.transactionNumber} Deposited`,
                                  message: `Confirm challan deposit for ${formatINR(r.taxAmount)} (${r.sectionCode})?`,
                                  onConfirm: async () => {
                                    const res = await gstService.markDeposited(r._id, { challanNumber: `CHLN-${Date.now().toString().slice(-6)}` })
                                    setSuccess(res.data?.message)
                                    await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
                                  },
                                })
                              }
                              title="Mark Challan Deposited"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 inline-flex items-center"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDlg({
                                  open: true,
                                  title: `Reverse ${r.transactionNumber}`,
                                  message: 'Reverse this tax entry and post reversal journal entries?',
                                  onConfirm: async () => {
                                    const res = await gstService.reverseTdsTcs(r._id, { reason: 'Reversed in GST & Tax workspace' })
                                    setSuccess(res.data?.message)
                                    await Promise.all([loadLookupsAndKpis(), fetchTabRecords(pagination.page)])
                                  },
                                })
                              }
                              title="Reverse Tax Entry"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 inline-flex items-center"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden divide-y divide-slate-100">
              {records.map((r) => (
                <div key={r._id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <p className="font-mono font-semibold text-sm">{r.transactionNumber}</p>
                      <p className="text-slate-600">{r.partyName}</p>
                    </div>
                    <span className={BADGE_CLASSES[r.status]}>{r.status}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Sec {r.sectionCode} ({r.rate}%) · {r.quarter}</span>
                    <strong className="text-slate-900">{formatINR(r.taxAmount)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-slate-500">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} record(s))
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => fetchTabRecords(pagination.page - 1)}
                className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => fetchTabRecords(pagination.page + 1)}
                className="btn-secondary text-xs py-1.5 px-2.5 inline-flex items-center gap-1 disabled:opacity-50"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmDlg.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{confirmDlg.title}</h3>
            <p className="text-xs text-slate-600">{confirmDlg.message}</p>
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
                    if (confirmDlg.onConfirm) await confirmDlg.onConfirm()
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                  } catch (err) {
                    setConfirmDlg({ open: false, title: '', message: '', onConfirm: null, saving: false })
                    setError(err?.response?.data?.message || 'Action failed.')
                  }
                }}
                className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
              >
                {confirmDlg.saving && <LoadingSpinner size="sm" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ManualGstModal
        open={manualGstModal.open}
        form={manualGstModal.form}
        setForm={(fn) => setManualGstModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        errors={manualGstModal.errors}
        serverError={manualGstModal.err}
        onClearError={() => setManualGstModal((p) => ({ ...p, err: '' }))}
        saving={manualGstModal.saving}
        lookups={lookups}
        onSubmit={handleSaveManualGst}
        onClose={() => setManualGstModal({ open: false, form: {}, errors: {}, saving: false, err: '' })}
      />

      <ItcClassifyModal
        open={itcModal.open}
        doc={itcModal.doc}
        form={itcModal.form}
        setForm={(fn) => setItcModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={itcModal.saving}
        onSubmit={handleSaveItc}
        onClose={() => setItcModal({ open: false, doc: null, form: {}, saving: false })}
      />

      <PrepareEinvoiceModal
        open={prepEinvModal.open}
        form={prepEinvModal.form}
        setForm={(fn) => setPrepEinvModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={prepEinvModal.saving}
        err={prepEinvModal.err}
        onClearErr={() => setPrepEinvModal((p) => ({ ...p, err: '' }))}
        lookups={lookups}
        onSubmit={handlePrepareEinvoice}
        onClose={() => setPrepEinvModal({ open: false, form: {}, saving: false, err: '' })}
      />

      <EinvoiceDetailModal
        open={viewEinvModal.open}
        record={viewEinvModal.record}
        onClose={() => setViewEinvModal({ open: false, record: null })}
      />

      <PrepareEwayModal
        open={prepEwbModal.open}
        form={prepEwbModal.form}
        setForm={(fn) => setPrepEwbModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={prepEwbModal.saving}
        err={prepEwbModal.err}
        onClearErr={() => setPrepEwbModal((p) => ({ ...p, err: '' }))}
        lookups={lookups}
        onSubmit={handlePrepareEway}
        onClose={() => setPrepEwbModal({ open: false, form: {}, saving: false, err: '' })}
      />

      <ExtendEwayModal
        open={extendEwbModal.open}
        record={extendEwbModal.record}
        form={extendEwbModal.form}
        setForm={(fn) => setExtendEwbModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={extendEwbModal.saving}
        onSubmit={handleExtendEway}
        onClose={() => setExtendEwbModal({ open: false, record: null, form: {}, saving: false })}
      />

      <TaxRuleModal
        open={ruleModal.open}
        editing={ruleModal.editing}
        form={ruleModal.form}
        setForm={(fn) => setRuleModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        saving={ruleModal.saving}
        err={ruleModal.err}
        onClearErr={() => setRuleModal((p) => ({ ...p, err: '' }))}
        onSubmit={handleSaveRule}
        onClose={() => setRuleModal({ open: false, editing: null, form: {}, saving: false, err: '' })}
      />

      <RecordTdsTcsModal
        open={tdsTcsModal.open}
        form={tdsTcsModal.form}
        setForm={(fn) => setTdsTcsModal((p) => ({ ...p, form: typeof fn === 'function' ? fn(p.form) : fn }))}
        preview={tdsTcsModal.preview}
        onRunPreview={handlePreviewTdsTcs}
        saving={tdsTcsModal.saving}
        err={tdsTcsModal.err}
        onClearErr={() => setTdsTcsModal((p) => ({ ...p, err: '' }))}
        lookups={lookups}
        onConfirmPost={handleConfirmPostTdsTcs}
        onClose={() => setTdsTcsModal({ open: false, form: {}, preview: null, saving: false, err: '' })}
      />

      <GstReportsModal
        open={reportsModal.open}
        reportData={reportsModal.data}
        onClose={() => setReportsModal({ open: false, data: null })}
      />
    </DashboardLayout>
  )
}

export default GstTaxPage
