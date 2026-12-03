import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Building2,
  BookOpenCheck,
  Users,
  Truck,
  Package,
  Percent,
  Landmark,
} from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import mastersService from '../services/mastersService'
import MasterCrudManager from '../components/masters/MasterCrudManager'
import { MASTER_CONFIGS } from '../components/masters/masterConfigs'

const TABS = [
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'accounts', label: 'Chart of Accounts', icon: BookOpenCheck },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'taxes', label: 'Taxes', icon: Percent },
  { id: 'banks', label: 'Banking', icon: Landmark },
]

const MastersPage = ({ standaloneTab = null }) => {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validIds = useMemo(() => TABS.map((t) => t.id), [])
  const tabParam = searchParams.get('tab')

  const [activeTab, setActiveTab] = useState(
    standaloneTab || (tabParam && validIds.includes(tabParam) ? tabParam : 'companies')
  )
  const [lookups, setLookups] = useState({
    companies: [],
    accounts: [],
    taxes: [],
    suppliers: [],
  })

  useEffect(() => {
    if (standaloneTab) {
      setActiveTab(standaloneTab)
      return
    }
    if (tabParam && validIds.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam)
    }
  }, [standaloneTab, tabParam, activeTab, validIds])

  const loadLookups = useCallback(async () => {
    try {
      const res = await mastersService.getLookups()
      setLookups(res.data?.data || { companies: [], accounts: [], taxes: [], suppliers: [] })
    } catch {
      // Non-fatal fallback; selects remain usable with defaults
    }
  }, [])

  useEffect(() => {
    loadLookups()
  }, [loadLookups])

  const handleTabChange = (id) => {
    setActiveTab(id)
    if (!standaloneTab) {
      setSearchParams({ tab: id })
    }
  }

  const activeConfig = MASTER_CONFIGS[activeTab] || MASTER_CONFIGS.companies

  return (
    <DashboardLayout>
      <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 sm:space-y-6 animate-fade-in pb-6">
        {/* Module Header */}
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
            {standaloneTab ? activeConfig.label : 'Masters Directory'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Centralized setup for companies, ledger accounts, parties, inventory items, tax rules, and banks
          </p>
        </div>

        {/* Scrollable Submodule Tabs (Responsive across 360px - 1280px) */}
        {!standaloneTab && (
          <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 min-w-max">
              {TABS.map(({ id, label, icon: Icon }) => {
                const isActive = activeTab === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTabChange(id)}
                    className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-navy-800 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Active Submodule CRUD Manager */}
        <MasterCrudManager
          config={activeConfig}
          user={user}
          lookups={lookups}
          onLookupsRefresh={loadLookups}
        />
      </div>
    </DashboardLayout>
  )
}

export default MastersPage
