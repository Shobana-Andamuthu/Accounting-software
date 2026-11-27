import React from 'react'
import { Plus, Receipt, ShoppingBag, ArrowDownLeft, FileText, UserPlus, Building2, Package, Truck, Boxes } from 'lucide-react'
import { Link } from 'react-router-dom'

const actions = [
  {
    label: 'Sales Invoices',
    icon: Receipt,
    path: '/sales',
  },
  {
    label: 'Purchases & Bills',
    icon: ShoppingBag,
    path: '/purchases',
  },
  {
    label: 'Inventory & Stock',
    icon: Boxes,
    path: '/inventory',
  },
  {
    label: 'Customers & Ledger',
    icon: UserPlus,
    path: '/customers',
  },
  {
    label: 'Suppliers & Vendors',
    icon: Truck,
    path: '/suppliers',
  },
  {
    label: 'Products Catalog',
    icon: Package,
    path: '/products',
  },
]

const QuickActions = () => {
  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-2.5 sm:p-3 shadow-xs min-w-0 w-full overflow-hidden">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">
          Quick Actions & Entries
        </h3>
        <span className="text-[11px] text-slate-400">One-click shortcut</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {actions.map((act, i) => {
          const Wrapper = act.path ? Link : 'button'
          const props = act.path ? { to: act.path } : { onClick: act.action }

          return (
            <Wrapper
              key={i}
              {...props}
              className="py-1.5 px-2.5 rounded-lg flex items-center gap-2 transition-all duration-150 shadow-xs hover:shadow bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.98] text-left min-w-0 group"
            >
              <div className="p-1 rounded-md bg-white/20 text-white flex-shrink-0">
                <act.icon className="h-3.5 w-3.5" />
              </div>
              <span className="text-[11px] sm:text-xs font-semibold truncate leading-tight">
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
