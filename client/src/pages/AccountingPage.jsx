import React from 'react'
import {
  Calculator,
  BookOpenCheck,
  FileSpreadsheet,
  ArrowRightLeft,
  Scale,
  Sparkles,
  Layers,
  FileCheck,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'

const AccountingPage = () => {
  return (
    <DashboardLayout>
      <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-700 rounded-xl flex-shrink-0">
              <Calculator className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Accounting & General Ledger
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Chart of accounts, journal entries, ledger accounts, trial balance & financial books
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-semibold self-start sm:self-auto">
            Ready for Configuration
          </span>
        </div>

        {/* Overview Modules */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-blue-200 transition">
            <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-xl w-fit mb-3">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Chart of Accounts (COA)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Standard hierarchical accounting tree (Assets, Liabilities, Equity, Revenue, Direct & Indirect Expenses).
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-blue-200 transition">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl w-fit mb-3">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Journal Entries (Contra / Adjustment)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Double-entry debit and credit journal vouchers with voucher numbers, reference tags & narration.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-blue-200 transition">
            <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl w-fit mb-3">
              <Scale className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Trial Balance & General Ledger</h3>
            <p className="text-xs text-slate-500 mt-1">
              Real-time arithmetic balance verification across all real, personal, and nominal ledgers.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default AccountingPage
