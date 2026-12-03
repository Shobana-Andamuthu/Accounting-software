import React from 'react'
import { X, Edit2 } from 'lucide-react'

const MasterViewModal = ({
  open,
  onClose,
  onEdit,
  canEdit,
  title,
  subtitle,
  sections = [],
}) => {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 flex-shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {sections.map((section) => (
            <div key={section.title} className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800 border-b border-slate-200 pb-1.5">
                {section.title}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className={`rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 min-w-0 ${
                      item.fullWidth ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <span className="text-[11px] font-medium text-slate-500 block">
                      {item.label}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words">
                      {item.value !== undefined && item.value !== null && item.value !== ''
                        ? item.value
                        : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/60">
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onEdit()
              }}
              className="btn-primary py-2 px-4 text-xs sm:text-sm"
            >
              <Edit2 className="h-3.5 w-3.5" />
              Edit Record
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary py-2 px-4 text-xs sm:text-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default MasterViewModal
