import React, { useMemo } from 'react'
import { X, Plus, Trash2, CheckCircle2, AlertTriangle, ArrowLeftRight } from 'lucide-react'
import Alert from '../common/Alert'
import LoadingSpinner from '../common/LoadingSpinner'

const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

export const createEmptyJournalLine = () => ({
  account: '',
  debit: '',
  credit: '',
  lineNarration: '',
})

const PAYMENT_MODES = [
  'Bank Transfer (NEFT/RTGS)',
  'Cash',
  'Cheque',
  'UPI / QR',
  'Card',
  'Other',
]

const AccountingVoucherModal = ({
  open,
  stage,
  isEditing,
  form,
  setForm,
  errors,
  serverError,
  onClearServerError,
  saving,
  lookups,
  onSubmit,
  onClose,
}) => {
  const accounts = lookups.accounts || []
  const banks = lookups.banks || []
  const companies = lookups.companies || []
  const customers = lookups.customers || []
  const suppliers = lookups.suppliers || []
  const openInvoices = lookups.openInvoices || []
  const openBills = lookups.openBills || []

  const journalSummary = useMemo(() => {
    const lines = form.lines || []
    let totalDebit = 0
    let totalCredit = 0
    for (const l of lines) {
      totalDebit = round2(totalDebit + Math.max(0, Number(l.debit || 0)))
      totalCredit = round2(totalCredit + Math.max(0, Number(l.credit || 0)))
    }
    const diff = round2(totalDebit - totalCredit)
    return {
      totalDebit,
      totalCredit,
      diff,
      isBalanced: totalDebit > 0 && Math.abs(diff) <= 0.005,
    }
  }, [form.lines])

  const partyOpenDocs = useMemo(() => {
    if (stage === 'receipts' && form.partyType === 'customer' && form.customer) {
      return openInvoices.filter((inv) => String(inv.customer?._id || inv.customer) === String(form.customer))
    }
    if (stage === 'payments' && form.partyType === 'supplier' && form.supplier) {
      return openBills.filter((b) => String(b.supplier?._id || b.supplier) === String(form.supplier))
    }
    return []
  }, [stage, form.partyType, form.customer, form.supplier, openInvoices, openBills])

  if (!open) return null

  const titleMap = {
    journals: isEditing ? 'Edit Draft Journal Entry' : 'New Journal Entry (Dr / Cr)',
    payments: isEditing ? 'Edit Draft Payment Voucher' : 'New Payment Voucher',
    receipts: isEditing ? 'Edit Draft Receipt Voucher' : 'New Receipt Voucher',
    contras: isEditing ? 'Edit Draft Contra Voucher' : 'New Contra Transfer Voucher',
  }

  const updateField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }))

  const updateJournalLine = (idx, field, val) => {
    setForm((prev) => {
      const next = [...(prev.lines || [])]
      const updated = { ...next[idx], [field]: val }
      // Enforce single-sided Dr/Cr per line for clean double-entry UX
      if (field === 'debit' && Number(val) > 0) updated.credit = ''
      if (field === 'credit' && Number(val) > 0) updated.debit = ''
      next[idx] = updated
      return { ...prev, lines: next }
    })
  }

  const addJournalLine = () =>
    setForm((prev) => ({ ...prev, lines: [...(prev.lines || []), createEmptyJournalLine()] }))

  const removeJournalLine = (idx) =>
    setForm((prev) => ({
      ...prev,
      lines: (prev.lines || []).filter((_, i) => i !== idx),
    }))

  const toggleDocAllocation = (doc) => {
    const isReceipt = stage === 'receipts'
    const keyField = isReceipt ? 'allocatedInvoices' : 'allocatedBills'
    const refKey = isReceipt ? 'invoice' : 'purchase'
    const numKey = isReceipt ? 'invoiceNumber' : 'billNumber'

    setForm((prev) => {
      const current = prev[keyField] || []
      const exists = current.some((x) => String(x[refKey]) === String(doc._id))
      let nextList
      if (exists) {
        nextList = current.filter((x) => String(x[refKey]) !== String(doc._id))
      } else {
        const pending = round2(doc.balanceAmount ?? doc.grandTotal)
        nextList = [...current, { [refKey]: doc._id, [numKey]: doc[numKey], amountAllocated: pending }]
      }
      const sumAlloc = round2(nextList.reduce((s, x) => s + Number(x.amountAllocated || 0), 0))
      return {
        ...prev,
        [keyField]: nextList,
        amount: sumAlloc > 0 ? sumAlloc : prev.amount,
      }
    })
  }

  const updateAllocAmount = (docId, rawVal) => {
    const isReceipt = stage === 'receipts'
    const keyField = isReceipt ? 'allocatedInvoices' : 'allocatedBills'
    const refKey = isReceipt ? 'invoice' : 'purchase'
    setForm((prev) => {
      const nextList = (prev[keyField] || []).map((x) =>
        String(x[refKey]) === String(docId) ? { ...x, amountAllocated: rawVal } : x
      )
      return { ...prev, [keyField]: nextList }
    })
  }

  const handleContraTypeChange = (nextType) => {
    setForm((prev) => ({ ...prev, contraType: nextType, bankAccount: '', toBankAccount: '' }))
  }

  const contraSourceOptions =
    form.contraType === 'cash_to_bank'
      ? banks.filter((b) => b.accountKind === 'cash')
      : form.contraType === 'bank_to_cash' || form.contraType === 'bank_to_bank'
      ? banks.filter((b) => b.accountKind !== 'cash')
      : banks

  const contraDestOptions =
    form.contraType === 'cash_to_bank' || form.contraType === 'bank_to_bank'
      ? banks.filter((b) => b.accountKind !== 'cash')
      : form.contraType === 'bank_to_cash'
      ? banks.filter((b) => b.accountKind === 'cash')
      : banks

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{titleMap[stage]}</h3>
            <p className="text-xs text-slate-500 truncate">
              Double-entry bookkeeping synced with Masters Chart of Accounts & Banking
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {serverError && (
              <Alert type="error" message={serverError} onClose={onClearServerError} />
            )}

            {/* Common Top Meta Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Voucher Date *</label>
                <input
                  type="date"
                  value={form.entryDate || ''}
                  onChange={(e) => updateField('entryDate', e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Reference / UTR / Chq #</label>
                <input
                  type="text"
                  value={form.reference || ''}
                  onChange={(e) => updateField('reference', e.target.value)}
                  placeholder="UTR / Cheque / Ref #"
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Company Entity</label>
                <select
                  value={form.company || ''}
                  onChange={(e) => updateField('company', e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">Default Company</option>
                  {companies.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.companyCode} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Voucher Action</label>
                <select
                  value={form.status || 'Posted'}
                  onChange={(e) => updateField('status', e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm font-semibold"
                >
                  <option value="Posted">Post Immediately to Ledger</option>
                  <option value="Draft">Save as Draft (Editable)</option>
                </select>
              </div>
            </div>

            {/* JOURNAL ENTRY LINES */}
            {stage === 'journals' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-navy-800">
                      Debit & Credit Lines *
                    </h4>
                    {errors.lines && <p className="error-text text-xs">{errors.lines}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={addJournalLine}
                    className="btn-secondary py-1.5 px-3 text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(form.lines || []).map((line, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                        <div className="md:col-span-5 min-w-0">
                          <label className="text-[11px] font-medium text-slate-500 block mb-1">
                            Ledger Account (Chart of Accounts) *
                          </label>
                          <select
                            value={line.account || ''}
                            onChange={(e) => updateJournalLine(idx, 'account', e.target.value)}
                            className="input-field py-1.5 px-2.5 text-xs"
                          >
                            <option value="">Select Account...</option>
                            {accounts.map((a) => (
                              <option key={a._id} value={a._id}>
                                {a.code} — {a.name} ({a.accountType})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2 md:col-span-4">
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Debit (₹)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.debit}
                              onChange={(e) => updateJournalLine(idx, 'debit', e.target.value)}
                              placeholder="0.00"
                              className="input-field py-1.5 px-2 text-xs tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Credit (₹)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.credit}
                              onChange={(e) => updateJournalLine(idx, 'credit', e.target.value)}
                              placeholder="0.00"
                              className="input-field py-1.5 px-2 text-xs tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex items-end gap-2 md:col-span-3">
                          <div className="flex-1 min-w-0">
                            <label className="text-[11px] font-medium text-slate-500 block mb-1">
                              Line Note
                            </label>
                            <input
                              type="text"
                              value={line.lineNarration || ''}
                              onChange={(e) => updateJournalLine(idx, 'lineNarration', e.target.value)}
                              placeholder="Optional note"
                              className="input-field py-1.5 px-2 text-xs"
                            />
                          </div>
                          {(form.lines || []).length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeJournalLine(idx)}
                              className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 shrink-0"
                              title="Remove line"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Debit == Credit Balance Indicator */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Total Debit</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatINR(journalSummary.totalDebit)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">Total Credit</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatINR(journalSummary.totalCredit)}
                    </p>
                  </div>
                  <div className="flex items-center sm:justify-end">
                    {journalSummary.isBalanced ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Balanced (Dr = Cr)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5" /> Diff: {formatINR(Math.abs(journalSummary.diff))}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* PAYMENT / RECEIPT VOUCHER FIELDS */}
            {(stage === 'payments' || stage === 'receipts') && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="label text-xs sm:text-sm">Party Category *</label>
                    <select
                      value={form.partyType || (stage === 'payments' ? 'supplier' : 'customer')}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          partyType: e.target.value,
                          customer: '',
                          supplier: '',
                          partyName: '',
                          allocatedInvoices: [],
                          allocatedBills: [],
                        }))
                      }
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      {stage === 'payments' ? (
                        <>
                          <option value="supplier">Supplier (Payable)</option>
                          <option value="other">Other Party / Expense Payee</option>
                        </>
                      ) : (
                        <>
                          <option value="customer">Customer (Receivable)</option>
                          <option value="other">Other Payer / Misc Income</option>
                        </>
                      )}
                    </select>
                  </div>

                  {form.partyType === 'supplier' && stage === 'payments' && (
                    <div>
                      <label className="label text-xs sm:text-sm">Supplier (Masters) *</label>
                      <select
                        value={form.supplier || ''}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, supplier: e.target.value, allocatedBills: [] }))
                        }
                        className={`input-field py-2 text-xs sm:text-sm ${errors.supplier ? 'input-error' : ''}`}
                      >
                        <option value="">Select Supplier...</option>
                        {suppliers.map((s) => (
                          <option key={s._id} value={s._id}>
                            {s.supplierCode} — {s.name}
                          </option>
                        ))}
                      </select>
                      {errors.supplier && <p className="error-text text-xs">{errors.supplier}</p>}
                    </div>
                  )}

                  {form.partyType === 'customer' && stage === 'receipts' && (
                    <div>
                      <label className="label text-xs sm:text-sm">Customer (Masters) *</label>
                      <select
                        value={form.customer || ''}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, customer: e.target.value, allocatedInvoices: [] }))
                        }
                        className={`input-field py-2 text-xs sm:text-sm ${errors.customer ? 'input-error' : ''}`}
                      >
                        <option value="">Select Customer...</option>
                        {customers.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name} {c.phone ? `(${c.phone})` : ''}
                          </option>
                        ))}
                      </select>
                      {errors.customer && <p className="error-text text-xs">{errors.customer}</p>}
                    </div>
                  )}

                  {form.partyType === 'other' && (
                    <div>
                      <label className="label text-xs sm:text-sm">
                        {stage === 'payments' ? 'Payee Name *' : 'Payer Name *'}
                      </label>
                      <input
                        type="text"
                        value={form.partyName || ''}
                        onChange={(e) => updateField('partyName', e.target.value)}
                        placeholder={stage === 'payments' ? 'e.g., Office Landlord / BESCOM' : 'e.g., Scrap Buyer'}
                        className={`input-field py-2 text-xs sm:text-sm ${errors.partyName ? 'input-error' : ''}`}
                      />
                      {errors.partyName && <p className="error-text text-xs">{errors.partyName}</p>}
                    </div>
                  )}

                  <div>
                    <label className="label text-xs sm:text-sm">
                      {stage === 'payments' ? 'Paid From (Cash / Bank) *' : 'Deposited Into (Cash / Bank) *'}
                    </label>
                    <select
                      value={form.bankAccount || ''}
                      onChange={(e) => updateField('bankAccount', e.target.value)}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.bankAccount ? 'input-error' : ''}`}
                    >
                      <option value="">Select Cash/Bank Account...</option>
                      {banks.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.accountName} ({b.accountKind}) · Bal: {formatINR(b.currentBalance)}
                        </option>
                      ))}
                    </select>
                    {errors.bankAccount && <p className="error-text text-xs">{errors.bankAccount}</p>}
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Payment Mode</label>
                    <select
                      value={form.paymentMode || 'Bank Transfer (NEFT/RTGS)'}
                      onChange={(e) => updateField('paymentMode', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">
                      Counter Ledger Account ({stage === 'payments' ? 'Dr' : 'Cr'})
                    </label>
                    <select
                      value={form.counterAccount || ''}
                      onChange={(e) => updateField('counterAccount', e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      <option value="">Auto-resolve Default Control Account</option>
                      {accounts.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.code} — {a.name} ({a.accountType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Amount (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.amount || ''}
                      onChange={(e) => updateField('amount', e.target.value)}
                      placeholder="0.00"
                      className={`input-field py-2 text-xs sm:text-sm font-bold tabular-nums ${errors.amount ? 'input-error' : ''}`}
                    />
                    {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
                  </div>
                </div>

                {/* Bill / Invoice Allocation Box */}
                {((stage === 'receipts' && form.partyType === 'customer' && form.customer) ||
                  (stage === 'payments' && form.partyType === 'supplier' && form.supplier)) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                        {stage === 'receipts'
                          ? 'Link Unpaid / Partial Sales Invoices (Optional)'
                          : 'Link Unpaid / Partial Purchase Bills (Optional)'}
                      </h4>
                      <span className="text-[11px] text-slate-500">
                        {partyOpenDocs.length} pending document(s)
                      </span>
                    </div>

                    {partyOpenDocs.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No open pending {stage === 'receipts' ? 'invoices' : 'bills'} for this party — voucher will post as on-account/advance.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {partyOpenDocs.map((doc) => {
                          const list =
                            stage === 'receipts' ? form.allocatedInvoices || [] : form.allocatedBills || []
                          const refKey = stage === 'receipts' ? 'invoice' : 'purchase'
                          const numKey = stage === 'receipts' ? 'invoiceNumber' : 'billNumber'
                          const selected = list.find((x) => String(x[refKey]) === String(doc._id))
                          return (
                            <div
                              key={doc._id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg p-2.5"
                            >
                              <label className="flex items-center gap-2 text-xs cursor-pointer min-w-0">
                                <input
                                  type="checkbox"
                                  checked={Boolean(selected)}
                                  onChange={() => toggleDocAllocation(doc)}
                                  className="rounded border-slate-300 text-navy-800"
                                />
                                <span className="font-semibold text-slate-800">{doc[numKey]}</span>
                                <span className="text-slate-500">
                                  Due: {formatINR(doc.balanceAmount)} / {formatINR(doc.grandTotal)}
                                </span>
                              </label>
                              {selected && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-slate-500">Allocate ₹</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={doc.balanceAmount}
                                    value={selected.amountAllocated}
                                    onChange={(e) => updateAllocAmount(doc._id, e.target.value)}
                                    className="input-field py-1 px-2 text-xs w-28 tabular-nums"
                                  />
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* CONTRA VOUCHER FIELDS */}
            {stage === 'contras' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="label text-xs sm:text-sm">Transfer Type *</label>
                    <select
                      value={form.contraType || 'cash_to_bank'}
                      onChange={(e) => handleContraTypeChange(e.target.value)}
                      className="input-field py-2 text-xs sm:text-sm"
                    >
                      <option value="cash_to_bank">Cash → Bank Deposit</option>
                      <option value="bank_to_cash">Bank → Cash Withdrawal</option>
                      <option value="bank_to_bank">Bank → Bank Transfer</option>
                    </select>
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Source Account (Cr) *</label>
                    <select
                      value={form.bankAccount || ''}
                      onChange={(e) => updateField('bankAccount', e.target.value)}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.bankAccount ? 'input-error' : ''}`}
                    >
                      <option value="">Select Source...</option>
                      {(contraSourceOptions.length > 0 ? contraSourceOptions : banks).map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.accountName} ({b.accountKind}) · {formatINR(b.currentBalance)}
                        </option>
                      ))}
                    </select>
                    {errors.bankAccount && <p className="error-text text-xs">{errors.bankAccount}</p>}
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Destination Account (Dr) *</label>
                    <select
                      value={form.toBankAccount || ''}
                      onChange={(e) => updateField('toBankAccount', e.target.value)}
                      className={`input-field py-2 text-xs sm:text-sm ${errors.toBankAccount ? 'input-error' : ''}`}
                    >
                      <option value="">Select Destination...</option>
                      {(contraDestOptions.length > 0 ? contraDestOptions : banks).map((b) => (
                        <option key={b._id} value={b._id} disabled={String(b._id) === String(form.bankAccount)}>
                          {b.accountName} ({b.accountKind}) · {formatINR(b.currentBalance)}
                        </option>
                      ))}
                    </select>
                    {errors.toBankAccount && <p className="error-text text-xs">{errors.toBankAccount}</p>}
                  </div>

                  <div>
                    <label className="label text-xs sm:text-sm">Transfer Amount (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.amount || ''}
                      onChange={(e) => updateField('amount', e.target.value)}
                      placeholder="0.00"
                      className={`input-field py-2 text-xs sm:text-sm font-bold tabular-nums ${errors.amount ? 'input-error' : ''}`}
                    />
                    {errors.amount && <p className="error-text text-xs">{errors.amount}</p>}
                  </div>
                </div>

                {form.bankAccount && form.toBankAccount && Number(form.amount) > 0 && (
                  <div className="rounded-xl border border-navy-200 bg-navy-50/50 p-3 flex flex-wrap items-center gap-2 text-xs text-navy-900">
                    <ArrowLeftRight className="h-4 w-4 text-navy-700 shrink-0" />
                    <span>
                      Double-entry preview: <strong>Debit</strong>{' '}
                      {banks.find((b) => b._id === form.toBankAccount)?.accountName || 'Destination'} (+
                      {formatINR(form.amount)}) · <strong>Credit</strong>{' '}
                      {banks.find((b) => b._id === form.bankAccount)?.accountName || 'Source'} (-
                      {formatINR(form.amount)})
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Narration */}
            <div>
              <label className="label text-xs sm:text-sm">Narration / Description</label>
              <textarea
                rows={2}
                value={form.narration || ''}
                onChange={(e) => updateField('narration', e.target.value)}
                placeholder="Enter voucher narration or audit explanation..."
                className="input-field py-2 text-xs sm:text-sm resize-none"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2 px-5 text-xs sm:text-sm"
            >
              {saving ? (
                <>
                  <LoadingSpinner size="sm" /> Saving...
                </>
              ) : form.status === 'Draft' ? (
                'Save Draft'
              ) : (
                'Post Voucher'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AccountingVoucherModal
