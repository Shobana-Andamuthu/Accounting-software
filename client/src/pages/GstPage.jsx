import React from 'react'
import {
  Percent,
  FileSpreadsheet,
  FileCheck2,
  CheckCircle2,
  Download,
  ShieldCheck,
  RotateCw,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'

const GstPage = () => {
  return (
    <DashboardLayout>
      <div className="w-full max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-50 text-purple-700 rounded-xl flex-shrink-0">
              <Percent className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                GST Returns & Compliance
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                GSTR-1 outward supplies, GSTR-3B summary, GSTR-2B input tax credit reconciliation & e-invoicing
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-xs font-semibold self-start sm:self-auto">
            Ready for Configuration
          </span>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-purple-200 transition">
            <div className="p-2.5 bg-blue-50 text-blue-700 rounded-xl w-fit mb-3">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">GSTR-1 (Outward Supplies)</h3>
            <p className="text-xs text-slate-500 mt-1">
              B2B Invoices, B2C Large, B2C Small, Credit/Debit notes & HSN summary auto-computed from sales invoices.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-purple-200 transition">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl w-fit mb-3">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">GSTR-3B (Monthly Summary)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Outward taxable supplies tax liability vs eligible ITC from inward bills with auto net tax payable computation.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs hover:border-purple-200 transition">
            <div className="p-2.5 bg-amber-50 text-amber-700 rounded-xl w-fit mb-3">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">GSTR-2B ITC Matching</h3>
            <p className="text-xs text-slate-500 mt-1">
              Match purchase invoices against supplier GST portal uploads to prevent loss of input tax credits.
            </p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default GstPage
