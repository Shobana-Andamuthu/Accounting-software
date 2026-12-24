import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  BookOpen,
  LayoutDashboard,
  FolderKanban,
  Receipt,
  ShoppingBag,
  Landmark,
  Boxes,
  Building2,
  HandCoins,
  Wallet,
  FileSpreadsheet,
  WalletCards,
  HardDrive,
  PiggyBank,
  BarChart3,
  ShieldCheck,
  Settings,
  User,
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
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    defaultTab: 'overview',
    subItems: [
      { label: 'Overview', path: '/dashboard?tab=overview', tab: 'overview' },
      { label: 'Financial Summary', path: '/dashboard?tab=financial', tab: 'financial' },
      { label: 'Alerts', path: '/dashboard?tab=alerts', tab: 'alerts' },
    ],
  },
  {
    key: 'masters',
    moduleKey: 'masters',
    label: 'Masters',
    path: '/masters',
    icon: FolderKanban,
    defaultTab: 'companies',
    matchPaths: ['/masters', '/customers'],
    subItems: [
      { label: 'Company Management', path: '/masters?tab=companies', tab: 'companies' },
      { label: 'Chart of Accounts', path: '/masters?tab=accounts', tab: 'accounts' },
      { label: 'Customer Management', path: '/masters?tab=customers', tab: 'customers', altPath: '/customers' },
      { label: 'Supplier Management', path: '/masters?tab=suppliers', tab: 'suppliers' },
      { label: 'Product Management', path: '/masters?tab=products', tab: 'products' },
      { label: 'Tax Management', path: '/masters?tab=taxes', tab: 'taxes' },
      { label: 'Banking Management', path: '/masters?tab=banks', tab: 'banks' },
    ],
  },
  {
    key: 'sales',
    moduleKey: 'sales',
    label: 'Sales',
    path: '/sales',
    icon: Receipt,
    defaultTab: 'enquiries',
    subItems: [
      { label: 'Enquiry Management', path: '/sales?tab=enquiries', tab: 'enquiries' },
      { label: 'Quotation Management', path: '/sales?tab=quotations', tab: 'quotations' },
      { label: 'Sales Order Management', path: '/sales?tab=orders', tab: 'orders' },
      { label: 'Sales Invoice Management', path: '/sales?tab=invoices', tab: 'invoices' },
      { label: 'Sales Returns Management', path: '/sales?tab=returns', tab: 'returns' },
    ],
  },
  {
    key: 'purchase',
    moduleKey: 'purchase',
    label: 'Purchase',
    path: '/purchase',
    icon: ShoppingBag,
    defaultTab: 'requisitions',
    subItems: [
      { label: 'Purchase Requisitions', path: '/purchase?tab=requisitions', tab: 'requisitions' },
      { label: 'RFQ Management', path: '/purchase?tab=rfqs', tab: 'rfqs' },
      { label: 'Purchase Orders', path: '/purchase?tab=orders', tab: 'orders' },
      { label: 'GRN Management', path: '/purchase?tab=grns', tab: 'grns' },
      { label: 'Purchase Bills', path: '/purchase?tab=bills', tab: 'bills' },
      { label: 'Purchase Returns', path: '/purchase?tab=returns', tab: 'returns' },
    ],
  },
  {
    key: 'accounting',
    moduleKey: 'accounting',
    label: 'Accounting',
    path: '/accounting',
    icon: Landmark,
    defaultTab: 'journals',
    subItems: [
      { label: 'Journal Management', path: '/accounting?tab=journals', tab: 'journals' },
      { label: 'Payment Management', path: '/accounting?tab=payments', tab: 'payments' },
      { label: 'Receipt Management', path: '/accounting?tab=receipts', tab: 'receipts' },
      { label: 'Contra Management', path: '/accounting?tab=contras', tab: 'contras' },
      { label: 'Ledger Management', path: '/accounting?tab=ledger', tab: 'ledger' },
    ],
  },
  {
    key: 'inventory',
    moduleKey: 'inventory',
    label: 'Inventory',
    path: '/inventory',
    icon: Boxes,
    defaultTab: 'stock',
    subItems: [
      { label: 'Stock Management', path: '/inventory?tab=stock', tab: 'stock' },
      { label: 'Warehouse Management', path: '/inventory?tab=warehouses', tab: 'warehouses' },
      { label: 'Stock Transfers', path: '/inventory?tab=transfers', tab: 'transfers' },
      { label: 'Stock Adjustments', path: '/inventory?tab=adjustments', tab: 'adjustments' },
      { label: 'Movement History', path: '/inventory?tab=movements', tab: 'movements' },
    ],
  },
  {
    key: 'banking',
    moduleKey: 'banking',
    label: 'Banking',
    path: '/banking',
    icon: Building2,
    defaultTab: 'accounts',
    subItems: [
      { label: 'Bank Account Management', path: '/banking?tab=accounts', tab: 'accounts' },
      { label: 'Bank Transactions', path: '/banking?tab=transactions', tab: 'transactions' },
      { label: 'Bank Reconciliation', path: '/banking?tab=reconciliation', tab: 'reconciliation' },
    ],
  },
  {
    key: 'receivables',
    moduleKey: 'receivables',
    label: 'Receivables',
    path: '/receivables',
    icon: HandCoins,
    defaultTab: 'outstanding',
    subItems: [
      { label: 'Customer Outstanding', path: '/receivables?tab=outstanding', tab: 'outstanding' },
      { label: 'Receivables Ageing', path: '/receivables?tab=ageing', tab: 'ageing' },
      { label: 'Payment Collections', path: '/receivables?tab=collections', tab: 'collections' },
      { label: 'Follow-ups & Reminders', path: '/receivables?tab=followups', tab: 'followups' },
    ],
  },
  {
    key: 'payables',
    moduleKey: 'payables',
    label: 'Payables',
    path: '/payables',
    icon: Wallet,
    defaultTab: 'outstanding',
    subItems: [
      { label: 'Supplier Outstanding', path: '/payables?tab=outstanding', tab: 'outstanding' },
      { label: 'Due Payments', path: '/payables?tab=due-payments', tab: 'due-payments' },
    ],
  },
  {
    key: 'gst',
    moduleKey: 'gst',
    label: 'GST & Tax',
    path: '/gst',
    icon: FileSpreadsheet,
    defaultTab: 'gst',
    subItems: [
      { label: 'GST Management', path: '/gst?tab=gst', tab: 'gst' },
      { label: 'E-Invoice', path: '/gst?tab=einvoice', tab: 'einvoice' },
      { label: 'E-Way Bill', path: '/gst?tab=ewaybill', tab: 'ewaybill' },
      { label: 'TDS Management', path: '/gst?tab=tds', tab: 'tds' },
      { label: 'TCS Management', path: '/gst?tab=tcs', tab: 'tcs' },
    ],
  },
  {
    key: 'expenses',
    moduleKey: 'expenses',
    label: 'Expenses',
    path: '/expenses',
    icon: WalletCards,
    defaultTab: 'expenses',
    subItems: [
      { label: 'Expenses Management', path: '/expenses?tab=expenses', tab: 'expenses' },
      { label: 'Reimbursements', path: '/expenses?tab=reimbursements', tab: 'reimbursements' },
      { label: 'Approvals', path: '/expenses?tab=approvals', tab: 'approvals' },
    ],
  },
  {
    key: 'fixedAssets',
    moduleKey: 'fixed_assets',
    label: 'Fixed Assets',
    path: '/fixed-assets',
    icon: HardDrive,
    defaultTab: 'register',
    subItems: [
      { label: 'Asset Register', path: '/fixed-assets?tab=register', tab: 'register' },
      { label: 'Depreciation', path: '/fixed-assets?tab=depreciation', tab: 'depreciation' },
      { label: 'Asset Disposal', path: '/fixed-assets?tab=disposal', tab: 'disposal' },
    ],
  },
  {
    key: 'budgeting',
    moduleKey: 'budgeting',
    label: 'Budget & Costing',
    path: '/budgeting',
    icon: PiggyBank,
    defaultTab: 'budgets',
    subItems: [
      { label: 'Budgets', path: '/budgeting?tab=budgets', tab: 'budgets' },
      { label: 'Cost Centres', path: '/budgeting?tab=cost-centres', tab: 'cost-centres' },
      { label: 'Cost Analysis', path: '/budgeting?tab=analysis', tab: 'analysis' },
    ],
  },
  {
    key: 'reports',
    moduleKey: 'reports',
    label: 'Reports & Analytics',
    path: '/reports',
    icon: BarChart3,
    defaultTab: 'overview',
    subItems: [
      { label: 'Analytics Overview', path: '/reports?tab=overview', tab: 'overview' },
      { label: 'Financial Reports', path: '/reports?tab=financial', tab: 'financial' },
      { label: 'Sales Reports', path: '/reports?tab=sales', tab: 'sales' },
      { label: 'Purchase Reports', path: '/reports?tab=purchase', tab: 'purchase' },
    ],
  },
  {
    key: 'usersRoles',
    moduleKey: 'users_roles',
    label: 'User & Role Mgmt',
    path: '/users-roles',
    icon: ShieldCheck,
    defaultTab: 'users',
    subItems: [
      { label: 'Users', path: '/users-roles?tab=users', tab: 'users' },
      { label: 'Roles', path: '/users-roles?tab=roles', tab: 'roles' },
      { label: 'Permissions', path: '/users-roles?tab=permissions', tab: 'permissions' },
      { label: 'Access Control', path: '/users-roles?tab=access', tab: 'access' },
    ],
  },
  {
    key: 'settings',
    moduleKey: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: Settings,
    defaultTab: 'company',
    subItems: [
      { label: 'Company Settings', path: '/settings?tab=company', tab: 'company' },
      { label: 'Financial Year', path: '/settings?tab=financial-year', tab: 'financial-year' },
      { label: 'Preferences', path: '/settings?tab=preferences', tab: 'preferences' },
      { label: 'Audit History', path: '/settings?tab=audit', tab: 'audit' },
    ],
  },
  { key: 'profile', label: 'Profile', path: '/profile', icon: User },
]

const DashboardLayout = ({ children }) => {
  const { user, logout, hasPermission, erpContext } = useAuth()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [expandedMenus, setExpandedMenus] = useState({
    dashboard: location.pathname === '/dashboard',
    masters: location.pathname === '/masters' || location.pathname === '/customers',
    sales: location.pathname === '/sales',
    purchase: location.pathname === '/purchase',
    accounting: location.pathname === '/accounting',
    inventory: location.pathname === '/inventory',
    banking: location.pathname === '/banking',
    receivables: location.pathname === '/receivables',
    payables: location.pathname === '/payables',
    gst: location.pathname === '/gst',
    expenses: location.pathname === '/expenses',
    fixedAssets: location.pathname === '/fixed-assets',
    budgeting: location.pathname === '/budgeting',
    reports: location.pathname === '/reports',
    usersRoles: location.pathname === '/users-roles',
    settings: location.pathname === '/settings',
  })

  const initials = getInitials(user?.name || user?.fullName || '')
  const currentTab = new URLSearchParams(location.search).get('tab')

  const handleLogout = async () => {
    await logout()
  }

  const toggleMenu = (key) => {
    setExpandedMenus((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const visibleNavItems = navItems.filter((item) => {
    if (!item.moduleKey) return true
    return hasPermission(item.moduleKey, 'view')
  })

  const NavLinks = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {visibleNavItems.map(({ key, label, path, icon: Icon, subItems, defaultTab, matchPaths }) => {
        const active = matchPaths
          ? matchPaths.includes(location.pathname)
          : location.pathname === path
        if (subItems && subItems.length > 0) {
          const isOpen = Boolean(expandedMenus[key])
          return (
            <div key={path} className="space-y-1">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleMenu(key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 ${
                  active
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <Icon
                    className={`h-5 w-5 flex-shrink-0 ${
                      active ? 'text-white' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform flex-shrink-0 ${
                    isOpen ? 'rotate-180' : ''
                  } ${active ? 'text-white' : 'text-slate-400'}`}
                />
              </button>

              {isOpen && (
                <div className="pl-8 pr-2 space-y-0.5">
                  {subItems.map((sub) => {
                    const subActive =
                      (sub.altPath && location.pathname === sub.altPath) ||
                      (location.pathname === path &&
                        (currentTab === sub.tab || (!currentTab && sub.tab === defaultTab)))
                    return (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        onClick={() => setSidebarOpen(false)}
                        className={`block px-3 py-1.5 rounded-lg text-xs font-medium transition-colors truncate ${
                          subActive
                            ? 'bg-navy-50 text-navy-900 font-semibold'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        {sub.label}
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          )
        }

        return (
          <Link
            key={path}
            to={path}
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 group ${
              active
                ? 'bg-navy-800 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon
              className={`h-5 w-5 flex-shrink-0 ${
                active ? 'text-white' : 'text-slate-400 group-hover:text-slate-600'
              }`}
            />
            {label}
            {active && <ChevronRight className="ml-auto h-4 w-4 text-white" />}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-screen w-64 bg-white border-r border-slate-200 z-30 flex flex-col flex-shrink-0 transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 lg:sticky lg:top-0 lg:z-auto`}
      >
        {/* Sidebar header */}
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="bg-navy-800 rounded-lg p-1.5">
              <BookOpen className="h-5 w-5 text-white" />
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
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top navbar */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 flex-shrink-0 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-semibold text-slate-900 hidden sm:block">
              {navItems.find((n) =>
                n.matchPaths ? n.matchPaths.includes(location.pathname) : n.path === location.pathname
              )?.label || 'AccuBooks'}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {erpContext?.currentFinancialYear?.code && (
              <Link
                to="/settings?tab=financial-year"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-navy-50 text-navy-800 border border-navy-200 text-xs font-semibold hover:bg-navy-100"
                title="Active Company & Financial Year"
              >
                <span className="truncate max-w-[140px]">
                  {erpContext?.activeCompany?.name || 'Company'}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono">{erpContext.currentFinancialYear.code}</span>
              </Link>
            )}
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
              className="flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-navy-900 hover:bg-slate-100 px-3 py-2 rounded-lg transition-all duration-150"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-3.5 sm:p-6 overflow-y-auto overflow-x-hidden min-w-0">{children}</main>
      </div>
    </div>
  )
}

export default DashboardLayout
