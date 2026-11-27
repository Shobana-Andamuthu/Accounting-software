import React from 'react'
import { ArrowUpRight, ArrowDownLeft, FileText, CheckCircle2, Clock, AlertCircle } from 'lucide-react'

const recentTransactions = [
  {
    id: 'INV-2026-089',
    type: 'sales',
    party: 'Sunrise Garments Pvt Ltd',
    date: 'Today, 02:45 PM',
    amount: 28500,
    status: 'paid',
  },
  {
    id: 'BILL-PO-341',
    type: 'purchase',
    party: 'Bharat Yarn Industries',
    date: 'Today, 11:30 AM',
    amount: 42200,
    status: 'due',
  },
  {
    id: 'INV-2026-088',
    type: 'sales',
    party: 'Apex Textile Exports',
    date: 'Yesterday',
    amount: 19800,
    status: 'paid',
  },
  {
    id: 'PAY-VEN-102',
    type: 'purchase',
    party: 'Metro Packaging Solutions',
    date: '24 Nov 2026',
    amount: 15400,
    status: 'paid',
  },
  {
    id: 'INV-2026-085',
    type: 'sales',
    party: 'Kaveri Fashion Boutique',
    date: '23 Nov 2026',
    amount: 34600,
    status: 'overdue',
  },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const RecentTransactions = ({ transactions = [] }) => {
  const displayTransactions = transactions && transactions.length > 0 ? transactions : recentTransactions

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            Recent Sales & Purchase Activity
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Live invoices, bills, and payment records</p>
        </div>
        <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 whitespace-nowrap flex-shrink-0">
          {displayTransactions.length} Latest
        </span>
      </div>

      <div className="space-y-2.5">
        {displayTransactions.map((tx) => {
          const isSale = tx.type === 'sales'
          const isPaid = tx.status === 'paid'
          const isOverdue = tx.status === 'overdue'

          return (
            <div
              key={tx.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-300 transition-colors gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    isSale
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isSale ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                      {tx.party}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      {tx.id}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 block mt-0.5">{tx.date}</span>
                </div>
              </div>

              <div className="text-right flex-shrink-0">
                <div
                  className={`text-sm sm:text-base font-bold ${
                    isSale ? 'text-blue-700' : 'text-slate-900'
                  }`}
                >
                  {isSale ? '+' : '-'}
                  {formatINR(tx.amount)}
                </div>
                <div className="mt-0.5">
                  {isPaid && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                      <CheckCircle2 className="h-2.5 w-2.5" /> Paid
                    </span>
                  )}
                  {tx.status === 'due' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                      <Clock className="h-2.5 w-2.5" /> Due
                    </span>
                  )}
                  {isOverdue && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                      <AlertCircle className="h-2.5 w-2.5" /> Overdue
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="text-slate-400">Live journal posting active</span>
        <span className="text-blue-700 font-medium">Real-time sync</span>
      </div>
    </div>
  )
}

export default RecentTransactions
