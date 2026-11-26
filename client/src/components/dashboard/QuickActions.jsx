import React from 'react'
import { Plus, Receipt, ShoppingBag, ArrowDownLeft, FileText, UserPlus, Building2, Package, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'

const actions = [
  {
    label: 'Sales Invoices',
    icon: Receipt,
    color: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200',
    path: '/sales',
  },
  {
    label: 'Purchases & Bills',
    icon: ShoppingBag,
    color: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200',
    path: '/purchases',
  },
  {
    label: 'Customers & Ledger',
    icon: UserPlus,
    color: 'bg-navy-800 hover:bg-navy-900 text-white shadow-navy-200',
    path: '/customers',
  },
  {
    label: 'Suppliers & Vendors',
    icon: Truck,
    color: 'bg-teal-700 hover:bg-teal-800 text-white shadow-teal-200',
    path: '/suppliers',
  },
  {
    label: 'Products & Stock',
    icon: Package,
    color: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200',
    path: '/products',
  },
  {
    label: 'Company Setup',
    icon: Building2,
    color: 'bg-purple-700 hover:bg-purple-800 text-white shadow-purple-200',
    path: '/company-setup',
  },
]

const QuickActions = () => {
  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-sm min-w-0 w-full overflow-hidden">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
          Quick Actions & Entries
        </h3>
        <span className="text-xs text-slate-400">One-click shortcut</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {actions.map((act, i) => {
          const Wrapper = act.path ? Link : 'button'
          const props = act.path ? { to: act.path } : { onClick: act.action }

          return (
            <Wrapper
              key={i}
              {...props}
              className={`p-3 rounded-xl flex items-center gap-2.5 transition-all duration-150 shadow-sm hover:shadow active:scale-[0.98] ${act.color} text-left min-w-0`}
            >
              <act.icon className="h-4 w-4 sm:h-5 sm:w-5 flex-shrink-0" />
              <span className="text-xs sm:text-sm font-semibold truncate leading-tight">
                {act.label}
              </span>
            </Wrapper>
          )
        })}
      </div>
    </div>
  )
}

export default QuickActions
