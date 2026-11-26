import React from 'react'
import { Link } from 'react-router-dom'
import {
  TrendingUp,
  FileText,
  Users,
  DollarSign,
  PieChart,
  Briefcase,
  Receipt,
  BarChart2,
  CheckCircle,
  Shield,
  Clock,
  Zap,
  ArrowRight,
  Package,
  Truck,
  Landmark,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import RoleBadge from '../components/common/RoleBadge'
import { useAuth } from '../context/AuthContext'
import { getInitials } from '../utils/helpers'

const roleWelcome = {
  super_admin: {
    icon: Shield,
    color: 'from-purple-600 to-purple-800',
    iconBg: 'bg-purple-500',
    message: 'You have full system access. Manage users, roles, and all modules from here.',
  },
  admin: {
    icon: Zap,
    color: 'from-red-600 to-red-800',
    iconBg: 'bg-red-500',
    message: 'Manage your team, oversee operations, and configure system settings.',
  },
  accountant: {
    icon: TrendingUp,
    color: 'from-navy-700 to-navy-900',
    iconBg: 'bg-navy-600',
    message: 'Access financial records, generate reports, and manage accounts.',
  },
  staff: {
    icon: Clock,
    color: 'from-green-600 to-green-800',
    iconBg: 'bg-green-500',
    message: 'View assigned tasks, submit expenses, and access your work area.',
  },
}

const statCards = [
  { label: 'Total Revenue', value: '—', icon: DollarSign, color: 'text-green-600 bg-green-50' },
  { label: 'Invoices Sent', value: '—', icon: FileText, color: 'text-blue-600 bg-blue-50' },
  { label: 'Team Members', value: '—', icon: Users, color: 'text-purple-600 bg-purple-50' },
  { label: 'Net Profit', value: '—', icon: TrendingUp, color: 'text-teal-600 bg-teal-50' },
]

const modules = [
  {
    label: 'Customers',
    path: '/customers',
    active: true,
    icon: Users,
    desc: 'Name, contact, billing address, GSTIN, credit limit, opening balance',
  },
  {
    label: 'Suppliers',
    active: false,
    icon: Truck,
    desc: 'Vendor details, GSTIN, terms, opening balance, ledger',
  },
  {
    label: 'Products / Services',
    active: false,
    icon: Package,
    desc: 'Item name, SKU, HSN/SAC, pricing, GST rate, stock tracking',
  },
  {
    label: 'Sales & Invoicing',
    active: false,
    icon: Receipt,
    desc: 'Quotation, sales invoice, receipts, sales return, credit note',
  },
  {
    label: 'Purchases',
    active: false,
    icon: Briefcase,
    desc: 'Purchase invoice, supplier payment, purchase return, debit note',
  },
  {
    label: 'Cash & Bank',
    active: false,
    icon: Landmark,
    desc: 'Cash accounts, bank accounts, receipts, payments, reconciliation',
  },
  {
    label: 'Accounting',
    active: false,
    icon: DollarSign,
    desc: 'Chart of accounts, journal entries, ledger, trial balance',
  },
  {
    label: 'GST',
    active: false,
    icon: PieChart,
    desc: 'CGST/SGST/IGST calculations, tax summaries, return reports',
  },
  {
    label: 'Reports',
    active: false,
    icon: BarChart2,
    desc: 'Profit & loss, balance sheet, cash flow, aging & dues',
  },
]

const DashboardPage = () => {
  const { user, isAuthenticated } = useAuth()
  const displayName = user?.name || user?.fullName || 'User'
  const initials = getInitials(displayName)
  const role = user?.role || 'staff'
  const welcome = roleWelcome[role] || roleWelcome.staff
  const WelcomeIcon = welcome.icon

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Auth status badge */}
        <div className="flex items-center justify-end">
          {isAuthenticated && (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded-full text-xs font-semibold text-green-700">
              <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              Authenticated Session Active
            </span>
          )}
        </div>

        {/* Welcome hero */}
        <div
          className={`rounded-2xl bg-gradient-to-br ${welcome.color} p-6 sm:p-8 text-white relative overflow-hidden`}
        >
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-white blur-3xl -translate-y-1/2 translate-x-1/2" />
          </div>
          <div className="relative z-10 flex items-start gap-5">
            <div className="flex-shrink-0">
              <div className="h-14 w-14 rounded-2xl bg-white/20 flex items-center justify-center">
                <span className="text-xl font-bold">{initials}</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <h2 className="text-2xl font-bold">Welcome back, {displayName.split(' ')[0]}!</h2>
                <RoleBadge role={role} />
              </div>
              <p className="text-white/80 text-sm leading-relaxed mb-4">{welcome.message}</p>
              <div className="flex items-center gap-2 bg-white/10 rounded-lg px-3 py-2 w-fit">
                <WelcomeIcon className="h-4 w-4 text-white/80" />
                <span className="text-sm font-medium">{user?.email}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Stat cards */}
        <div>
          <h3 className="text-base font-semibold text-slate-700 mb-4">Overview</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="card flex flex-col gap-3">
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-800">{value}</p>
                  <p className="text-sm text-slate-500 mt-0.5">{label}</p>
                </div>
                <span className="text-xs font-medium text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full w-fit">
                  Coming Soon
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Module cards */}
        <div>
          <h3 className="text-base font-semibold text-slate-700 mb-4">Accounting Modules</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {modules.map(({ label, path, active, icon: Icon, desc }) => {
              const CardWrapper = active && path ? Link : 'div'
              const wrapperProps = active && path ? { to: path } : {}
              return (
                <CardWrapper
                  key={label}
                  {...wrapperProps}
                  className={`card transition-all duration-200 group ${
                    active
                      ? 'border-teal-300 ring-1 ring-teal-100 hover:shadow-md hover:border-navy-400 cursor-pointer'
                      : 'opacity-80 cursor-default'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center transition-colors duration-200 flex-shrink-0 ${
                        active
                          ? 'bg-navy-800 text-teal-400'
                          : 'bg-navy-50 border border-navy-100 text-navy-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-semibold text-slate-900 flex items-center gap-1.5">
                          {label}
                          {active && (
                            <ArrowRight className="h-4 w-4 text-navy-700 group-hover:translate-x-0.5 transition-transform" />
                          )}
                        </h4>
                        {active ? (
                          <span className="flex-shrink-0 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                            Active
                          </span>
                        ) : (
                          <span className="flex-shrink-0 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            Soon
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-500 mt-1">{desc}</p>
                    </div>
                  </div>
                </CardWrapper>
              )
            })}
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

export default DashboardPage
