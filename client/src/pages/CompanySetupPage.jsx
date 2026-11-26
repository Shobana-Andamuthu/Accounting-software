import React, { useState, useEffect, useRef } from 'react'
import {
  Building2,
  Receipt,
  FileCheck2,
  Calendar,
  Percent,
  Upload,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  Landmark,
  Shield,
  FileText,
  MapPin,
  Sparkles,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import companyService from '../services/companyService'

// List of Indian States with official 2-digit GST state codes
const INDIAN_STATES = [
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
]

const FINANCIAL_YEARS = [
  { fy: '2026-2027', start: '2026-04-01', end: '2027-03-31' },
  { fy: '2025-2026', start: '2025-04-01', end: '2026-03-31' },
  { fy: '2024-2025', start: '2024-04-01', end: '2025-03-31' },
]

const CompanySetupPage = () => {
  const [activeTab, setActiveTab] = useState('profile')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState('')
  const [saveError, setSaveError] = useState('')
  const [logoPreview, setLogoPreview] = useState('')
  const fileInputRef = useRef(null)

  // Form state
  const [form, setForm] = useState({
    businessName: 'AccuBooks Enterprises',
    tradeName: 'AccuBooks',
    businessType: 'Private Limited',
    email: 'billing@accubooks.com',
    phone: '+91 98765 43210',
    website: 'https://accubooks.com',
    pan: 'AAACA1234F',
    cin: 'U72900TN2026PTC123456',
    gstin: '33AAACA1234F1Z5',
    state: 'Tamil Nadu',
    stateCode: '33',
    address: {
      street: '123 Anna Salai, Mount Road',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600002',
      country: 'India',
    },
    financialYear: {
      currentFY: '2026-2027',
      startDate: '2026-04-01',
      endDate: '2027-03-31',
      booksBeginningDate: '2026-04-01',
    },
    logo: '',
    invoiceConfig: {
      prefix: 'INV/26-27/',
      startingNumber: 1,
      suffix: '',
      templateStyle: 'modern',
      termsAndConditions:
        '1. Goods once sold will not be accepted back or exchanged.\n2. Payment is due within 15 days of invoice date.\n3. Delayed payments are subject to 18% p.a. interest.\n4. Disputes subject to local jurisdiction only.',
      notes: 'Thank you for your business!',
      bankDetails: {
        bankName: 'HDFC Bank',
        accountName: 'AccuBooks Enterprises',
        accountNumber: '50200012345678',
        ifscCode: 'HDFC0001234',
        branch: 'Mount Road, Chennai',
        upiId: 'accubooks@hdfcbank',
      },
      signatory: {
        name: 'Authorized Signatory',
        designation: 'Finance Director',
        signatureImage: '',
      },
    },
    taxDefaults: {
      defaultGstRate: 18,
      isComposition: false,
      reverseChargeDefault: false,
      pricesIncludeTax: false,
      hsnMandatory: true,
      compositionRate: 1,
    },
  })

  // Load company profile from backend
  useEffect(() => {
    const fetchCompany = async () => {
      try {
        setLoading(true)
        const res = await companyService.getCompany()
        if (res.data?.data) {
          const comp = res.data.data
          setForm((prev) => ({
            ...prev,
            ...comp,
            address: { ...prev.address, ...(comp.address || {}) },
            financialYear: { ...prev.financialYear, ...(comp.financialYear || {}) },
            invoiceConfig: {
              ...prev.invoiceConfig,
              ...(comp.invoiceConfig || {}),
              bankDetails: {
                ...prev.invoiceConfig.bankDetails,
                ...(comp.invoiceConfig?.bankDetails || {}),
              },
              signatory: {
                ...prev.invoiceConfig.signatory,
                ...(comp.invoiceConfig?.signatory || {}),
              },
            },
            taxDefaults: { ...prev.taxDefaults, ...(comp.taxDefaults || {}) },
          }))
          if (comp.logo) {
            setLogoPreview(comp.logo)
          }
        }
      } catch (err) {
        console.warn('Could not fetch existing company settings:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchCompany()
  }, [])

  // Auto-detect state from GSTIN or state selection
  const handleGstinChange = (e) => {
    const val = e.target.value.toUpperCase()
    setForm((f) => ({ ...f, gstin: val }))

    if (val.length >= 2) {
      const code = val.substring(0, 2)
      const matchedState = INDIAN_STATES.find((s) => s.code === code)
      if (matchedState) {
        setForm((f) => ({
          ...f,
          stateCode: code,
          state: matchedState.name,
          address: { ...f.address, state: matchedState.name },
        }))
      }
    }
  }

  const handleStateChange = (e) => {
    const selectedStateName = e.target.value
    const matchedState = INDIAN_STATES.find((s) => s.name === selectedStateName)
    setForm((f) => ({
      ...f,
      state: selectedStateName,
      stateCode: matchedState?.code || f.stateCode,
      address: { ...f.address, state: selectedStateName },
    }))
  }

  const handleFYChange = (e) => {
    const fyValue = e.target.value
    const matched = FINANCIAL_YEARS.find((f) => f.fy === fyValue)
    if (matched) {
      setForm((f) => ({
        ...f,
        financialYear: {
          ...f.financialYear,
          currentFY: matched.fy,
          startDate: matched.start,
          endDate: matched.end,
        },
      }))
    }
  }

  // Handle Logo Upload (Base64)
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setSaveError('Please select a valid image file (PNG, JPG, or SVG)')
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      setSaveError('Logo file size must be less than 2MB')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const base64 = reader.result
      setLogoPreview(base64)
      setForm((f) => ({ ...f, logo: base64 }))
      setSaveError('')
    }
    reader.readAsDataURL(file)
  }

  const handleRemoveLogo = () => {
    setLogoPreview('')
    setForm((f) => ({ ...f, logo: '' }))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // Save to Backend
  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setSaveSuccess('')
    setSaveError('')

    try {
      const res = await companyService.updateCompany(form)
      setSaveSuccess('Company profile and accounting setup saved successfully!')
      setTimeout(() => setSaveSuccess(''), 4000)
    } catch (err) {
      setSaveError(
        err?.response?.data?.message || err?.message || 'Failed to save company settings.'
      )
    } finally {
      setSaving(false)
    }
  }

  // Calculate Next Invoice Sample
  const sampleInvNum = `${form.invoiceConfig.prefix}${String(
    form.invoiceConfig.startingNumber || 1
  ).padStart(4, '0')}${form.invoiceConfig.suffix || ''}`

  return (
    <DashboardLayout>
      <div className="space-y-4 sm:space-y-6 max-w-full min-w-0 overflow-x-hidden animate-fade-in pb-12">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-navy-800 text-teal-400 flex items-center justify-center shadow-sm">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Company Setup & Configuration
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  Business identity, GSTIN registration, financial calendar & invoice branding
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-navy-800 hover:bg-navy-900 text-white font-semibold rounded-xl text-xs sm:text-sm shadow-sm transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60"
            >
              {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </div>

        {/* Feedback Alerts */}
        {saveSuccess && (
          <div className="animate-slide-up">
            <Alert type="success" message={saveSuccess} onClose={() => setSaveSuccess('')} />
          </div>
        )}
        {saveError && (
          <div className="animate-slide-up">
            <Alert type="error" message={saveError} onClose={() => setSaveError('')} />
          </div>
        )}

        {/* Horizontal Navigation Tabs (Scrollable on small screens) */}
        <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 bg-slate-100/90 rounded-2xl overflow-x-auto no-scrollbar text-xs sm:text-sm font-semibold text-slate-600">
          {[
            { id: 'profile', label: 'Business Profile', icon: Building2 },
            { id: 'gst', label: 'GST & State', icon: Shield },
            { id: 'fy', label: 'Financial Year', icon: Calendar },
            { id: 'invoice', label: 'Invoice Format', icon: Receipt },
            { id: 'tax', label: 'Tax Defaults', icon: Percent },
          ].map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl transition-all whitespace-nowrap flex-shrink-0 ${
                  active
                    ? 'bg-white text-navy-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-teal-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        {/* Form & Live Preview Grid */}
        <form onSubmit={handleSave}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Left Column: Active Tab Content (7 Cols on desktop) */}
            <div className="lg:col-span-7 space-y-5">
              {/* ── TAB 1: Business Profile & Logo ───────────────────────────────── */}
              {activeTab === 'profile' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-teal-600" />
                      <span>Business Identification & Contact</span>
                    </h2>
                    <p className="text-xs text-slate-500">Legal entity details as per tax records</p>
                  </div>

                  {/* Logo Upload Section */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Company Brand Logo
                    </label>
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {logoPreview ? (
                        <div className="h-18 w-32 sm:h-20 sm:w-36 rounded-xl border border-slate-300 bg-white p-2 flex items-center justify-center overflow-hidden flex-shrink-0 shadow-inner">
                          <img
                            src={logoPreview}
                            alt="Company Logo Preview"
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-18 w-32 sm:h-20 sm:w-36 rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400 text-xs flex-shrink-0">
                          <Upload className="h-5 w-5 mb-1 text-slate-400" />
                          <span>Upload Logo</span>
                        </div>
                      )}

                      <div className="space-y-2 text-center sm:text-left flex-1">
                        <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className="hidden"
                            id="logoUploadInput"
                          />
                          <label
                            htmlFor="logoUploadInput"
                            className="cursor-pointer px-3 py-1.5 rounded-lg bg-navy-800 text-white text-xs font-semibold hover:bg-navy-900 transition-colors shadow-sm inline-flex items-center gap-1.5"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>Choose Image</span>
                          </label>

                          {logoPreview && (
                            <button
                              type="button"
                              onClick={handleRemoveLogo}
                              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 transition-colors inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Supported formats: PNG, JPG, SVG (Max 2MB). Automatically prints on invoices and receipts.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Core Profile Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      label="Business / Legal Name *"
                      name="businessName"
                      value={form.businessName}
                      onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                      placeholder="e.g. AccuBooks Enterprises Pvt Ltd"
                      required
                    />

                    <FormField
                      label="Trade / Brand Name"
                      name="tradeName"
                      value={form.tradeName}
                      onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                      placeholder="e.g. AccuBooks"
                    />

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Business Entity Type *
                      </label>
                      <select
                        value={form.businessType}
                        onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                        className="input-field text-sm"
                      >
                        <option value="Proprietorship">Proprietorship (Individual)</option>
                        <option value="Partnership">Partnership Firm</option>
                        <option value="LLP">Limited Liability Partnership (LLP)</option>
                        <option value="Private Limited">Private Limited Company</option>
                        <option value="Public Limited">Public Limited Company</option>
                        <option value="Trust/Society">Trust / Society / NGO</option>
                        <option value="Individual">Individual / Freelancer</option>
                      </select>
                    </div>

                    <FormField
                      label="Official Email Address *"
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="billing@yourdomain.com"
                      required
                    />

                    <FormField
                      label="Phone / Mobile Number *"
                      name="phone"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      required
                    />

                    <FormField
                      label="Website URL"
                      name="website"
                      value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })}
                      placeholder="https://example.com"
                    />

                    <FormField
                      label="Permanent Account Number (PAN) *"
                      name="pan"
                      value={form.pan}
                      onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                      placeholder="AAACA1234F"
                      maxLength={10}
                      required
                    />

                    <FormField
                      label="Corporate Identity Number (CIN)"
                      name="cin"
                      value={form.cin}
                      onChange={(e) => setForm({ ...form, cin: e.target.value.toUpperCase() })}
                      placeholder="U72900TN2026PTC123456"
                    />
                  </div>

                  {/* Registered Address */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Registered Business Address
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <FormField
                          label="Street / Building Address *"
                          name="street"
                          value={form.address.street}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              address: { ...form.address, street: e.target.value },
                            })
                          }
                          placeholder="Door No, Street Name, Landmark"
                          required
                        />
                      </div>
                      <FormField
                        label="City / Town *"
                        name="city"
                        value={form.address.city}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            address: { ...form.address, city: e.target.value },
                          })
                        }
                        placeholder="Chennai"
                        required
                      />
                      <FormField
                        label="Pincode *"
                        name="pincode"
                        value={form.address.pincode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            address: { ...form.address, pincode: e.target.value },
                          })
                        }
                        placeholder="600002"
                        maxLength={6}
                        required
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 2: GSTIN & State ────────────────────────────────────────── */}
              {activeTab === 'gst' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Shield className="h-4 w-4 text-teal-600" />
                      <span>GSTIN & Tax Jurisdictions</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Indian Goods and Services Tax (GST) registration & Place of Supply
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200/70 flex items-start gap-3">
                    <Shield className="h-5 w-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <div className="text-xs text-teal-900 leading-relaxed">
                      <strong>Auto State Code Sync:</strong> Entering your 15-character GSTIN will automatically detect your 2-digit State Code (e.g. <code>33</code> for Tamil Nadu, <code>27</code> for Maharashtra).
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GST Identification Number (GSTIN) *
                      </label>
                      <input
                        type="text"
                        value={form.gstin}
                        onChange={handleGstinChange}
                        placeholder="33AAACA1234F1Z5"
                        maxLength={15}
                        className="input-field font-mono text-sm uppercase tracking-wider"
                        required
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Format: 2 digits (State) + 10 chars (PAN) + 1 digit (Entity) + Z + 1 checksum char
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        State (Place of Supply) *
                      </label>
                      <select
                        value={form.state}
                        onChange={handleStateChange}
                        className="input-field text-sm"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.code} - {st.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GST State Code
                      </label>
                      <input
                        type="text"
                        value={form.stateCode}
                        readOnly
                        className="input-field bg-slate-50 text-slate-500 cursor-not-allowed font-mono text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 3: Financial Year ───────────────────────────────────────── */}
              {activeTab === 'fy' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-teal-600" />
                      <span>Financial Year & Calendar</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Accounting period cycle (1st April to 31st March in India)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Active Financial Year *
                      </label>
                      <select
                        value={form.financialYear.currentFY}
                        onChange={handleFYChange}
                        className="input-field text-sm font-semibold"
                      >
                        {FINANCIAL_YEARS.map((f) => (
                          <option key={f.fy} value={f.fy}>
                            FY {f.fy} (1 Apr to 31 Mar)
                          </option>
                        ))}
                      </select>
                    </div>

                    <FormField
                      label="FY Beginning Date *"
                      name="startDate"
                      type="date"
                      value={form.financialYear.startDate}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          financialYear: { ...form.financialYear, startDate: e.target.value },
                        })
                      }
                      required
                    />

                    <FormField
                      label="FY Closing Date *"
                      name="endDate"
                      type="date"
                      value={form.financialYear.endDate}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          financialYear: { ...form.financialYear, endDate: e.target.value },
                        })
                      }
                      required
                    />

                    <div className="sm:col-span-2">
                      <FormField
                        label="Books Beginning From *"
                        name="booksBeginningDate"
                        type="date"
                        value={form.financialYear.booksBeginningDate}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            financialYear: {
                              ...form.financialYear,
                              booksBeginningDate: e.target.value,
                            },
                          })
                        }
                        required
                      />
                      <span className="text-[11px] text-slate-400 mt-1 block">
                        Entries and vouchers prior to this date cannot be created.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 4: Invoice Format & Branding ────────────────────────────── */}
              {activeTab === 'invoice' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Receipt className="h-4 w-4 text-teal-600" />
                      <span>Invoice Numbering & Template Branding</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Series prefix, sequence counter, bank details & terms
                    </p>
                  </div>

                  {/* Numbering Config */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                      label="Invoice Prefix *"
                      name="prefix"
                      value={form.invoiceConfig.prefix}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          invoiceConfig: { ...form.invoiceConfig, prefix: e.target.value },
                        })
                      }
                      placeholder="INV/26-27/"
                      required
                    />

                    <FormField
                      label="Starting Sequence *"
                      name="startingNumber"
                      type="number"
                      min={1}
                      value={form.invoiceConfig.startingNumber}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          invoiceConfig: {
                            ...form.invoiceConfig,
                            startingNumber: parseInt(e.target.value, 10) || 1,
                          },
                        })
                      }
                      required
                    />

                    <FormField
                      label="Suffix (Optional)"
                      name="suffix"
                      value={form.invoiceConfig.suffix}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          invoiceConfig: { ...form.invoiceConfig, suffix: e.target.value },
                        })
                      }
                      placeholder="e.g. /TN"
                    />
                  </div>

                  {/* Sample Preview Pill */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Next Invoice Number:</span>
                    <span className="font-mono font-bold text-navy-800 bg-white px-2.5 py-1 rounded-lg border border-slate-300">
                      {sampleInvNum}
                    </span>
                  </div>

                  {/* Bank Account Printed on Invoice */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Landmark className="h-4 w-4 text-purple-600" />
                      <span>Bank Account for Customer Payments</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        label="Bank Name *"
                        value={form.invoiceConfig.bankDetails.bankName}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              bankDetails: {
                                ...form.invoiceConfig.bankDetails,
                                bankName: e.target.value,
                              },
                            },
                          })
                        }
                        placeholder="HDFC Bank"
                      />
                      <FormField
                        label="Account Holder Name *"
                        value={form.invoiceConfig.bankDetails.accountName}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              bankDetails: {
                                ...form.invoiceConfig.bankDetails,
                                accountName: e.target.value,
                              },
                            },
                          })
                        }
                        placeholder="AccuBooks Enterprises"
                      />
                      <FormField
                        label="Account Number *"
                        value={form.invoiceConfig.bankDetails.accountNumber}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              bankDetails: {
                                ...form.invoiceConfig.bankDetails,
                                accountNumber: e.target.value,
                              },
                            },
                          })
                        }
                        placeholder="50200012345678"
                      />
                      <FormField
                        label="IFSC Code *"
                        value={form.invoiceConfig.bankDetails.ifscCode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              bankDetails: {
                                ...form.invoiceConfig.bankDetails,
                                ifscCode: e.target.value.toUpperCase(),
                              },
                            },
                          })
                        }
                        placeholder="HDFC0001234"
                      />
                      <div className="sm:col-span-2">
                        <FormField
                          label="UPI ID / VPA for Instant Payments"
                          value={form.invoiceConfig.bankDetails.upiId}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              invoiceConfig: {
                                ...form.invoiceConfig,
                                bankDetails: {
                                  ...form.invoiceConfig.bankDetails,
                                  upiId: e.target.value,
                                },
                              },
                            })
                          }
                          placeholder="accubooks@hdfcbank"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Signatory & Terms */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        label="Authorized Signatory Name"
                        value={form.invoiceConfig.signatory.name}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              signatory: {
                                ...form.invoiceConfig.signatory,
                                name: e.target.value,
                              },
                            },
                          })
                        }
                      />
                      <FormField
                        label="Designation"
                        value={form.invoiceConfig.signatory.designation}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              signatory: {
                                ...form.invoiceConfig.signatory,
                                designation: e.target.value,
                              },
                            },
                          })
                        }
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Standard Terms & Conditions (Printed on Invoice)
                      </label>
                      <textarea
                        rows={3}
                        value={form.invoiceConfig.termsAndConditions}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            invoiceConfig: {
                              ...form.invoiceConfig,
                              termsAndConditions: e.target.value,
                            },
                          })
                        }
                        className="input-field text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 5: Tax Defaults ────────────────────────────────────────── */}
              {activeTab === 'tax' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-5">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Percent className="h-4 w-4 text-teal-600" />
                      <span>Tax Defaults & GST Schemes</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Default tax rates, composition status & billing settings
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Default GST Rate (%)
                      </label>
                      <select
                        value={form.taxDefaults.defaultGstRate}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            taxDefaults: {
                              ...form.taxDefaults,
                              defaultGstRate: Number(e.target.value),
                            },
                          })
                        }
                        className="input-field text-sm font-semibold"
                      >
                        <option value={18}>18% (Standard Services / Goods)</option>
                        <option value={12}>12% (Standard Manufacturing)</option>
                        <option value={5}>5% (Essential Commodities)</option>
                        <option value={28}>28% (Luxury / De-merit Goods)</option>
                        <option value={0}>0% (Exempt / Nil Rated)</option>
                      </select>
                    </div>

                    {/* Composition Scheme Toggle */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-xs text-slate-900 block">
                          GST Composition Scheme
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Small business turnover &lt; ₹1.5 Cr
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={form.taxDefaults.isComposition}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            taxDefaults: {
                              ...form.taxDefaults,
                              isComposition: e.target.checked,
                            },
                          })
                        }
                        className="h-5 w-5 accent-teal-600 rounded cursor-pointer"
                      />
                    </div>

                    {/* Inclusive / Exclusive Toggle */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-xs text-slate-900 block">
                          Tax Inclusive Pricing
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Product prices include GST
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={form.taxDefaults.pricesIncludeTax}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            taxDefaults: {
                              ...form.taxDefaults,
                              pricesIncludeTax: e.target.checked,
                            },
                          })
                        }
                        className="h-5 w-5 accent-teal-600 rounded cursor-pointer"
                      />
                    </div>

                    {/* HSN Code Mandatory */}
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-xs text-slate-900 block">
                          HSN / SAC Mandatory
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Require HSN code on invoices
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={form.taxDefaults.hsnMandatory}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            taxDefaults: {
                              ...form.taxDefaults,
                              hsnMandatory: e.target.checked,
                            },
                          })
                        }
                        className="h-5 w-5 accent-teal-600 rounded cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Action Save Button */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 bg-navy-800 hover:bg-navy-900 text-white font-bold rounded-xl text-sm shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60"
                >
                  {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span>{saving ? 'Saving...' : 'Save Company Setup'}</span>
                </button>
              </div>
            </div>

            {/* Right Column: Live Printable Invoice Preview Card (5 Cols on desktop) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm sticky top-4">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-teal-600" />
                    <span className="text-sm font-bold text-slate-900">
                      Live Tax Invoice Preview
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                    Auto-Synchronized
                  </span>
                </div>

                {/* Simulated Invoice Document Paper */}
                <div className="border border-slate-300 rounded-xl bg-white p-4 text-[11px] sm:text-xs text-slate-700 shadow-sm space-y-3 font-sans">
                  {/* Invoice Header */}
                  <div className="flex items-start justify-between border-b border-slate-200 pb-3 gap-2">
                    <div className="space-y-0.5 min-w-0">
                      {logoPreview ? (
                        <img
                          src={logoPreview}
                          alt="Company Logo"
                          className="h-9 max-w-[130px] object-contain mb-1"
                        />
                      ) : (
                        <div className="text-base font-extrabold text-navy-900 tracking-tight truncate">
                          {form.businessName || 'Your Business Name'}
                        </div>
                      )}
                      <p className="font-semibold text-slate-900">{form.tradeName}</p>
                      <p className="text-slate-500 text-[10px] truncate">
                        {form.address.street}, {form.address.city} - {form.address.pincode}
                      </p>
                      <p className="text-slate-500 text-[10px]">
                        State: {form.state} ({form.stateCode})
                      </p>
                      <p className="text-slate-700 font-mono text-[10px] font-bold">
                        GSTIN: {form.gstin || '33XXXXXXXXXXXXX'}
                      </p>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 block uppercase">
                        Tax Invoice
                      </span>
                      <p className="font-mono font-bold text-slate-900 mt-1">{sampleInvNum}</p>
                      <p className="text-slate-400 text-[10px]">
                        Date: {new Date().toLocaleDateString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Sample Items Table */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-[10px]">
                      <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-semibold">
                        <tr>
                          <th className="p-1.5">Description</th>
                          <th className="p-1.5 text-center">Qty</th>
                          <th className="p-1.5 text-right">Rate</th>
                          <th className="p-1.5 text-right">Tax</th>
                          <th className="p-1.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="p-1.5 font-medium">Accounting Consulting Services</td>
                          <td className="p-1.5 text-center">1</td>
                          <td className="p-1.5 text-right">₹10,000</td>
                          <td className="p-1.5 text-right">{form.taxDefaults.defaultGstRate}%</td>
                          <td className="p-1.5 text-right font-semibold">₹10,000</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Totals Summary */}
                  <div className="flex justify-end pt-1">
                    <div className="w-48 space-y-1 text-right text-[10px]">
                      <div className="flex justify-between text-slate-500">
                        <span>Taxable Value:</span>
                        <span>₹10,000.00</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>CGST (9%):</span>
                        <span>₹900.00</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>SGST (9%):</span>
                        <span>₹900.00</span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1 text-xs">
                        <span>Grand Total:</span>
                        <span className="text-navy-900">₹11,800.00</span>
                      </div>
                    </div>
                  </div>

                  {/* Bank Details on Invoice */}
                  <div className="bg-slate-50 p-2 rounded border border-slate-200 text-[10px] space-y-0.5">
                    <p className="font-bold text-slate-800">Bank Details for NEFT / RTGS / IMPS:</p>
                    <p className="text-slate-600">
                      Bank: <strong>{form.invoiceConfig.bankDetails.bankName}</strong> | A/C:{' '}
                      <strong>{form.invoiceConfig.bankDetails.accountNumber}</strong>
                    </p>
                    <p className="text-slate-600">
                      IFSC: <strong>{form.invoiceConfig.bankDetails.ifscCode}</strong> | UPI:{' '}
                      <strong>{form.invoiceConfig.bankDetails.upiId}</strong>
                    </p>
                  </div>

                  {/* Signatory */}
                  <div className="flex justify-between items-end pt-2 text-[10px]">
                    <div className="text-slate-400 italic max-w-[200px]">
                      {form.invoiceConfig.notes}
                    </div>
                    <div className="text-center space-y-1">
                      <div className="h-6" />
                      <p className="font-bold text-slate-900 border-t border-slate-400 pt-1 px-4">
                        For {form.businessName}
                      </p>
                      <p className="text-slate-400 text-[9px]">
                        {form.invoiceConfig.signatory.designation}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 text-center">
                  <span className="text-[11px] text-slate-400">
                    Live reflection of your company settings on printed invoices
                  </span>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  )
}

export default CompanySetupPage
