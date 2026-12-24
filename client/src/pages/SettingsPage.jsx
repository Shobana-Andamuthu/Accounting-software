import React, { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building2,
  Calendar,
  Sliders,
  History,
  Plus,
  Upload,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Lock,
  RotateCcw,
  Star,
  Loader2,
  Save,
  MapPin,
  FileText,
  Bell,
  Monitor,
  Landmark,
  Settings as SettingsIcon,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import settingsService from '../services/settingsService'
import { formatDate } from '../utils/helpers'
import {
  FinancialYearFormModal,
  FinancialYearCloseModal,
  FinancialYearReopenModal,
  FinancialYearHistoryModal,
  ConfirmDialog,
} from '../components/settings/SettingsModals'

const MAIN_TABS = [
  { id: 'company', label: 'Company Settings', icon: Building2 },
  { id: 'financial-year', label: 'Financial Year', icon: Calendar },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'audit', label: 'Audit History', icon: History },
]

const COMPANY_SUBTABS = [
  { id: 'profile', label: 'Company Profile' },
  { id: 'info', label: 'Company Information' },
  { id: 'addresses', label: 'Addresses' },
  { id: 'logo', label: 'Logo Upload' },
  { id: 'config', label: 'Configuration' },
]

const PREF_SUBTABS = [
  { id: 'general', label: 'General', icon: SettingsIcon },
  { id: 'financial', label: 'Financial', icon: Landmark },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'display', label: 'Display', icon: Monitor },
  { id: 'documents', label: 'Documents', icon: FileText },
]

const FY_STATUS_BADGE = {
  Active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Upcoming: 'bg-blue-50 text-blue-700 border border-blue-200',
  Closed: 'bg-slate-100 text-slate-700 border border-slate-300',
  Reopened: 'bg-amber-50 text-amber-700 border border-amber-200',
}

const SEQUENCE_LABELS = {
  salesInvoice: 'Sales Invoice',
  quotation: 'Quotation',
  salesOrder: 'Sales Order',
  purchaseBill: 'Purchase Bill',
  purchaseOrder: 'Purchase Order',
  receiptVoucher: 'Receipt Voucher',
  paymentVoucher: 'Payment Voucher',
}

const SettingsPage = () => {
  const { user, hasPermission, selectedCompanyId, switchCompany, refreshErpContext } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = searchParams.get('tab')
  const validTab = MAIN_TABS.some((t) => t.id === urlTab) ? urlTab : 'company'

  const [activeTab, setActiveTab] = useState(validTab)
  const [companySubTab, setCompanySubTab] = useState('profile')
  const [prefSubTab, setPrefSubTab] = useState('general')

  useEffect(() => {
    if (urlTab && MAIN_TABS.some((t) => t.id === urlTab) && urlTab !== activeTab) {
      setActiveTab(urlTab)
    }
  }, [urlTab, activeTab])

  const handleTabChange = (id) => {
    setActiveTab(id)
    setSearchParams({ tab: id })
  }

  const isAdmin =
    ['super_admin', 'admin'].includes(user?.role) ||
    ['super_admin', 'admin'].includes(user?.baseTier) ||
    hasPermission('settings', 'manage')

  const isFinanceOrAdmin =
    isAdmin || ['finance_manager', 'accountant'].includes(user?.role)

  const [banner, setBanner] = useState({ type: '', text: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Company State
  const [companies, setCompanies] = useState([])
  const [savedCompany, setSavedCompany] = useState(null)
  const [companyForm, setCompanyForm] = useState(null)
  const [logoPreview, setLogoPreview] = useState('')
  const [logoMeta, setLogoMeta] = useState({ fileName: '', mimeType: '' })

  // Financial Year State
  const [financialYears, setFinancialYears] = useState([])
  const [currentFy, setCurrentFy] = useState(null)
  const [fyFormModal, setFyFormModal] = useState({ open: false, mode: 'create', fy: null })
  const [fyCloseModal, setFyCloseModal] = useState({ open: false, fy: null, loading: false, preview: null })
  const [fyReopenModal, setFyReopenModal] = useState({ open: false, fy: null })
  const [fyHistoryModal, setFyHistoryModal] = useState({ open: false, years: [], auditLogs: [] })

  // Preferences State
  const [savedPrefs, setSavedPrefs] = useState(null)
  const [prefForm, setPrefForm] = useState(null)
  const [capabilities, setCapabilities] = useState({ smtpConfigured: false, inAppSupported: true })

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState([])
  const [confirmModal, setConfirmModal] = useState({ open: false, title: '', message: '', onConfirm: null })

  const initCompanyForms = (c) => {
    if (!c) return
    setSavedCompany(c)
    setCompanyForm({
      name: c.name || '',
      legalName: c.legalName || '',
      registrationNumber: c.registrationNumber || '',
      gstin: c.gstin || '',
      pan: c.pan || '',
      tan: c.tan || '',
      businessType: c.businessType || '',
      industry: c.industry || '',
      email: c.email || '',
      phone: c.phone || '',
      website: c.website || '',
      financialYearStart: c.financialYearStart || 'April',
      currency: c.currency || 'INR',
      address: {
        street: c.address?.street || '',
        city: c.address?.city || '',
        state: c.address?.state || '',
        pincode: c.address?.pincode || '',
        country: c.address?.country || 'India',
      },
      billingAddress: {
        street: c.billingAddress?.street || c.address?.street || '',
        city: c.billingAddress?.city || c.address?.city || '',
        state: c.billingAddress?.state || c.address?.state || '',
        pincode: c.billingAddress?.pincode || c.address?.pincode || '',
        country: c.billingAddress?.country || c.address?.country || 'India',
      },
      shippingAddress: {
        street: c.shippingAddress?.street || '',
        city: c.shippingAddress?.city || '',
        state: c.shippingAddress?.state || '',
        pincode: c.shippingAddress?.pincode || '',
        country: c.shippingAddress?.country || 'India',
      },
      taxConfig: {
        defaultGstType: c.taxConfig?.defaultGstType || 'CGST_SGST',
        gstRegistrationType: c.taxConfig?.gstRegistrationType || 'Regular',
        reverseChargeApplicable: Boolean(c.taxConfig?.reverseChargeApplicable),
        defaultTdsEnabled: Boolean(c.taxConfig?.defaultTdsEnabled),
        defaultTcsEnabled: Boolean(c.taxConfig?.defaultTcsEnabled),
      },
      numberFormat: {
        dateFormat: c.numberFormat?.dateFormat || 'DD-MM-YYYY',
        numberSystem: c.numberFormat?.numberSystem || 'indian',
        decimalPlaces: c.numberFormat?.decimalPlaces ?? 2,
        currencySymbol: c.numberFormat?.currencySymbol || '₹',
      },
    })
    setLogoPreview(c.logo?.dataUrl || '')
    setLogoMeta({ fileName: c.logo?.fileName || '', mimeType: c.logo?.mimeType || '' })
  }

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [compRes, fyRes, prefRes] = await Promise.all([
        settingsService.getCompany(selectedCompanyId),
        settingsService.getFinancialYears(selectedCompanyId),
        settingsService.getPreferences(selectedCompanyId),
      ])

      const compData = compRes.data?.data || {}
      setCompanies(compData.companies || [])
      initCompanyForms(compData.company)

      const fyData = fyRes.data?.data || {}
      setFinancialYears(fyData.financialYears || [])
      setCurrentFy(fyData.currentFinancialYear || null)

      const prefData = prefRes.data?.data || {}
      setSavedPrefs(prefData.preferences || null)
      setPrefForm(prefData.preferences ? JSON.parse(JSON.stringify(prefData.preferences)) : null)
      setCapabilities(prefData.capabilities || { smtpConfigured: false, inAppSupported: true })

      if (isFinanceOrAdmin) {
        try {
          const logRes = await settingsService.getAuditLogs({ limit: 40 })
          setAuditLogs(logRes.data?.data?.logs || [])
        } catch {
          setAuditLogs([])
        }
      }
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load settings.' })
    } finally {
      setLoading(false)
    }
  }, [selectedCompanyId, isFinanceOrAdmin])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Company Save Handlers
  const validateCompanyForm = () => {
    if (!companyForm?.name?.trim()) return 'Company Name is required.'
    if (!companyForm?.phone?.trim()) return 'Phone Number is required.'
    if (companyForm.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(companyForm.gstin.toUpperCase())) {
      return 'GSTIN must be a valid 15-character GSTIN (e.g., 33AAACA1234F1Z5).'
    }
    if (companyForm.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(companyForm.pan.toUpperCase())) {
      return 'PAN must match 10-character format (e.g., AAACA1234F).'
    }
    if (companyForm.tan && !/^[A-Z]{4}[0-9]{5}[A-Z]{1}$/.test(companyForm.tan.toUpperCase())) {
      return 'TAN must match 10-character format (e.g., CHEA12345B).'
    }
    return null
  }

  const handleSaveCompany = async (e) => {
    e?.preventDefault()
    const vErr = validateCompanyForm()
    if (vErr) {
      setBanner({ type: 'error', text: vErr })
      return
    }
    setSaving(true)
    setBanner({ type: '', text: '' })
    try {
      const { data } = await settingsService.updateCompany(savedCompany?._id, companyForm)
      initCompanyForms(data?.data?.company)
      setBanner({ type: 'success', text: 'Company settings saved successfully.' })
      await refreshErpContext(savedCompany?._id)
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to update company settings.' })
    } finally {
      setSaving(false)
    }
  }

  const handleLogoFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setBanner({ type: 'error', text: 'Only PNG, JPEG, or WEBP image files are allowed for Company Logo.' })
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'Logo file size must be under 2 MB.' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setLogoPreview(String(reader.result || ''))
      setLogoMeta({ fileName: file.name, mimeType: file.type })
    }
    reader.readAsDataURL(file)
  }

  const handleUploadLogo = async () => {
    if (!logoPreview) {
      setBanner({ type: 'error', text: 'Select a logo image file first.' })
      return
    }
    setSaving(true)
    try {
      const { data } = await settingsService.uploadLogo(savedCompany?._id, {
        fileName: logoMeta.fileName || 'company-logo.png',
        mimeType: logoMeta.mimeType,
        dataUrl: logoPreview,
      })
      initCompanyForms(data?.data?.company)
      setBanner({ type: 'success', text: 'Company logo uploaded and saved.' })
      await refreshErpContext(savedCompany?._id)
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Logo upload failed.' })
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveLogo = () => {
    setConfirmModal({
      open: true,
      title: 'Remove Company Logo',
      message: 'Remove the saved company logo from invoices, bills, and ERP profile?',
      onConfirm: async () => {
        setSaving(true)
        try {
          const { data } = await settingsService.removeLogo(savedCompany?._id)
          initCompanyForms(data?.data?.company)
          setConfirmModal({ open: false, title: '', message: '', onConfirm: null })
          setBanner({ type: 'success', text: 'Company logo removed.' })
          await refreshErpContext(savedCompany?._id)
        } finally {
          setSaving(false)
        }
      },
    })
  }

  // Financial Year Handlers
  const handleSaveFy = async (formData, editId) => {
    if (editId) {
      await settingsService.updateFinancialYear(editId, formData)
      setBanner({ type: 'success', text: 'Financial year updated.' })
    } else {
      await settingsService.createFinancialYear(savedCompany?._id, formData)
      setBanner({ type: 'success', text: 'Financial year created.' })
    }
    setFyFormModal({ open: false, mode: 'create', fy: null })
    await Promise.all([loadAll(), refreshErpContext(savedCompany?._id)])
  }

  const handleSetCurrentFy = (fy) => {
    setConfirmModal({
      open: true,
      title: 'Change Active Financial Year',
      message: `Set ${fy.name} (${fy.code}) as the active Financial Year across forms and reports? Historical transaction dates will remain unchanged.`,
      onConfirm: async () => {
        await settingsService.setCurrentFinancialYear(fy._id)
        setConfirmModal({ open: false, title: '', message: '', onConfirm: null })
        setBanner({ type: 'success', text: `${fy.code} is now the active Financial Year.` })
        await Promise.all([loadAll(), refreshErpContext(savedCompany?._id)])
      },
    })
  }

  const handleOpenCloseFy = async (fy) => {
    setFyCloseModal({ open: true, fy, loading: true, preview: null })
    try {
      const { data } = await settingsService.getClosePreview(fy._id)
      setFyCloseModal({ open: true, fy, loading: false, preview: data?.data || data })
    } catch (err) {
      setFyCloseModal({ open: false, fy: null, loading: false, preview: null })
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Unable to inspect closing readiness.' })
    }
  }

  const handleConfirmCloseFy = async (fyId, payload) => {
    await settingsService.closeFinancialYear(fyId, payload)
    setFyCloseModal({ open: false, fy: null, loading: false, preview: null })
    setBanner({ type: 'success', text: 'Financial year closed cleanly and closing summary archived.' })
    await Promise.all([loadAll(), refreshErpContext(savedCompany?._id)])
  }

  const handleConfirmReopenFy = async (fyId, reason) => {
    await settingsService.reopenFinancialYear(fyId, reason)
    setFyReopenModal({ open: false, fy: null })
    setBanner({ type: 'success', text: 'Financial year reopened and reason logged in Audit Trail.' })
    await Promise.all([loadAll(), refreshErpContext(savedCompany?._id)])
  }

  const handleOpenFyHistory = async () => {
    try {
      const { data } = await settingsService.getFinancialYearHistory(savedCompany?._id)
      setFyHistoryModal({
        open: true,
        years: data?.data?.years || [],
        auditLogs: data?.data?.auditLogs || [],
      })
    } catch (err) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load financial year history.' })
    }
  }

  // Preferences Save Handlers
  const handleSavePrefsSection = async (section) => {
    if (!prefForm) return
    const saveCall = async () => {
      setSaving(true)
      setBanner({ type: '', text: '' })
      try {
        let res
        if (section === 'general') res = await settingsService.updateGeneralPreferences(savedCompany?._id, prefForm.general)
        else if (section === 'financial') res = await settingsService.updateFinancialPreferences(savedCompany?._id, prefForm.financial)
        else if (section === 'notifications') res = await settingsService.updateNotificationPreferences(savedCompany?._id, prefForm.notifications)
        else if (section === 'display') res = await settingsService.updateDisplayPreferences(savedCompany?._id, prefForm.display)
        else if (section === 'documents') res = await settingsService.updateDocumentPreferences(savedCompany?._id, prefForm.documents)

        const payload = res?.data?.data || {}
        if (payload.preferences) {
          setSavedPrefs(payload.preferences)
          setPrefForm(JSON.parse(JSON.stringify(payload.preferences)))
        }
        if (payload.capabilities) setCapabilities(payload.capabilities)
        setConfirmModal({ open: false, title: '', message: '', onConfirm: null })
        setBanner({ type: 'success', text: `${section.charAt(0).toUpperCase() + section.slice(1)} preferences saved.` })
        await refreshErpContext(savedCompany?._id)
      } catch (err) {
        setConfirmModal({ open: false, title: '', message: '', onConfirm: null })
        setBanner({ type: 'error', text: err?.response?.data?.message || `Failed to save ${section} preferences.` })
      } finally {
        setSaving(false)
      }
    }

    if (section === 'documents' || section === 'financial') {
      setConfirmModal({
        open: true,
        title: `Save ${section === 'documents' ? 'Document Numbering & Print' : 'Financial'} Preferences`,
        message: 'Confirm updating organization-wide financial/document rules? Existing generated document numbers will remain untouched.',
        onConfirm: saveCall,
      })
    } else {
      await saveCall()
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-5 max-w-full">
        {/* Header + Multi-Company Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">ERP Settings</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Configure company identity, financial year periods, closing controls, and application preferences
            </p>
          </div>
          {companies.length > 1 && (
            <div className="sm:w-64">
              <label className="text-[11px] font-semibold text-slate-500 block mb-1">Active Company Context</label>
              <select
                value={savedCompany?._id || ''}
                onChange={(e) => switchCompany(e.target.value)}
                className="input-field text-xs sm:text-sm"
              >
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.companyCode})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {banner.text && (
          <Alert
            type={banner.type || 'info'}
            message={banner.text}
            onClose={() => setBanner({ type: '', text: '' })}
          />
        )}

        {/* Main Section Tabs */}
        <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1.5">
          {MAIN_TABS.filter((t) => t.id !== 'audit' || isFinanceOrAdmin).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleTabChange(id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                activeTab === id
                  ? 'bg-navy-800 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl py-16">
            <LoadingSpinner />
          </div>
        ) : (
          <>
            {/* ==================== TAB 1: COMPANY SETTINGS ==================== */}
            {activeTab === 'company' && (
              <div className="space-y-4">
                {!savedCompany ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                    No active Company Master record found. Add a company in Masters first to configure Settings.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {COMPANY_SUBTABS.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setCompanySubTab(st.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            companySubTab === st.id
                              ? 'bg-navy-50 text-navy-900 border-navy-200'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    {/* 1A. Company Profile Overview */}
                    {companySubTab === 'profile' && (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200">
                          <div className="h-20 w-28 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {logoPreview ? (
                              <img src={logoPreview} alt="Company logo" className="max-h-full max-w-full object-contain p-1" />
                            ) : (
                              <Building2 className="h-8 w-8 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-bold text-slate-900">{savedCompany.name}</h3>
                              <span className="px-2 py-0.5 rounded-full bg-navy-50 text-navy-800 border border-navy-200 text-xs font-mono">
                                {savedCompany.companyCode}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                              {savedCompany.legalName || 'No legal entity name specified'} · {savedCompany.businessType || 'Standard Entity'}
                              {savedCompany.industry ? ` (${savedCompany.industry})` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                            <span className="text-slate-400 block">GSTIN / PAN / TAN</span>
                            <p className="font-mono font-semibold text-slate-900 mt-1">{savedCompany.gstin || 'No GSTIN'}</p>
                            <p className="font-mono text-slate-600">PAN: {savedCompany.pan || '—'} · TAN: {savedCompany.tan || '—'}</p>
                          </div>
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                            <span className="text-slate-400 block">Contact &amp; Web</span>
                            <p className="font-semibold text-slate-900 mt-1">{savedCompany.phone || '—'}</p>
                            <p className="text-slate-600 truncate">{savedCompany.email || '—'}</p>
                          </div>
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                            <span className="text-slate-400 block">Registered Address</span>
                            <p className="font-medium text-slate-800 mt-1">
                              {[savedCompany.address?.street, savedCompany.address?.city, savedCompany.address?.state, savedCompany.address?.pincode]
                                .filter(Boolean)
                                .join(', ') || 'Not configured'}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                            <span className="text-slate-400 block">Currency &amp; Format</span>
                            <p className="font-semibold text-slate-900 mt-1">
                              {savedCompany.currency || 'INR'} ({savedCompany.numberFormat?.currencySymbol || '₹'})
                            </p>
                            <p className="text-slate-600">
                              {savedCompany.numberFormat?.dateFormat || 'DD-MM-YYYY'} · {savedCompany.numberFormat?.numberSystem || 'indian'}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 1B. Company Information Form */}
                    {companySubTab === 'info' && companyForm && (
                      <form onSubmit={handleSaveCompany} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div>
                            <label className="label">Company Name <span className="text-red-500">*</span></label>
                            <input
                              value={companyForm.name}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, name: e.target.value }))}
                              className="input-field"
                            />
                          </div>
                          <div>
                            <label className="label">Legal Name</label>
                            <input
                              value={companyForm.legalName}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, legalName: e.target.value }))}
                              className="input-field"
                            />
                          </div>
                          <div>
                            <label className="label">Registration Number (CIN / LLPIN)</label>
                            <input
                              value={companyForm.registrationNumber}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, registrationNumber: e.target.value.toUpperCase() }))}
                              className="input-field uppercase"
                              placeholder="U72900TN2024PTC..."
                            />
                          </div>
                          <div>
                            <label className="label">GSTIN</label>
                            <input
                              value={companyForm.gstin}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                              className="input-field uppercase font-mono"
                              placeholder="33AAACA1234F1Z5"
                            />
                          </div>
                          <div>
                            <label className="label">PAN</label>
                            <input
                              value={companyForm.pan}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))}
                              className="input-field uppercase font-mono"
                              placeholder="AAACA1234F"
                            />
                          </div>
                          <div>
                            <label className="label">TAN</label>
                            <input
                              value={companyForm.tan}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, tan: e.target.value.toUpperCase() }))}
                              className="input-field uppercase font-mono"
                              placeholder="CHEA12345B"
                            />
                          </div>
                          <div>
                            <label className="label">Business Type</label>
                            <select
                              value={companyForm.businessType}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, businessType: e.target.value }))}
                              className="input-field"
                            >
                              <option value="">Select Business Type</option>
                              <option value="Private Limited">Private Limited</option>
                              <option value="Public Limited">Public Limited</option>
                              <option value="LLP">LLP</option>
                              <option value="Partnership">Partnership</option>
                              <option value="Proprietorship">Proprietorship</option>
                              <option value="One Person Company">One Person Company</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Industry</label>
                            <input
                              value={companyForm.industry}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, industry: e.target.value }))}
                              className="input-field"
                              placeholder="Textiles & Manufacturing"
                            />
                          </div>
                          <div>
                            <label className="label">Phone Number <span className="text-red-500">*</span></label>
                            <input
                              value={companyForm.phone}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, phone: e.target.value }))}
                              className="input-field"
                            />
                          </div>
                          <div>
                            <label className="label">Company Email</label>
                            <input
                              type="email"
                              value={companyForm.email}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, email: e.target.value }))}
                              className="input-field"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="label">Website</label>
                            <input
                              value={companyForm.website}
                              disabled={!isAdmin}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, website: e.target.value }))}
                              className="input-field"
                              placeholder="https://company.com"
                            />
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                            <button type="button" onClick={() => initCompanyForms(savedCompany)} className="btn-secondary">
                              Cancel
                            </button>
                            <button type="submit" disabled={saving} className="btn-primary">
                              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                              Save Company Info
                            </button>
                          </div>
                        )}
                      </form>
                    )}

                    {/* 1C. Addresses Form */}
                    {companySubTab === 'addresses' && companyForm && (
                      <form onSubmit={handleSaveCompany} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-6">
                        {[
                          { key: 'address', label: 'Registered Office Address' },
                          { key: 'billingAddress', label: 'Billing Address', copyFrom: 'address', copyLabel: 'Copy Registered' },
                          { key: 'shippingAddress', label: 'Shipping / Dispatch Address', copyFrom: 'billingAddress', copyLabel: 'Copy Billing' },
                        ].map((blk) => (
                          <div key={blk.key} className="space-y-3 pb-5 border-b border-slate-100 last:border-0 last:pb-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                                <MapPin className="h-4 w-4 text-navy-700" />
                                {blk.label}
                              </h4>
                              {blk.copyFrom && isAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.copyFrom] } }))
                                  }
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                >
                                  {blk.copyLabel}
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                              <div className="sm:col-span-2">
                                <label className="label">Street / Door No</label>
                                <input
                                  disabled={!isAdmin}
                                  value={companyForm[blk.key]?.street || ''}
                                  onChange={(e) =>
                                    setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.key], street: e.target.value } }))
                                  }
                                  className="input-field"
                                />
                              </div>
                              <div>
                                <label className="label">City</label>
                                <input
                                  disabled={!isAdmin}
                                  value={companyForm[blk.key]?.city || ''}
                                  onChange={(e) =>
                                    setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.key], city: e.target.value } }))
                                  }
                                  className="input-field"
                                />
                              </div>
                              <div>
                                <label className="label">State</label>
                                <input
                                  disabled={!isAdmin}
                                  value={companyForm[blk.key]?.state || ''}
                                  onChange={(e) =>
                                    setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.key], state: e.target.value } }))
                                  }
                                  className="input-field"
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="label">PIN Code</label>
                                  <input
                                    disabled={!isAdmin}
                                    value={companyForm[blk.key]?.pincode || ''}
                                    onChange={(e) =>
                                      setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.key], pincode: e.target.value } }))
                                    }
                                    className="input-field"
                                  />
                                </div>
                                <div>
                                  <label className="label">Country</label>
                                  <input
                                    disabled={!isAdmin}
                                    value={companyForm[blk.key]?.country || 'India'}
                                    onChange={(e) =>
                                      setCompanyForm((p) => ({ ...p, [blk.key]: { ...p[blk.key], country: e.target.value } }))
                                    }
                                    className="input-field"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}

                        {isAdmin && (
                          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2">
                            <button type="button" onClick={() => initCompanyForms(savedCompany)} className="btn-secondary">
                              Cancel
                            </button>
                            <button type="submit" disabled={saving} className="btn-primary">
                              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                              Save Addresses
                            </button>
                          </div>
                        )}
                      </form>
                    )}

                    {/* 1D. Logo Upload */}
                    {companySubTab === 'logo' && (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                          <div className="h-32 w-44 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden p-2 flex-shrink-0">
                            {logoPreview ? (
                              <img src={logoPreview} alt="Logo Preview" className="max-h-full max-w-full object-contain" />
                            ) : (
                              <span className="text-xs text-slate-400 text-center">No Logo Uploaded</span>
                            )}
                          </div>
                          <div className="space-y-3 min-w-0 flex-1">
                            <div>
                              <h4 className="text-sm font-bold text-slate-900">Company Logo Upload &amp; Preview</h4>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Upload PNG, JPG, or WEBP up to 2 MB. Used in Sales Invoices, Purchase Documents, and Financial Reports.
                              </p>
                            </div>
                            {isAdmin && (
                              <div className="flex flex-wrap items-center gap-2.5">
                                <label className="btn-secondary cursor-pointer text-xs sm:text-sm">
                                  <Upload className="h-4 w-4" />
                                  Choose Image
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleLogoFileChange}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={saving || !logoPreview}
                                  onClick={handleUploadLogo}
                                  className="btn-primary text-xs sm:text-sm disabled:opacity-50"
                                >
                                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                  Save Logo
                                </button>
                                {savedCompany?.logo?.dataUrl && (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleRemoveLogo}
                                    className="px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs sm:text-sm font-semibold hover:bg-red-50 inline-flex items-center gap-1.5"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Remove
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 1E. Company Configuration */}
                    {companySubTab === 'config' && companyForm && (
                      <form onSubmit={handleSaveCompany} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div>
                            <label className="label">Default Currency</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.currency}
                              onChange={(e) => setCompanyForm((p) => ({ ...p, currency: e.target.value }))}
                              className="input-field"
                            >
                              <option value="INR">INR — Indian Rupee</option>
                              <option value="USD">USD — US Dollar</option>
                              <option value="EUR">EUR — Euro</option>
                              <option value="GBP">GBP — British Pound</option>
                              <option value="AED">AED — UAE Dirham</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Default Date Format</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.numberFormat.dateFormat}
                              onChange={(e) =>
                                setCompanyForm((p) => ({ ...p, numberFormat: { ...p.numberFormat, dateFormat: e.target.value } }))
                              }
                              className="input-field"
                            >
                              <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                              <option value="MM-DD-YYYY">MM-DD-YYYY</option>
                              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                              <option value="DD MMM YYYY">DD MMM YYYY</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Number Formatting</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.numberFormat.numberSystem}
                              onChange={(e) =>
                                setCompanyForm((p) => ({ ...p, numberFormat: { ...p.numberFormat, numberSystem: e.target.value } }))
                              }
                              className="input-field"
                            >
                              <option value="indian">Indian (1,00,000.00)</option>
                              <option value="international">International (100,000.00)</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Decimal Places</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.numberFormat.decimalPlaces}
                              onChange={(e) =>
                                setCompanyForm((p) => ({
                                  ...p,
                                  numberFormat: { ...p.numberFormat, decimalPlaces: Number(e.target.value) },
                                }))
                              }
                              className="input-field"
                            >
                              <option value={0}>0</option>
                              <option value={2}>2 (Default)</option>
                              <option value={3}>3</option>
                              <option value={4}>4</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">GST Registration Type</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.taxConfig.gstRegistrationType}
                              onChange={(e) =>
                                setCompanyForm((p) => ({
                                  ...p,
                                  taxConfig: { ...p.taxConfig, gstRegistrationType: e.target.value },
                                }))
                              }
                              className="input-field"
                            >
                              <option value="Regular">Regular</option>
                              <option value="Composition">Composition</option>
                              <option value="Unregistered">Unregistered</option>
                            </select>
                          </div>
                          <div>
                            <label className="label">Default GST Mode</label>
                            <select
                              disabled={!isAdmin}
                              value={companyForm.taxConfig.defaultGstType}
                              onChange={(e) =>
                                setCompanyForm((p) => ({
                                  ...p,
                                  taxConfig: { ...p.taxConfig, defaultGstType: e.target.value },
                                }))
                              }
                              className="input-field"
                            >
                              <option value="CGST_SGST">Intra-State (CGST + SGST)</option>
                              <option value="IGST">Inter-State (IGST)</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-4 pt-2 text-xs sm:text-sm">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!isAdmin}
                              checked={companyForm.taxConfig.reverseChargeApplicable}
                              onChange={(e) =>
                                setCompanyForm((p) => ({
                                  ...p,
                                  taxConfig: { ...p.taxConfig, reverseChargeApplicable: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-navy-800"
                            />
                            <span>Enable Reverse Charge Mechanism (RCM) by default</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!isAdmin}
                              checked={companyForm.taxConfig.defaultTdsEnabled}
                              onChange={(e) =>
                                setCompanyForm((p) => ({
                                  ...p,
                                  taxConfig: { ...p.taxConfig, defaultTdsEnabled: e.target.checked },
                                }))
                              }
                              className="h-4 w-4 rounded border-slate-300 text-navy-800"
                            />
                            <span>Apply TDS defaults on eligible payments</span>
                          </label>
                        </div>

                        {isAdmin && (
                          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                            <button type="button" onClick={() => initCompanyForms(savedCompany)} className="btn-secondary">
                              Cancel
                            </button>
                            <button type="submit" disabled={saving} className="btn-primary">
                              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                              Save Configuration
                            </button>
                          </div>
                        )}
                      </form>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ==================== TAB 2: FINANCIAL YEAR ==================== */}
            {activeTab === 'financial-year' && (
              <div className="space-y-4">
                {/* Active Financial Year Hero Card */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-semibold text-navy-700 uppercase tracking-wide">
                      Current Active Financial Year
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                      {currentFy ? `${currentFy.name} (${currentFy.code})` : 'No Active Financial Year'}
                    </h3>
                    {currentFy && (
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                        Period: {formatDate(currentFy.startDate)} to {formatDate(currentFy.endDate)} · Status:{' '}
                        <span className="font-semibold text-emerald-700">{currentFy.status}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isFinanceOrAdmin && (
                      <button type="button" onClick={handleOpenFyHistory} className="btn-secondary text-xs sm:text-sm">
                        <History className="h-4 w-4" />
                        FY History
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setFyFormModal({ open: true, mode: 'create', fy: null })}
                        className="btn-primary text-xs sm:text-sm"
                      >
                        <Plus className="h-4 w-4" />
                        Create Financial Year
                      </button>
                    )}
                  </div>
                </div>

                {/* Financial Years List */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {financialYears.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">No financial years configured yet.</div>
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                              <th className="px-4 py-3">Financial Year</th>
                              <th className="px-4 py-3">Period</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3">Closing Summary</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-sm">
                            {financialYears.map((fy) => (
                              <tr key={fy._id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900">{fy.name}</span>
                                    {fy.isCurrent && (
                                      <span className="px-2 py-0.5 rounded-full bg-navy-800 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                                        <Star className="h-3 w-3" /> Current
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs font-mono text-slate-400">{fy.code}</span>
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">
                                  {formatDate(fy.startDate)} — {formatDate(fy.endDate)}
                                </td>
                                <td className="px-4 py-3">
                                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${FY_STATUS_BADGE[fy.status] || ''}`}>
                                    {fy.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-500">
                                  {fy.status === 'Closed' ? (
                                    <span>
                                      Closed {formatDate(fy.closedAt)} · Net P&amp;L: ₹{Number(fy.closingSummary?.netProfitLoss || 0).toLocaleString('en-IN')}
                                    </span>
                                  ) : (
                                    <span>Open for transactions</span>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {isAdmin && !fy.isCurrent && fy.status !== 'Closed' && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetCurrentFy(fy)}
                                        className="px-2.5 py-1 rounded-lg bg-navy-50 text-navy-800 text-xs font-semibold hover:bg-navy-100"
                                      >
                                        Set Current
                                      </button>
                                    )}
                                    {isAdmin && fy.status !== 'Closed' && (
                                      <button
                                        type="button"
                                        onClick={() => setFyFormModal({ open: true, mode: 'edit', fy })}
                                        className="p-1.5 rounded-lg text-slate-500 hover:text-navy-800 hover:bg-slate-100"
                                        title="Edit Financial Year"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                    )}
                                    {isAdmin && fy.status !== 'Closed' && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenCloseFy(fy)}
                                        className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 inline-flex items-center gap-1"
                                      >
                                        <Lock className="h-3.5 w-3.5" /> Close FY
                                      </button>
                                    )}
                                    {isAdmin && fy.status === 'Closed' && (
                                      <button
                                        type="button"
                                        onClick={() => setFyReopenModal({ open: true, fy })}
                                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" /> Reopen
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <div className="md:hidden divide-y divide-slate-200">
                        {financialYears.map((fy) => (
                          <div key={fy._id} className="p-4 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-bold text-slate-900">{fy.name}</p>
                                <p className="font-mono text-slate-400">{fy.code}</p>
                              </div>
                              <div className="flex items-center gap-1">
                                {fy.isCurrent && (
                                  <span className="px-2 py-0.5 rounded-full bg-navy-800 text-white text-[10px] font-semibold">Current</span>
                                )}
                                <span className={`px-2 py-0.5 rounded-full font-semibold ${FY_STATUS_BADGE[fy.status] || ''}`}>
                                  {fy.status}
                                </span>
                              </div>
                            </div>
                            <p className="text-slate-600">
                              {formatDate(fy.startDate)} — {formatDate(fy.endDate)}
                            </p>
                            {isAdmin && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {!fy.isCurrent && fy.status !== 'Closed' && (
                                  <button type="button" onClick={() => handleSetCurrentFy(fy)} className="px-2.5 py-1 rounded-lg bg-navy-50 text-navy-800 font-semibold">
                                    Set Current
                                  </button>
                                )}
                                {fy.status !== 'Closed' && (
                                  <>
                                    <button type="button" onClick={() => setFyFormModal({ open: true, mode: 'edit', fy })} className="px-2.5 py-1 rounded-lg border border-slate-200">
                                      Edit
                                    </button>
                                    <button type="button" onClick={() => handleOpenCloseFy(fy)} className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
                                      Close FY
                                    </button>
                                  </>
                                )}
                                {fy.status === 'Closed' && (
                                  <button type="button" onClick={() => setFyReopenModal({ open: true, fy })} className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold">
                                    Reopen
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ==================== TAB 3: PREFERENCES ==================== */}
            {activeTab === 'preferences' && prefForm && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {PREF_SUBTABS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPrefSubTab(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        prefSubTab === id
                          ? 'bg-navy-50 text-navy-900 border-navy-200'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                {/* 3A. General Preferences */}
                {prefSubTab === 'general' && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="label">Application Language</label>
                        <select
                          value={prefForm.general.language}
                          onChange={(e) => setPrefForm((p) => ({ ...p, general: { ...p.general, language: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="en-IN">English (India)</option>
                          <option value="en-US">English (US)</option>
                          <option value="ta-IN">Tamil (தமிழ்)</option>
                          <option value="hi-IN">Hindi (हिन्दी)</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Default Landing Page</label>
                        <select
                          value={prefForm.general.defaultLandingPage}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, general: { ...p.general, defaultLandingPage: e.target.value } }))
                          }
                          className="input-field"
                        >
                          <option value="/dashboard">Executive Dashboard</option>
                          <option value="/sales">Sales Pipeline</option>
                          <option value="/accounting">Accounting &amp; Ledger</option>
                          <option value="/reports">Reports &amp; Analytics</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Date Format</label>
                        <select
                          value={prefForm.general.dateFormat}
                          onChange={(e) => setPrefForm((p) => ({ ...p, general: { ...p.general, dateFormat: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                          <option value="MM-DD-YYYY">MM-DD-YYYY</option>
                          <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                          <option value="DD MMM YYYY">DD MMM YYYY</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Time Zone</label>
                        <select
                          value={prefForm.general.timeZone}
                          onChange={(e) => setPrefForm((p) => ({ ...p, general: { ...p.general, timeZone: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="Asia/Kolkata">Asia/Kolkata (IST UTC+5:30)</option>
                          <option value="UTC">UTC</option>
                          <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                          <option value="America/New_York">America/New_York (EST)</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Number Format</label>
                        <select
                          value={prefForm.general.numberFormat}
                          onChange={(e) => setPrefForm((p) => ({ ...p, general: { ...p.general, numberFormat: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="indian">Indian (Lakhs / Crores)</option>
                          <option value="international">International (Millions)</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Currency Display</label>
                        <select
                          value={prefForm.general.currencyDisplay}
                          onChange={(e) => setPrefForm((p) => ({ ...p, general: { ...p.general, currencyDisplay: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="symbol">Symbol (₹1,000.00)</option>
                          <option value="code">ISO Code (INR 1,000.00)</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                      <button type="button" onClick={() => setPrefForm(JSON.parse(JSON.stringify(savedPrefs)))} className="btn-secondary">
                        Cancel
                      </button>
                      <button type="button" disabled={saving} onClick={() => handleSavePrefsSection('general')} className="btn-primary">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Save General Preferences
                      </button>
                    </div>
                  </div>
                )}

                {/* 3B. Financial Preferences */}
                {prefSubTab === 'financial' && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="label">Default Currency</label>
                        <select
                          disabled={!isAdmin}
                          value={prefForm.financial.defaultCurrency}
                          onChange={(e) => setPrefForm((p) => ({ ...p, financial: { ...p.financial, defaultCurrency: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="INR">INR</option>
                          <option value="USD">USD</option>
                          <option value="EUR">EUR</option>
                          <option value="GBP">GBP</option>
                          <option value="AED">AED</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Currency Symbol</label>
                        <input
                          disabled={!isAdmin}
                          value={prefForm.financial.currencySymbol}
                          onChange={(e) => setPrefForm((p) => ({ ...p, financial: { ...p.financial, currencySymbol: e.target.value } }))}
                          className="input-field"
                        />
                      </div>
                      <div>
                        <label className="label">Decimal Places</label>
                        <select
                          disabled={!isAdmin}
                          value={prefForm.financial.decimalPlaces}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, financial: { ...p.financial, decimalPlaces: Number(e.target.value) } }))
                          }
                          className="input-field"
                        >
                          <option value={0}>0</option>
                          <option value={2}>2</option>
                          <option value={3}>3</option>
                          <option value={4}>4</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Accounting Basis</label>
                        <select
                          disabled={!isAdmin}
                          value={prefForm.financial.accountingBasis}
                          onChange={(e) => setPrefForm((p) => ({ ...p, financial: { ...p.financial, accountingBasis: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="accrual">Accrual Basis (Standard)</option>
                          <option value="cash">Cash Basis</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Default Payment Terms</label>
                        <input
                          disabled={!isAdmin}
                          value={prefForm.financial.defaultPaymentTerms}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, financial: { ...p.financial, defaultPaymentTerms: e.target.value } }))
                          }
                          className="input-field"
                        />
                      </div>
                      <div>
                        <label className="label">Tax Display Mode</label>
                        <select
                          disabled={!isAdmin}
                          value={prefForm.financial.taxDisplay}
                          onChange={(e) => setPrefForm((p) => ({ ...p, financial: { ...p.financial, taxDisplay: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="exclusive">Tax Exclusive (Subtotal + Tax)</option>
                          <option value="inclusive">Tax Inclusive</option>
                        </select>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                        <button type="button" onClick={() => setPrefForm(JSON.parse(JSON.stringify(savedPrefs)))} className="btn-secondary">
                          Cancel
                        </button>
                        <button type="button" disabled={saving} onClick={() => handleSavePrefsSection('financial')} className="btn-primary">
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                          Save Financial Preferences
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 3C. Notification Preferences */}
                {prefSubTab === 'notifications' && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                        capabilities.smtpConfigured
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {capabilities.smtpConfigured ? (
                        <CheckCircle2 className="h-4 w-4 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold">
                          Channel Status: In-App Notifications Active · SMTP Email{' '}
                          {capabilities.smtpConfigured ? 'Configured' : 'Not Configured'}
                        </p>
                        {!capabilities.smtpConfigured && (
                          <p className="mt-0.5">
                            External email notifications require SMTP environment credentials (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`). In-app alerts remain active.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                      {[
                        { key: 'inAppEnabled', label: 'In-App Notifications & Dashboard Alerts' },
                        { key: 'emailEnabled', label: 'Email Notifications (requires configured SMTP)' },
                        { key: 'paymentReminders', label: 'Customer Payment Reminders' },
                        { key: 'invoiceReminders', label: 'Sales Invoice Reminders' },
                        { key: 'approvalNotifications', label: 'Approval & Workflow Notifications' },
                        { key: 'dueDateNotifications', label: 'Payable / Due-Date Alerts' },
                      ].map((item) => (
                        <label key={item.key} className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={Boolean(prefForm.notifications[item.key])}
                            onChange={(e) =>
                              setPrefForm((p) => ({
                                ...p,
                                notifications: { ...p.notifications, [item.key]: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 rounded border-slate-300 text-navy-800"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="max-w-xs">
                      <label className="label">Reminder Lead Days Before Due Date</label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={prefForm.notifications.reminderDaysBeforeDue ?? 3}
                        onChange={(e) =>
                          setPrefForm((p) => ({
                            ...p,
                            notifications: { ...p.notifications, reminderDaysBeforeDue: Number(e.target.value) },
                          }))
                        }
                        className="input-field"
                      />
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                      <button type="button" onClick={() => setPrefForm(JSON.parse(JSON.stringify(savedPrefs)))} className="btn-secondary">
                        Cancel
                      </button>
                      <button type="button" disabled={saving} onClick={() => handleSavePrefsSection('notifications')} className="btn-primary">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Save Notification Preferences
                      </button>
                    </div>
                  </div>
                )}

                {/* 3D. Display Preferences */}
                {prefSubTab === 'display' && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="label">Table Page Size</label>
                        <select
                          value={prefForm.display.tablePageSize}
                          onChange={(e) => setPrefForm((p) => ({ ...p, display: { ...p.display, tablePageSize: Number(e.target.value) } }))}
                          className="input-field"
                        >
                          <option value={10}>10 rows / page</option>
                          <option value={15}>15 rows / page</option>
                          <option value={25}>25 rows / page</option>
                          <option value={50}>50 rows / page</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Default Sort Order</label>
                        <select
                          value={prefForm.display.defaultSortOrder}
                          onChange={(e) => setPrefForm((p) => ({ ...p, display: { ...p.display, defaultSortOrder: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="desc">Newest First (Descending)</option>
                          <option value="asc">Oldest First (Ascending)</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Density Mode</label>
                        <select
                          value={prefForm.display.theme}
                          onChange={(e) => setPrefForm((p) => ({ ...p, display: { ...p.display, theme: e.target.value } }))}
                          className="input-field"
                        >
                          <option value="light">Standard ERP Light</option>
                          <option value="compact">Compact Tables</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-xs sm:text-sm">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(prefForm.display.showDashboardKpis)}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, display: { ...p.display, showDashboardKpis: e.target.checked } }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-navy-800"
                        />
                        <span>Show Financial KPI Cards on Dashboard</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(prefForm.display.showDashboardAlerts)}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, display: { ...p.display, showDashboardAlerts: e.target.checked } }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-navy-800"
                        />
                        <span>Show Credit &amp; Compliance Alerts Panel</span>
                      </label>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
                      <button type="button" onClick={() => setPrefForm(JSON.parse(JSON.stringify(savedPrefs)))} className="btn-secondary">
                        Cancel
                      </button>
                      <button type="button" disabled={saving} onClick={() => handleSavePrefsSection('display')} className="btn-primary">
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Save Display Preferences
                      </button>
                    </div>
                  </div>
                )}

                {/* 3E. Document & Numbering Preferences */}
                {prefSubTab === 'documents' && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="label">Default Invoice Template</label>
                        <select
                          disabled={!isAdmin}
                          value={prefForm.documents.defaultInvoiceTemplate}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, documents: { ...p.documents, defaultInvoiceTemplate: e.target.value } }))
                          }
                          className="input-field"
                        >
                          <option value="modern">Modern ERP Print</option>
                          <option value="classic">Classic Tax Invoice</option>
                          <option value="compact">Compact Single-Page</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2.5 text-xs sm:text-sm pt-5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={Boolean(prefForm.documents.showCompanyLogoOnDocs)}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, documents: { ...p.documents, showCompanyLogoOnDocs: e.target.checked } }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-navy-800"
                        />
                        <span>Display Company Logo on Invoices &amp; Bills</span>
                      </label>
                      <label className="flex items-center gap-2.5 text-xs sm:text-sm pt-5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={Boolean(prefForm.documents.showGstinOnDocs)}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, documents: { ...p.documents, showGstinOnDocs: e.target.checked } }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-navy-800"
                        />
                        <span>Show GSTIN &amp; Registration Numbers</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Default Terms &amp; Conditions</label>
                        <textarea
                          rows={2}
                          disabled={!isAdmin}
                          value={prefForm.documents.defaultTermsAndConditions}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, documents: { ...p.documents, defaultTermsAndConditions: e.target.value } }))
                          }
                          className="input-field text-xs"
                        />
                      </div>
                      <div>
                        <label className="label">Default Document Footer</label>
                        <textarea
                          rows={2}
                          disabled={!isAdmin}
                          value={prefForm.documents.defaultFooterNote}
                          onChange={(e) =>
                            setPrefForm((p) => ({ ...p, documents: { ...p.documents, defaultFooterNote: e.target.value } }))
                          }
                          className="input-field text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                        Document Numbering Sequences (Validated Against Existing Documents)
                      </h4>
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse min-w-[540px]">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                              <th className="px-3 py-2.5">Document Type</th>
                              <th className="px-3 py-2.5">Prefix</th>
                              <th className="px-3 py-2.5">Next Sequence #</th>
                              <th className="px-3 py-2.5">Zero Padding</th>
                              <th className="px-3 py-2.5">Preview Next ID</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {Object.entries(SEQUENCE_LABELS).map(([seqKey, seqLabel]) => {
                              const seq = prefForm.documents.sequences?.[seqKey] || { prefix: '', nextNumber: 1, padding: 3 }
                              const preview = `${seq.prefix}${String(seq.nextNumber || 1).padStart(seq.padding || 3, '0')}`
                              return (
                                <tr key={seqKey}>
                                  <td className="px-3 py-2 font-semibold text-slate-800">{seqLabel}</td>
                                  <td className="px-3 py-2">
                                    <input
                                      disabled={!isAdmin}
                                      value={seq.prefix}
                                      onChange={(e) =>
                                        setPrefForm((p) => ({
                                          ...p,
                                          documents: {
                                            ...p.documents,
                                            sequences: {
                                              ...p.documents.sequences,
                                              [seqKey]: { ...seq, prefix: e.target.value.toUpperCase() },
                                            },
                                          },
                                        }))
                                      }
                                      className="input-field py-1 text-xs font-mono uppercase w-32"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <input
                                      type="number"
                                      min={1}
                                      disabled={!isAdmin}
                                      value={seq.nextNumber}
                                      onChange={(e) =>
                                        setPrefForm((p) => ({
                                          ...p,
                                          documents: {
                                            ...p.documents,
                                            sequences: {
                                              ...p.documents.sequences,
                                              [seqKey]: { ...seq, nextNumber: Math.max(1, Number(e.target.value) || 1) },
                                            },
                                          },
                                        }))
                                      }
                                      className="input-field py-1 text-xs w-20"
                                    />
                                  </td>
                                  <td className="px-3 py-2">
                                    <select
                                      disabled={!isAdmin}
                                      value={seq.padding}
                                      onChange={(e) =>
                                        setPrefForm((p) => ({
                                          ...p,
                                          documents: {
                                            ...p.documents,
                                            sequences: {
                                              ...p.documents.sequences,
                                              [seqKey]: { ...seq, padding: Number(e.target.value) },
                                            },
                                          },
                                        }))
                                      }
                                      className="input-field py-1 text-xs w-20"
                                    >
                                      <option value={3}>3</option>
                                      <option value={4}>4</option>
                                      <option value={5}>5</option>
                                    </select>
                                  </td>
                                  <td className="px-3 py-2 font-mono font-semibold text-navy-800">{preview}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2">
                        <button type="button" onClick={() => setPrefForm(JSON.parse(JSON.stringify(savedPrefs)))} className="btn-secondary">
                          Cancel
                        </button>
                        <button type="button" disabled={saving} onClick={() => handleSavePrefsSection('documents')} className="btn-primary">
                          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                          Save Document Preferences
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB 4: SETTINGS AUDIT TRAIL ==================== */}
            {activeTab === 'audit' && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Settings &amp; Financial Year Change History</h3>
                  <p className="text-xs text-slate-500">
                    Tracks company profile edits, logo updates, preference changes &amp; financial year closing/reopening
                  </p>
                </div>
                {auditLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">No settings audit events recorded yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <div key={log._id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-navy-50 text-navy-800 font-semibold uppercase text-[10px]">
                              {log.action}
                            </span>
                            <span className="font-semibold text-slate-800">{log.voucherNumber}</span>
                            {log.performedBy?.name && <span className="text-slate-500">by {log.performedBy.name}</span>}
                          </div>
                          <p className="text-slate-600 break-words">{log.details}</p>
                        </div>
                        <span className="text-slate-400 flex-shrink-0">{formatDate(log.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {fyFormModal.open && (
        <FinancialYearFormModal
          mode={fyFormModal.mode}
          initialFy={fyFormModal.fy}
          onClose={() => setFyFormModal({ open: false, mode: 'create', fy: null })}
          onSaved={handleSaveFy}
        />
      )}

      {fyCloseModal.open && (
        <FinancialYearCloseModal
          fy={fyCloseModal.fy}
          preview={fyCloseModal.preview}
          loading={fyCloseModal.loading}
          onClose={() => setFyCloseModal({ open: false, fy: null, loading: false, preview: null })}
          onConfirmClose={handleConfirmCloseFy}
        />
      )}

      {fyReopenModal.open && (
        <FinancialYearReopenModal
          fy={fyReopenModal.fy}
          onClose={() => setFyReopenModal({ open: false, fy: null })}
          onConfirmReopen={handleConfirmReopenFy}
        />
      )}

      {fyHistoryModal.open && (
        <FinancialYearHistoryModal
          years={fyHistoryModal.years}
          auditLogs={fyHistoryModal.auditLogs}
          onClose={() => setFyHistoryModal({ open: false, years: [], auditLogs: [] })}
        />
      )}

      {confirmModal.open && (
        <ConfirmDialog
          title={confirmModal.title}
          message={confirmModal.message}
          loading={saving}
          onClose={() => setConfirmModal({ open: false, title: '', message: '', onConfirm: null })}
          onConfirm={confirmModal.onConfirm}
        />
      )}
    </DashboardLayout>
  )
}

export default SettingsPage
