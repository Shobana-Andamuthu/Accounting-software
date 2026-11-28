import React from 'react'
import {
  BarChart3,
  TrendingUp,
  PieChart,
  FileText,
  Calendar,
  Download,
  Printer,
  Sparkles,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'

const ReportsPage = () => {
  return (
    <DashboardLayout>
      <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl flex-shrink-0">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Financial & Business Reports
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Profit & loss statements, balance sheet, cash flow, party aging analysis, sales and tax summaries
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-xs font-semibold self-start sm:self-auto">
            Ready for Configuration
          </span>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-emerald-200 transition">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl w-fit mb-3">
              <TrendingUp className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Profit & Loss (Income Statement)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Gross profit, operating expenses, tax overheads and net profit breakdown by custom date ranges.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-emerald-200 transition">
            <div className="p-2.5 bg-blue-50 text-blue-700 rounded-xl w-fit mb-3">
              <PieChart className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Balance Sheet (Financial Position)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Assets (Current & Non-current) vs Liabilities (Current & Long term) + Shareholder Equity snapshot.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-emerald-200 transition">
            <div className="p-2.5 bg-purple-50 text-purple-700 rounded-xl w-fit mb-3">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">Aging & Receivables / Payables</h3>
            <p className="text-xs text-slate-500 mt-1">
              Debtors aging (30+, 60+, 90+ days overdue) and creditors payment schedules with one-click export.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default ReportsPage
