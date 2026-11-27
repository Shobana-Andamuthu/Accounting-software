import React from 'react'
import { Landmark, Wallet, CheckCircle, ArrowRightLeft } from 'lucide-react'

const accounts = [
  {
    name: 'HDFC Bank Current A/C',
    accNo: '•••• 5421',
    balance: 418500,
    type: 'Bank Account',
    status: 'reconciled',
  },
  {
    name: 'State Bank of India (CC A/C)',
    accNo: '•••• 9012',
    balance: 284300,
    type: 'Cash Credit',
    status: 'reconciled',
  },
  {
    name: 'ICICI Bank Operating A/C',
    accNo: '•••• 3340',
    balance: 125000,
    type: 'Bank Account',
    status: 'synced',
  },
  {
    name: 'Office Petty Cash & Drawer',
    accNo: 'Branch Cash Counter',
    balance: 64600,
    type: 'Cash in Hand',
    status: 'physical',
  },
]

const formatINR = (val) => `₹${val.toLocaleString('en-IN')}`

const CashBankBalancesWidget = ({ accounts: propAccounts, totalBalance: propTotal }) => {
  const displayAccounts = propAccounts && propAccounts.length > 0 ? propAccounts : accounts
  const totalBalance = propTotal !== undefined ? propTotal : displayAccounts.reduce((acc, a) => acc + (a.balance || 0), 0)

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Landmark className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Cash & Bank Balances
            </h3>
            <p className="text-xs text-slate-500 truncate">Live liquidity & account ledgers</p>
          </div>
        </div>

        <div className="text-right flex-shrink-0">
          <span className="text-[11px] text-slate-400 font-medium block whitespace-nowrap">Total Liquid Funds</span>
          <span className="text-sm sm:text-base font-bold text-blue-700 whitespace-nowrap">
            {formatINR(totalBalance)}
          </span>
        </div>
      </div>

      {/* Account items */}
      <div className="space-y-2.5">
        {displayAccounts.map((acc, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-300 transition-colors gap-2"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 flex-shrink-0">
                {acc.type.includes('Cash') ? (
                  <Wallet className="h-4 w-4 text-blue-600" />
                ) : (
                  <Landmark className="h-4 w-4 text-blue-600" />
                )}
              </div>
              <div className="min-w-0">
                <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate block">
                  {acc.name}
                </span>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span>{acc.accNo}</span>
                  <span>•</span>
                  <span className="text-blue-700 font-medium flex items-center gap-0.5">
                    <CheckCircle className="h-2.5 w-2.5" /> Reconciled
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right flex-shrink-0">
              <span className="text-sm sm:text-base font-bold text-slate-900 block">
                {formatINR(acc.balance)}
              </span>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                {acc.type}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Footer Actions */}
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
        <button
          onClick={() => alert('Bank Transfer initiated')}
          className="text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-1.5"
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          <span>Transfer Funds</span>
        </button>
        <span className="text-slate-400">Auto-synced with bank statement</span>
      </div>
    </div>
  )
}

export default CashBankBalancesWidget
