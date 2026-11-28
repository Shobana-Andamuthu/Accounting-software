import React, { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  BookOpen,
  LayoutDashboard,
  Users,
  Truck,
  ShoppingBag,
  Receipt,
  User,
  Building2,
  Package,
  Boxes,
  WalletCards,
  Landmark,
  Calculator,
  Percent,
  BarChart3,
  LogOut,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import RoleBadge from '../components/common/RoleBadge'
import { getInitials } from '../utils/helpers'

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Company Setup', path: '/company-setup', icon: Building2 },
  { label: 'Products / Services', path: '/products', icon: Package },
  { label: 'Customers', path: '/customers', icon: Users },
  { label: 'Suppliers', path: '/suppliers', icon: Truck },
  {
    label: 'Sales',
    path: '/sales',
    icon: Receipt,
    defaultTab: 'invoices',
    subItems: [
      { label: 'Sales Invoices', path: '/sales?tab=invoices', tab: 'invoices' },
      { label: 'Quotations & Estimates', path: '/sales?tab=quotations', tab: 'quotations' },
      { label: 'Customer Receipts', path: '/sales?tab=receipts', tab: 'receipts' },
      { label: 'Sales Returns & Notes', path: '/sales?tab=credit_notes', tab: 'credit_notes' },
    ],
  },
  {
    label: 'Purchases',
    path: '/purchases',
    icon: ShoppingBag,
    defaultTab: 'bills',
    subItems: [
      { label: 'Purchase Bills', path: '/purchases?tab=bills', tab: 'bills' },
      { label: 'Supplier Payments', path: '/purchases?tab=payments', tab: 'payments' },
      { label: 'Debit Notes & Returns', path: '/purchases?tab=debit_notes', tab: 'debit_notes' },
    ],
  },
  {
    label: 'Inventory',
    path: '/inventory',
    icon: Boxes,
    defaultTab: 'stock',
    subItems: [
      { label: 'Stock on Hand', path: '/inventory?tab=stock', tab: 'stock' },
      { label: 'Inward / Outward Ledger', path: '/inventory?tab=movements', tab: 'movements' },
      { label: 'Stock Adjustments', path: '/inventory?tab=adjustments', tab: 'adjustments' },
      { label: 'Warehouse Transfers', path: '/inventory?tab=transfers', tab: 'transfers' },
      { label: 'Valuation Reports', path: '/inventory?tab=valuation', tab: 'valuation' },
    ],
  },
  {
    label: 'Expenses',
    path: '/expenses',
    icon: WalletCards,
    defaultTab: 'vouchers',
    subItems: [
      { label: 'Expense Vouchers', path: '/expenses?tab=vouchers', tab: 'vouchers' },
      { label: 'Categories & Budgets', path: '/expenses?tab=categories', tab: 'categories' },
      { label: 'Tax & ITC Summary', path: '/expenses?tab=tax', tab: 'tax' },
    ],
  },
  {
    label: 'Cash & Bank',
    path: '/cash-bank',
    icon: Landmark,
    defaultTab: 'accounts',
    subItems: [
      { label: 'Accounts & Balances', path: '/cash-bank?tab=accounts', tab: 'accounts' },
      { label: 'Receipts (Inward)', path: '/cash-bank?tab=receipts', tab: 'receipts' },
      { label: 'Payments (Outward)', path: '/cash-bank?tab=payments', tab: 'payments' },
      { label: 'Contra Transfers', path: '/cash-bank?tab=transfers', tab: 'transfers' },
      { label: 'Bank Reconciliation (BRS)', path: '/cash-bank?tab=reconciliation', tab: 'reconciliation' },
    ],
  },
  { label: 'Accounting', path: '/accounting', icon: Calculator },
  { label: 'GST', path: '/gst', icon: Percent },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
  { label: 'Profile', path: '/profile', icon: User },
]

const DashboardLayout = ({ children }) => {
  const { user, logout } = useAuth()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // Submenu expansion state: auto-expand active section
  const [openMenus, setOpenMenus] = useState(() => {
    const initial = {}
    navItems.forEach((item) => {
      if (item.subItems && location.pathname.startsWith(item.path)) {
        initial[item.path] = true
      }
    })
    return initial
  })

  // Ensure current path's menu is open on route change
  useEffect(() => {
    navItems.forEach((item) => {
      if (item.subItems && location.pathname === item.path) {
        setOpenMenus((prev) => ({ ...prev, [item.path]: true }))
      }
    })
  }, [location.pathname])

  const initials = getInitials(user?.name || user?.fullName || '')

  const handleLogout = async () => {
    await logout()
  }

  const handleItemClick = (item) => {
    if (item.subItems) {
      if (location.pathname === item.path) {
        // Toggle if user clicks on the already active module
        setOpenMenus((prev) => ({ ...prev, [item.path]: !prev[item.path] }))
      } else {
        // Expand when navigating to this module
        setOpenMenus((prev) => ({ ...prev, [item.path]: true }))
        setSidebarOpen(false)
      }
    } else {
      setSidebarOpen(false)
    }
  }

  const toggleSubmenu = (path, e) => {
    e.preventDefault()
    e.stopPropagation()
    setOpenMenus((prev) => ({ ...prev, [path]: !prev[path] }))
  }

  const NavLinks = () => {
    const searchParams = new URLSearchParams(location.search)
    const currentTab = searchParams.get('tab')

    return (
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const { label, path, icon: Icon, subItems } = item
          const isParentActive = location.pathname === path
          const hasSubItems = Boolean(subItems && subItems.length > 0)
          const isOpen = Boolean(openMenus[path])

          return (
            <div key={path} className="space-y-0.5">
              <Link
                to={path}
                onClick={() => handleItemClick(item)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group ${
                  isParentActive
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-5 w-5 flex-shrink-0 ${
                    isParentActive
                      ? 'text-blue-300'
                      : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                />
                <span className="truncate">{label}</span>

                {hasSubItems ? (
                  <button
                    type="button"
                    onClick={(e) => toggleSubmenu(path, e)}
                    aria-label={isOpen ? `Collapse ${label}` : `Expand ${label}`}
                    className={`ml-auto p-0.5 rounded transition-transform duration-150 ${
                      isParentActive
                        ? 'text-blue-300 hover:text-white'
                        : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </button>
                ) : isParentActive ? (
                  <ChevronRight className="ml-auto h-4 w-4 text-blue-300" />
                ) : null}
              </Link>

              {/* Collapsible Sub-menu */}
              {hasSubItems && isOpen && (
                <div className="ml-5 pl-3 border-l-2 border-slate-200 space-y-1 py-1 my-0.5 transition-all">
                  {subItems.map((sub) => {
                    const isSubActive =
                      isParentActive &&
                      (currentTab === sub.tab || (!currentTab && sub.tab === item.defaultTab))

                    return (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        onClick={() => setSidebarOpen(false)}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                          isSubActive
                            ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full flex-shrink-0 transition-transform ${
                            isSubActive ? 'bg-blue-600 ring-2 ring-blue-100 scale-125' : 'bg-slate-300'
                          }`}
                        />
                        <span className="truncate">{sub.label}</span>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>
    )
  }

  return (
    <div className="h-screen bg-slate-50 flex overflow-hidden">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full w-64 bg-white border-r border-slate-200 z-30 flex flex-col flex-shrink-0 transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } lg:translate-x-0 lg:static lg:h-full lg:z-auto`}
      >
        {/* Sidebar header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="bg-navy-800 rounded-lg p-1.5">
              <BookOpen className="h-5 w-5 text-blue-300" />
            </div>
            <span className="font-bold text-navy-900 text-lg tracking-tight">AccuBooks</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <NavLinks />

        {/* Sidebar footer – user info */}
        <div className="p-4 border-t border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-navy-800 flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {user?.name || user?.fullName || 'User'}
              </p>
              <RoleBadge role={user?.role} />
            </div>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top navbar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 flex-shrink-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 hidden sm:block">
              {navItems.find((n) => n.path === location.pathname)?.label || 'AccuBooks'}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {/* User pill */}
            <div className="hidden sm:flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-full px-3 py-1.5">
              <div className="h-6 w-6 rounded-full bg-navy-800 flex items-center justify-center text-white text-xs font-semibold">
                {initials}
              </div>
              <span className="text-sm font-medium text-slate-700">
                {user?.name || user?.fullName || 'User'}
              </span>
              <RoleBadge role={user?.role} />
            </div>

            {/* Logout */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 px-3 py-2 rounded-lg transition-all duration-150"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}

export default DashboardLayout
