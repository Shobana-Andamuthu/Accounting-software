import React, { useState, useEffect } from 'react'
import { X, Loader2, CreditCard } from 'lucide-react'
import Alert from '../common/Alert'

const formatINR = (v) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(v) || 0)

const SalesPaymentModal = ({
  open,
  invoice,
  banks = [],
  onClose,
  onSubmit,
  saving = false,
  serverError = '',
  onClearServerError,
}) => {
  const [amount, setAmount] = useState('')
  const [paymentDate, setPaymentDate] = useState('')
  const [paymentMode, setPaymentMode] = useState('Bank Transfer (NEFT/RTGS)')
  const [bankAccount, setBankAccount] = useState('')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open && invoice) {
      setAmount(String(invoice.balanceAmount ?? invoice.grandTotal ?? 0))
      setPaymentDate(new Date().toISOString().slice(0, 10))
      const defBank = banks.find((b) => b.isDefault) || banks[0]
      setBankAccount(defBank?._id || '')
      setReference('')
      setNotes(`Payment for ${invoice.invoiceNumber}`)
      setError('')
    }
  }, [open, invoice, banks])

  if (!open || !invoice) return null

  const balance = Number(invoice.balanceAmount ?? invoice.grandTotal ?? 0)

  const handleSubmit = (e) => {
    e.preventDefault()
    const num = Number(amount)
    if (!num || num <= 0) {
      setError('Payment amount must be greater than 0')
      return
    }
    if (num > balance) {
      setError(`Payment cannot exceed pending balance (${formatINR(balance)})`)
      return
    }
    setError('')
    onSubmit({
      amount: num,
      paymentDate,
      paymentMode,
      bankAccount: bankAccount || undefined,
      reference: reference.trim(),
      notes: notes.trim(),
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-navy-800" />
              Record Customer Payment
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {invoice.invoiceNumber} · {invoice.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && (
              <Alert type="error" message={serverError} onClose={onClearServerError} />
            )}

            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
              <div>
                <span className="text-slate-500 block">Total</span>
                <span className="font-bold text-slate-900 tabular-nums">{formatINR(invoice.grandTotal)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Paid</span>
                <span className="font-bold text-slate-700 tabular-nums">{formatINR(invoice.paidAmount)}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Balance</span>
                <span className="font-bold text-navy-900 tabular-nums">{formatINR(balance)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="label text-xs sm:text-sm">Amount Received (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={balance}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value)
                    setError('')
                  }}
                  className={`input-field py-2 text-xs sm:text-sm tabular-nums ${error ? 'input-error' : ''}`}
                />
                {error && <p className="error-text text-xs">{error}</p>}
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Payment Date</label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="Bank Transfer (NEFT/RTGS)">Bank Transfer (NEFT/RTGS)</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              <div>
                <label className="label text-xs sm:text-sm">Deposit To (Bank/Cash)</label>
                <select
                  value={bankAccount}
                  onChange={(e) => setBankAccount(e.target.value)}
                  className="input-field py-2 text-xs sm:text-sm"
                >
                  <option value="">General Cash / Bank</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.accountName} ({formatINR(b.currentBalance)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Transaction / UTR / Cheque Ref</label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="UTR / IMPS / Cheque No."
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="label text-xs sm:text-sm">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field py-2 text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs sm:text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary py-2 px-5 text-xs sm:text-sm">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Recording...
                </>
              ) : (
                'Save Payment Receipt'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default SalesPaymentModal
