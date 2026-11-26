import React, { useState, useEffect, useCallback } from 'react'
import {
  Users,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Phone,
  Mail,
  MapPin,
  FileText,
  IndianRupee,
  CheckCircle,
  XCircle,
  Loader2,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import Alert from '../components/common/Alert'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import customerService from '../services/customerService'

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  gstin: '',
  creditLimit: '',
  openingBalance: '',
  balanceType: 'receivable',
  isActive: true,
  notes: '',
  billingAddress: {
    street: '',
    city: '',
    state: '',
    pincode: '',
  },
}

const formatINR = (amount) => {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num)
}

const CustomersPage = () => {
  const { user } = useAuth()
  const canDelete = user?.role === 'super_admin' || user?.role === 'admin'

  const [customers, setCustomers] = useState([])
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    activeCustomers: 0,
    totalOpeningReceivable: 0,
  })
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formErrors, setFormErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const fetchCustomers = useCallback(async (page = 1) => {
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: 15 }
      if (search.trim()) params.search = search.trim()
      if (statusFilter !== 'all') params.status = statusFilter

      const res = await customerService.getCustomers(params)
      const data = res.data?.data || {}
      setCustomers(data.customers || [])
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 })
      setSummary(
        data.summary || { totalCustomers: 0, activeCustomers: 0, totalOpeningReceivable: 0 }
      )
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to load customers.')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [fetchCustomers])

  const openCreateModal = () => {
    setEditingCustomer(null)
    setForm(emptyForm)
    setFormErrors({})
    setModalOpen(true)
  }

  const openEditModal = (customer) => {
    setEditingCustomer(customer)
    setForm({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      gstin: customer.gstin || '',
      creditLimit: customer.creditLimit ?? '',
      openingBalance: customer.openingBalance ?? '',
      balanceType: customer.balanceType || 'receivable',
      isActive: customer.isActive !== undefined ? customer.isActive : true,
      notes: customer.notes || '',
      billingAddress: {
        street: customer.billingAddress?.street || '',
        city: customer.billingAddress?.city || '',
        state: customer.billingAddress?.state || '',
        pincode: customer.billingAddress?.pincode || '',
      },
    })
    setFormErrors({})
    setModalOpen(true)
  }

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target
    if (name.startsWith('address.')) {
      const addrKey = name.split('.')[1]
      setForm((prev) => ({
        ...prev,
        billingAddress: { ...prev.billingAddress, [addrKey]: value },
      }))
    } else {
      setForm((prev) => ({
        ...prev,
        [name]: type === 'checkbox' ? checked : value,
      }))
    }
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: '' }))
    }
  }

  const validateForm = () => {
    const errs = {}
    if (!form.name.trim() || form.name.trim().length < 2) {
      errs.name = 'Customer name must be at least 2 characters'
    }
    if (!form.phone.trim() || !/^\+?[\d\s\-().]{7,20}$/.test(form.phone.trim())) {
      errs.phone = 'Valid phone number is required'
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = 'Please enter a valid email address'
    }
    if (
      form.gstin.trim() &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(form.gstin.trim().toUpperCase())
    ) {
      errs.gstin = 'GSTIN must be 15 characters (e.g. 29ABCDE1234F1Z5)'
    }
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validateForm()) return

    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        creditLimit: Number(form.creditLimit) || 0,
        openingBalance: Number(form.openingBalance) || 0,
        balanceType: form.balanceType,
        isActive: form.isActive,
        notes: form.notes.trim(),
        billingAddress: form.billingAddress,
      }

      if (editingCustomer) {
        await customerService.updateCustomer(editingCustomer._id, payload)
        setSuccess('Customer updated successfully.')
      } else {
        await customerService.createCustomer(payload)
        setSuccess('Customer added successfully.')
      }
      setModalOpen(false)
      fetchCustomers(pagination.page)
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (Array.isArray(apiErrors) && apiErrors.length > 0) {
        const mapped = {}
        apiErrors.forEach((item) => {
          mapped[item.field] = item.message
        })
        setFormErrors(mapped)
      } else {
        setError(err?.response?.data?.message || 'Failed to save customer.')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (customer) => {
    if (!window.confirm(`Delete customer "${customer.name}"? This action cannot be undone.`)) {
      return
    }
    try {
      await customerService.deleteCustomer(customer._id)
      setSuccess(`Customer "${customer.name}" deleted.`)
      fetchCustomers(pagination.page)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to delete customer.')
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Customers</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Manage customer profiles, GSTIN details, credit limits, and opening balances
            </p>
          </div>
          <button onClick={openCreateModal} className="btn-primary self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        </div>

        {/* Alerts */}
        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} onClose={() => setSuccess('')} />}

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="card flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-navy-50 text-navy-700 flex items-center justify-center flex-shrink-0">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Total Customers</p>
              <p className="text-2xl font-bold text-slate-900">{summary.totalCustomers}</p>
            </div>
          </div>

          <div className="card flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center flex-shrink-0">
              <CheckCircle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Active Customers</p>
              <p className="text-2xl font-bold text-slate-900">{summary.activeCustomers}</p>
            </div>
          </div>

          <div className="card flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0">
              <IndianRupee className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Opening Receivable</p>
              <p className="text-2xl font-bold text-slate-900">
                {formatINR(summary.totalOpeningReceivable)}
              </p>
            </div>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="card p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, email, GSTIN, or city..."
                className="input-field pl-10"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field sm:w-44"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="card p-0 overflow-hidden">
          {loading ? (
            <div className="py-16 flex justify-center">
              <LoadingSpinner size="lg" />
            </div>
          ) : customers.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                <Users className="h-7 w-7 text-slate-400" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">No customers found</h3>
              <p className="text-sm text-slate-500 mt-1 mb-5">
                {search || statusFilter !== 'all'
                  ? 'Try adjusting your search or filter.'
                  : 'Get started by adding your first customer.'}
              </p>
              {!search && statusFilter === 'all' && (
                <button onClick={openCreateModal} className="btn-primary mx-auto">
                  <Plus className="h-4 w-4" />
                  Add Customer
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Contact</th>
                    <th className="px-5 py-3.5">GSTIN</th>
                    <th className="px-5 py-3.5">Location</th>
                    <th className="px-5 py-3.5 text-right">Opening Balance</th>
                    <th className="px-5 py-3.5 text-right">Credit Limit</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {customers.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        {c.email && (
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Mail className="h-3 w-3" />
                            {c.email}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {c.phone}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {c.gstin ? (
                          <span className="font-mono text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded">
                            {c.gstin}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {c.billingAddress?.city || c.billingAddress?.state ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {[c.billingAddress?.city, c.billingAddress?.state]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <span className="font-semibold text-slate-900">
                          {formatINR(c.openingBalance)}
                        </span>
                        <span
                          className={`ml-1.5 text-xs px-1.5 py-0.5 rounded ${
                            c.balanceType === 'payable'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          {c.balanceType === 'payable' ? 'Cr' : 'Dr'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right text-slate-700">
                        {c.creditLimit > 0 ? formatINR(c.creditLimit) : '—'}
                      </td>
                      <td className="px-5 py-4">
                        {c.isActive ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
                            <CheckCircle className="h-3 w-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-full">
                            <XCircle className="h-3 w-3" />
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditModal(c)}
                            title="Edit customer"
                            className="p-1.5 text-slate-500 hover:text-navy-700 hover:bg-navy-50 rounded-lg transition-colors"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(c)}
                              title="Delete customer"
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 bg-slate-50 text-sm">
              <p className="text-slate-600">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </p>
              <div className="flex gap-2">
                <button
                  disabled={pagination.page <= 1}
                  onClick={() => fetchCustomers(pagination.page - 1)}
                  className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchCustomers(pagination.page + 1)}
                  className="btn-secondary py-1.5 px-3 text-xs disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-slide-up">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-navy-50 text-navy-700 flex items-center justify-center">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
                </h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">
                    Customer Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleFieldChange}
                    placeholder="e.g. Acme Traders Pvt Ltd"
                    className={`input-field ${formErrors.name ? 'input-error' : ''}`}
                  />
                  {formErrors.name && <p className="error-text">{formErrors.name}</p>}
                </div>

                <div>
                  <label className="label">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleFieldChange}
                    placeholder="+91 98765 43210"
                    className={`input-field ${formErrors.phone ? 'input-error' : ''}`}
                  />
                  {formErrors.phone && <p className="error-text">{formErrors.phone}</p>}
                </div>

                <div>
                  <label className="label">Email Address</label>
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleFieldChange}
                    placeholder="billing@company.com"
                    className={`input-field ${formErrors.email ? 'input-error' : ''}`}
                  />
                  {formErrors.email && <p className="error-text">{formErrors.email}</p>}
                </div>

                <div>
                  <label className="label">GSTIN</label>
                  <input
                    name="gstin"
                    value={form.gstin}
                    onChange={handleFieldChange}
                    placeholder="29ABCDE1234F1Z5"
                    maxLength={15}
                    className={`input-field uppercase font-mono ${formErrors.gstin ? 'input-error' : ''}`}
                  />
                  {formErrors.gstin && <p className="error-text">{formErrors.gstin}</p>}
                </div>

                <div>
                  <label className="label">Opening Balance (₹)</label>
                  <input
                    name="openingBalance"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.openingBalance}
                    onChange={handleFieldChange}
                    placeholder="0.00"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="label">Balance Type</label>
                  <select
                    name="balanceType"
                    value={form.balanceType}
                    onChange={handleFieldChange}
                    className="input-field"
                  >
                    <option value="receivable">Receivable (Dr)</option>
                    <option value="payable">Payable (Cr)</option>
                  </select>
                </div>

                <div>
                  <label className="label">Credit Limit (₹)</label>
                  <input
                    name="creditLimit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.creditLimit}
                    onChange={handleFieldChange}
                    placeholder="0.00"
                    className="input-field"
                  />
                </div>

                <div className="flex items-center pt-6">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="isActive"
                      checked={form.isActive}
                      onChange={handleFieldChange}
                      className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-500"
                    />
                    <span className="text-sm font-medium text-slate-700">Customer is Active</span>
                  </label>
                </div>
              </div>

              {/* Billing Address */}
              <div className="pt-2 border-t border-slate-200">
                <h4 className="text-sm font-semibold text-slate-800 mb-3">Billing Address</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="label">Street / Building</label>
                    <input
                      name="address.street"
                      value={form.billingAddress.street}
                      onChange={handleFieldChange}
                      placeholder="123 MG Road"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="label">City</label>
                    <input
                      name="address.city"
                      value={form.billingAddress.city}
                      onChange={handleFieldChange}
                      placeholder="Chennai"
                      className="input-field"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">State</label>
                      <input
                        name="address.state"
                        value={form.billingAddress.state}
                        onChange={handleFieldChange}
                        placeholder="Tamil Nadu"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="label">Pincode</label>
                      <input
                        name="address.pincode"
                        value={form.billingAddress.pincode}
                        onChange={handleFieldChange}
                        placeholder="600001"
                        className="input-field"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="label">Notes</label>
                <textarea
                  name="notes"
                  rows={2}
                  value={form.notes}
                  onChange={handleFieldChange}
                  placeholder="Optional payment terms or remarks..."
                  className="input-field resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : editingCustomer ? (
                    'Update Customer'
                  ) : (
                    'Create Customer'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

export default CustomersPage

