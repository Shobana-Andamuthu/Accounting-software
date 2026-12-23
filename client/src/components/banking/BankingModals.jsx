import React, { useMemo } from 'react'
import { X, Upload, Download, Printer, ArrowLeftRight, CheckCircle2 } from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'

const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100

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

/* ── 1. Bank Account Add/Edit Modal ──────────────────────────────────────────── */
export const BankAccountModal = ({
  open,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  onSubmit,
  onClose,
}) => {
  if (!open) return null
  const accounts = lookups.accounts || []
  const companies = lookups.companies || []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {isEditing ? 'Edit Bank Account' : 'Add Bank / Cash Account'}
            </h3>
            <p className="text-xs text-slate-500">Linked to Masters Chart of Accounts & Company Entities</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Account Label *</label>
                <input
                  type="text"
                  value={form.accountName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, accountName: e.target.value }))}
                  placeholder="HDFC Current Account"
                  className={`input-field py-2 text-xs sm:text-sm ${errors.accountName ? 'input-error' : ''}`}
                />
                {errors.accountName && <p className="error-text text-xs">{errors.accountName}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Account Holder Name</label>
                <input
                  type="text"
                  value={form.accountHolderName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, accountHolderName: e.target.value }))}
                  placeholder="AccuBooks Enterprises"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Account Type</label>
                <select
                  value={form.accountKind || 'bank'}
                  onChange={(e) => setForm((p) => ({ ...p, accountKind: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="bank">Bank Account (Current / Savings)</option>
                  <option value="overdraft">Overdraft / OD Account</option>
                  <option value="cash">Cash / Petty Drawer</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Bank Name</label>
                <input
                  type="text"
                  value={form.bankName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))}
                  placeholder="HDFC Bank"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Account Number</label>
                <input
                  type="text"
                  value={form.accountNumber || ''}
                  onChange={(e) => setForm((p) => ({ ...p, accountNumber: e.target.value }))}
                  placeholder="502000123456"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">IFSC Code</label>
                <input
                  type="text"
                  value={form.ifscCode || ''}
                  onChange={(e) => setForm((p) => ({ ...p, ifscCode: e.target.value.toUpperCase() }))}
                  placeholder="HDFC0001234"
                  className="input-field py-2 text-xs sm:text-sm uppercase"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Branch Name</label>
                <input
                  type="text"
                  value={form.branchName || ''}
                  onChange={(e) => setForm((p) => ({ ...p, branchName: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              {!isEditing && (
                <div>
                  <label className="label text-xs sm:text-sm">Opening Balance (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.openingBalance ?? ''}
                    onChange={(e) => setForm((p) => ({ ...p, openingBalance: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="label text-xs sm:text-sm">Chart Ledger Account</label>
                <select
                  value={form.ledgerAccount || ''}
                  onChange={(e) => setForm((p) => ({ ...p, ledgerAccount: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Auto Control Account</option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Company Entity</label>
                <select
                  value={form.company || ''}
                  onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Shared / Default</option>
                  {companies.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.companyCode} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isDefault)}
                  onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  className="rounded border-slate-300 text-navy-800"
                />
                Default Primary Account
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive !== false}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-slate-300 text-navy-800"
                />
                Active Account
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Saving...</> : isEditing ? 'Update Account' : 'Save Bank Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 2. Bank Transaction Modal ───────────────────────────────────────────────── */
export const BankTransactionModal = ({
  open,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  lookups,
  onSubmit,
  onClose,
}) => {
  const banks = lookups.banks || []
  const accounts = lookups.accounts || []
  const customers = lookups.customers || []
  const suppliers = lookups.suppliers || []
  const openInvoices = lookups.openInvoices || []
  const openBills = lookups.openBills || []

  const partyDocs = useMemo(() => {
    if (form.type === 'receipt' && form.customer) {
      return openInvoices.filter((i) => String(i.customer?._id || i.customer) === String(form.customer))
    }
    if (form.type === 'payment' && form.supplier) {
      return openBills.filter((b) => String(b.supplier?._id || b.supplier) === String(form.supplier))
    }
    return []
  }, [form.type, form.customer, form.supplier, openInvoices, openBills])

  if (!open) return null

  const toggleAlloc = (doc) => {
    const isReceipt = form.type === 'receipt'
    const key = isReceipt ? 'allocatedInvoices' : 'allocatedBills'
    const refK = isReceipt ? 'invoice' : 'purchase'
    const numK = isReceipt ? 'invoiceNumber' : 'billNumber'
    setForm((prev) => {
      const list = prev[key] || []
      const exists = list.some((x) => String(x[refK]) === String(doc._id))
      const nextList = exists
        ? list.filter((x) => String(x[refK]) !== String(doc._id))
        : [...list, { [refK]: doc._id, [numK]: doc[numK], amountAllocated: round2(doc.balanceAmount ?? doc.grandTotal) }]
      const sum = round2(nextList.reduce((s, x) => s + Number(x.amountAllocated || 0), 0))
      return { ...prev, [key]: nextList, amount: sum > 0 ? sum : prev.amount }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Record Bank Transaction</h3>
            <p className="text-xs text-slate-500">Updates Bank Balance & posts balanced entries to Accounting Ledger</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Transaction Type *</label>
                <select
                  value={form.type || 'deposit'}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      type: e.target.value,
                      toAccount: '',
                      customer: '',
                      supplier: '',
                      allocatedInvoices: [],
                      allocatedBills: [],
                    }))
                  }
                  className="input-field py-2 text-xs sm:text-sm font-semibold"
                >
                  <option value="deposit">Deposit (+ Cash / Capital)</option>
                  <option value="withdrawal">Withdrawal (- Payout / Expense)</option>
                  <option value="transfer">Bank-to-Bank Transfer</option>
                  <option value="receipt">Customer Receipt (+ Inflow)</option>
                  <option value="payment">Supplier Payment (- Outflow)</option>
                  <option value="bank_charge">Bank Charges (- Fee)</option>
                  <option value="interest">Bank Interest (+ Credit)</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">
                  {form.type === 'transfer' ? 'Source Bank Account *' : 'Bank / Cash Account *'}
                </label>
                <select
                  value={form.account || ''}
                  onChange={(e) => setForm((p) => ({ ...p, account: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.account ? 'input-error' : ''}`}
                >
                  <option value="">Select Account...</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.accountName} ({b.bankName || b.accountKind}) · {formatINR(b.currentBalance)}
                    </option>
                  ))}
                </select>
                {errors.account && <p className="error-text text-xs">{errors.account}</p>}
              </div>

              {form.type === 'transfer' && (
                <div>
                  <label className="label text-xs sm:text-sm">Destination Bank Account *</label>
                  <select
                    value={form.toAccount || ''}
                    onChange={(e) => setForm((p) => ({ ...p, toAccount: e.target.value }))}
                    className={`input-field py-2 text-xs sm:text-sm ${errors.toAccount ? 'input-error' : ''}`}
                  >
                    <option value="">Select Destination...</option>
                    {banks.map((b) => (
                      <option key={b._id} value={b._id} disabled={String(b._id) === String(form.account)}>
                        {b.accountName} ({b.bankName || b.accountKind}) · {formatINR(b.currentBalance)}
                      </option>
                    ))}
                  </select>
                  {errors.toAccount && <p className="error-text text-xs">{errors.toAccount}</p>}
                </div>
              )}

              {form.type === 'receipt' && (
                <div>
                  <label className="label text-xs sm:text-sm">Customer (Masters)</label>
                  <select
                    value={form.customer || ''}
                    onChange={(e) => setForm((p) => ({ ...p, customer: e.target.value, allocatedInvoices: [] }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Select Customer...</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {form.type === 'payment' && (
                <div>
                  <label className="label text-xs sm:text-sm">Supplier (Masters)</label>
                  <select
                    value={form.supplier || ''}
                    onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value, allocatedBills: [] }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Select Supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>{s.supplierCode} — {s.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="label text-xs sm:text-sm">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount || ''}
                  onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0.00"
                  className={`input-field py-2 text-xs sm:text-sm font-bold tabular-nums ${errors.amount ? 'input-error' : ''}`}
                />
                {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Transaction Date *</label>
                <input
                  type="date"
                  value={form.transactionDate || ''}
                  onChange={(e) => setForm((p) => ({ ...p, transactionDate: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Payment Mode</label>
                <select
                  value={form.paymentMode || 'Bank Transfer (NEFT/RTGS)'}
                  onChange={(e) => setForm((p) => ({ ...p, paymentMode: e.target.value }))}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                  <option value="UPI / QR">UPI / QR</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">UTR / Reference #</label>
                <input
                  type="text"
                  value={form.referenceNumber || ''}
                  onChange={(e) => setForm((p) => ({ ...p, referenceNumber: e.target.value }))}
                  placeholder="UTR / Cheque / Slip #"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              {form.type !== 'transfer' && (
                <div>
                  <label className="label text-xs sm:text-sm">Counter Ledger Account</label>
                  <select
                    value={form.counterAccount || ''}
                    onChange={(e) => setForm((p) => ({ ...p, counterAccount: e.target.value }))}
                    className="input-field py-2 text-xs sm:text-sm"
                  >
                    <option value="">Auto Control Account</option>
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>{a.code} — {a.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Optional Open Invoice / Bill Allocation */}
            {partyDocs.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-navy-800">
                  Link Open {form.type === 'receipt' ? 'Sales Invoices' : 'Purchase Bills'}
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {partyDocs.map((d) => {
                    const key = form.type === 'receipt' ? 'allocatedInvoices' : 'allocatedBills'
                    const refK = form.type === 'receipt' ? 'invoice' : 'purchase'
                    const numK = form.type === 'receipt' ? 'invoiceNumber' : 'billNumber'
                    const checked = (form[key] || []).some((x) => String(x[refK]) === String(d._id))
                    return (
                      <label key={d._id} className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input type="checkbox" checked={checked} onChange={() => toggleAlloc(d)} className="rounded border-slate-300 text-navy-800" />
                          <strong>{d[numK]}</strong>
                        </span>
                        <span className="font-semibold text-navy-900 tabular-nums">Due: {formatINR(d.balanceAmount)}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="label text-xs sm:text-sm">Description / Narration</label>
              <textarea
                rows={2}
                value={form.description || ''}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Transaction remarks..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Posting...</> : 'Post Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 3. CSV Statement Import Modal ───────────────────────────────────────────── */
export const CsvImportModal = ({
  open,
  form,
  setForm,
  errors,
  serverError,
  onClearError,
  saving,
  banks,
  onSubmit,
  onClose,
}) => {
  if (!open) return null

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setForm((p) => ({ ...p, fileName: file.name, csvContent: text }))
  }

  const downloadSample = () => {
    const sample = [
      'Date,Description,Reference,Debit,Credit,Balance',
      '2026-12-10,Customer NEFT Settlement,UTR100231,0,25000,67006',
      '2026-12-12,Monthly SMS & Account Fee,CHG-DEC-01,295,0,66711',
      '2026-12-15,Quarterly Interest Credit,INT-Q3-26,0,412,67123',
    ].join('\n')
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sample_bank_statement.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">Import CSV Bank Statement</h3>
            <p className="text-xs text-slate-500">Auto-matches ERP transactions and detects duplicates</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && <Alert type="error" message={serverError} onClose={onClearError} />}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Bank Account *</label>
                <select
                  value={form.bankAccount || ''}
                  onChange={(e) => setForm((p) => ({ ...p, bankAccount: e.target.value }))}
                  className={`input-field py-2 text-xs sm:text-sm ${errors.bankAccount ? 'input-error' : ''}`}
                >
                  <option value="">Select Bank Account...</option>
                  {(banks || []).map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.accountName} ({b.bankName || b.accountKind})
                    </option>
                  ))}
                </select>
                {errors.bankAccount && <p className="error-text text-xs">{errors.bankAccount}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Statement Closing Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.statementClosingBalance ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, statementClosingBalance: e.target.value }))}
                  placeholder="Optional (auto from Balance col)"
                  className="input-field py-2 text-xs sm:text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5" />
                <span>{form.fileName ? `Loaded: ${form.fileName}` : 'Choose .CSV File'}</span>
                <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
              </label>

              <button type="button" onClick={downloadSample} className="text-xs font-semibold text-navy-800 hover:underline inline-flex items-center gap-1">
                <Download className="h-3.5 w-3.5" /> Download Sample CSV
              </button>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">CSV Content *</label>
              <textarea
                rows={7}
                value={form.csvContent || ''}
                onChange={(e) => setForm((p) => ({ ...p, csvContent: e.target.value }))}
                placeholder={'Date,Description,Reference,Debit,Credit,Balance\n2026-12-10,Customer Receipt,UTR123,0,15000,57006'}
                className={`input-field py-2 text-xs font-mono ${errors.csvContent ? 'input-error' : ''}`}
              />
              {errors.csvContent && <p className="error-text text-xs">{errors.csvContent}</p>}
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? <><LoadingSpinner size="sm" /> Importing...</> : 'Import & Auto-Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 4. Manual Match Modal ───────────────────────────────────────────────────── */
export const ManualMatchModal = ({
  open,
  line,
  candidates,
  selectedIds,
  setSelectedIds,
  saving,
  error,
  onClearError,
  onSubmit,
  onClose,
}) => {
  if (!open || !line) return null

  const toggleId = (id) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const selectedSum = round2(
    candidates.filter((c) => selectedIds.includes(c._id)).reduce((s, c) => s + Number(c.amount || 0), 0)
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Match Statement Line #{line.lineNumber}
            </h3>
            <p className="text-xs text-slate-500">
              {formatDate(line.txnDate)} · {line.direction.toUpperCase()} {formatINR(line.amount)} · {line.description}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
            {error && <Alert type="error" message={error} onClose={onClearError} />}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap justify-between gap-2 text-xs">
              <span>Statement Amount: <strong>{formatINR(line.amount)}</strong></span>
              <span>Selected ERP Total: <strong className="text-navy-900">{formatINR(selectedSum)}</strong></span>
            </div>

            {candidates.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No candidate unreconciled {line.direction === 'credit' ? 'inflow' : 'outflow'} transactions found for this account.
              </p>
            ) : (
              <div className="space-y-2">
                {candidates.map((c) => {
                  const checked = selectedIds.includes(c._id)
                  return (
                    <label
                      key={c._id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs cursor-pointer ${
                        checked ? 'border-navy-800 bg-navy-50/50' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleId(c._id)}
                          className="rounded border-slate-300 text-navy-800"
                        />
                        <span className="min-w-0">
                          <strong className="block text-slate-900">{c.transactionNumber} · {c.type}</strong>
                          <span className="text-slate-500 truncate block">
                            {formatDate(c.transactionDate)} · {c.partyName || c.description} {c.referenceNumber ? `· Ref: ${c.referenceNumber}` : ''}
                          </span>
                        </span>
                      </span>
                      <strong className="text-navy-900 tabular-nums shrink-0">{formatINR(c.amount)}</strong>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving || selectedIds.length === 0} className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Matching...' : 'Confirm Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ── 5. Bank & Reconciliation Report Print/Download Modal ────────────────────── */
export const BankingReportModal = ({ open, report, onClose }) => {
  if (!open || !report) return null

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${report.title}</title>
  <style>
    body { font-family: Arial, sans-serif; color:#0f172a; padding:26px; max-width:940px; margin:auto; }
    .hdr { border-bottom:2px solid #1e3a8a; padding-bottom:10px; margin-bottom:14px; }
    h1 { margin:0; font-size:20px; color:#1e3a8a; }
    .sub { color:#475569; font-size:12px; margin-top:4px; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th, td { border:1px solid #cbd5e1; padding:7px 9px; text-align:left; }
    th { background:#f8fafc; font-size:11px; text-transform:uppercase; color:#475569; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>${report.title}</h1>
    <div class="sub">${report.subtitle}</div>
  </div>
  <table>
    <thead><tr>${report.headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>
      ${report.rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`

  const handlePrint = () => {
    const w = window.open('', '_blank', 'width=940,height=720')
    if (!w) return
    w.document.write(html)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 250)
  }

  const handleDownload = () => {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.filename || 'Banking_Report'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{report.title}</h3>
            <p className="text-xs text-slate-500 truncate">{report.subtitle}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70">
          <div className="bg-white rounded-xl border border-slate-200 p-4 overflow-x-auto shadow-sm">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  {report.headers.map((h) => (
                    <th key={h} className="py-2 px-2.5 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} className="py-2 px-2.5 whitespace-nowrap">{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={handleDownload} className="btn-secondary py-2 px-4 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Download className="h-4 w-4" /> Download
          </button>
          <button type="button" onClick={handlePrint} className="btn-primary py-2 px-5 text-xs sm:text-sm inline-flex items-center gap-1.5">
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
        </div>
      </div>
    </div>
  )
}

