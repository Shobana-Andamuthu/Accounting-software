import React from 'react'
import { AlertTriangle, PackageX, PlusCircle, ArrowRight } from 'lucide-react'

const lowStockItems = [
  {
    id: 1,
    name: 'Cotton Fabric Roll Grade-A',
    sku: 'FAB-CTN-101',
    stock: 4,
    reorderLevel: 25,
    unit: 'rolls',
    status: 'critical',
  },
  {
    id: 2,
    name: 'Corrugated Packaging Boxes (12x12)',
    sku: 'PKG-BOX-402',
    stock: 18,
    reorderLevel: 100,
    unit: 'pcs',
    status: 'critical',
  },
  {
    id: 3,
    name: 'Barcode Thermal Transfer Ribbons',
    sku: 'LBL-RIB-009',
    stock: 3,
    reorderLevel: 15,
    unit: 'rolls',
    status: 'critical',
  },
  {
    id: 4,
    name: 'Industrial Metal Zippers 24-inch',
    sku: 'ZIP-MET-240',
    stock: 45,
    reorderLevel: 150,
    unit: 'pcs',
    status: 'low',
  },
  {
    id: 5,
    name: 'High-Tenacity Polyester Thread Spools',
    sku: 'THD-PLY-500',
    stock: 22,
    reorderLevel: 80,
    unit: 'spools',
    status: 'warning',
  },
]

const LowStockWidget = ({ items = [] }) => {
  const displayItems = items && items.length > 0 ? items : lowStockItems
  const hasAlerts = displayItems.length > 0

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-sm min-w-0 w-full h-full flex flex-col justify-between overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
              Low Stock & Reorder Alerts
            </h3>
            <p className="text-xs text-slate-500 truncate">{displayItems.length} items below safety reorder threshold</p>
          </div>
        </div>

        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1 whitespace-nowrap flex-shrink-0">
          {hasAlerts && <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />}
          {hasAlerts ? 'Action Required' : 'Adequate Stock'}
        </span>
      </div>

      {/* List of items */}
      <div className="space-y-2 flex-1 my-auto">
        {displayItems.map((item) => {
          const percentage = Math.min(Math.round((item.stock / item.reorderLevel) * 100), 100)
          const isCritical = item.status === 'critical'

          return (
            <div
              key={item.id}
              className="p-2 sm:p-2.5 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-xs sm:text-sm text-slate-900 truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      {item.sku}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Stock:{' '}
                    <span className={`font-bold ${isCritical ? 'text-rose-600' : 'text-slate-800'}`}>
                      {item.stock} {item.unit}
                    </span>{' '}
                    / Min: {item.reorderLevel} {item.unit}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${isCritical
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-100 text-slate-800'
                      }`}
                  >
                    {item.status}
                  </span>

                  <button
                    onClick={() => alert(`Creating Purchase Order for ${item.name}`)}
                    className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors flex items-center gap-1 shadow-xs"
                  >
                    <span>PO</span>
                    <PlusCircle className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${isCritical
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : 'bg-gradient-to-r from-blue-400 to-blue-600'
                    }`}
                  style={{ width: `${Math.max(percentage, 6)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer */}
      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="text-slate-400">Inventory Sync: Real-time</span>
        <button
          onClick={() => alert('Opening Full Inventory View')}
          className="text-blue-700 hover:text-blue-800 font-semibold flex items-center gap-1"
        >
          <span>View All Inventory</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}

export default LowStockWidget
