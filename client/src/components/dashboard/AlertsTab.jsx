import React from 'react'
import { Link } from 'react-router-dom'
import {
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCircle2,
  RotateCcw,
  Search,
  CheckCheck,
  ExternalLink,
  Loader2,
} from 'lucide-react'

const severityMeta = {
  critical: {
    icon: AlertOctagon,
    badge: 'bg-navy-800 text-white border-navy-800',
    border: 'border-l-navy-800',
    iconColor: 'bg-navy-50 text-navy-800 border border-navy-200',
  },
  warning: {
    icon: AlertTriangle,
    badge: 'bg-navy-100 text-navy-900 border-navy-200',
    border: 'border-l-navy-500',
    iconColor: 'bg-navy-50 text-navy-800 border border-navy-100',
  },
  info: {
    icon: Info,
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    border: 'border-l-slate-400',
    iconColor: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
}

const AlertsTab = ({
  data,
  search,
  onSearchChange,
  severityFilter,
  onSeverityChange,
  statusFilter,
  onStatusChange,
  onAcknowledge,
  onReopen,
  onAcknowledgeAll,
  busyKey,
}) => {
  const alerts = data?.alerts || []
  const counts = data?.counts || {}

  const summaryStrip = [
    { label: 'Active', val: counts.active ?? 0 },
    { label: 'Critical', val: counts.critical ?? 0 },
    { label: 'Warning', val: counts.warning ?? 0 },
    { label: 'Info', val: counts.info ?? 0 },
    { label: 'Resolved', val: counts.acknowledged ?? 0 },
  ]

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Alert Severity Summary Strip (Single Unified Theme) */}
      <div className="grid grid-cols-2 min-[420px]:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
        {summaryStrip.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2 min-w-0 shadow-sm"
          >
            <span className="text-xs font-semibold text-slate-600 truncate">{item.label}</span>
            <span className="text-base sm:text-lg font-bold text-navy-900 tabular-nums flex-shrink-0">
              {item.val}
            </span>
          </div>
        ))}
      </div>

      {/* Filters & Acknowledge All Toolbar */}
      <div className="card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search alerts by customer, category, or issue..."
              className="input-field pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          {/* Bulk Acknowledge */}
          {(counts.active ?? 0) > 0 && (
            <button
              type="button"
              disabled={busyKey === '__all__'}
              onClick={onAcknowledgeAll}
              className="btn-primary py-2 px-3.5 text-xs sm:text-sm flex items-center justify-center gap-1.5 flex-shrink-0 whitespace-nowrap"
            >
              {busyKey === '__all__' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCheck className="h-4 w-4 text-white" />
              )}
              Acknowledge All ({counts.active})
            </button>
          )}
        </div>

        {/* Filter Pills Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          {/* Severity */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            {[
              { id: 'all', label: 'All Severities' },
              { id: 'critical', label: 'Critical' },
              { id: 'warning', label: 'Warning' },
              { id: 'info', label: 'Info' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSeverityChange(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  severityFilter === s.id
                    ? 'bg-navy-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* Status */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto no-scrollbar">
            {[
              { id: 'active', label: 'Active' },
              { id: 'acknowledged', label: 'Acknowledged' },
              { id: 'all', label: 'All' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onStatusChange(st.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap flex-1 sm:flex-initial transition-all ${
                  statusFilter === st.id
                    ? 'bg-navy-800 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Alert Cards */}
      {alerts.length === 0 ? (
        <div className="card p-6 sm:p-8 text-center space-y-2">
          <CheckCircle2 className="h-9 w-9 text-navy-800 mx-auto" />
          <p className="text-sm sm:text-base font-semibold text-slate-900">
            No alerts match your current filters
          </p>
          <p className="text-xs sm:text-sm text-slate-500">
            Try switching to "All" status or clearing your search filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => {
            const meta = severityMeta[alert.severity] || severityMeta.info
            const Icon = meta.icon
            const isAck = alert.status === 'acknowledged'
            const isBusy = busyKey === alert.alertKey

            return (
              <div
                key={alert.alertKey}
                className={`card p-3.5 sm:p-4 border-l-4 ${
                  isAck ? 'border-l-slate-300 opacity-85' : meta.border
                } min-w-0`}
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isAck ? 'bg-slate-100 text-slate-500 border border-slate-200' : meta.iconColor
                      }`}
                    >
                      {isAck ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border uppercase ${
                            isAck ? 'bg-slate-100 text-slate-600 border-slate-200' : meta.badge
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                          {alert.category}
                        </span>
                        {isAck && (
                          <span className="text-[11px] font-semibold text-navy-800 bg-navy-50 border border-navy-200 px-2 py-0.5 rounded-full">
                            Acknowledged
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm font-semibold text-slate-900 break-words">
                        {alert.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed break-words">
                        {alert.description}
                      </p>

                      {isAck && alert.acknowledgedAt && (
                        <p className="text-[11px] text-slate-400">
                          Acknowledged on{' '}
                          {new Date(alert.acknowledgedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                          {alert.acknowledgedBy?.name ? ` by ${alert.acknowledgedBy.name}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Unified Theme Actions */}
                  <div className="flex items-center gap-2 flex-wrap md:flex-nowrap md:flex-shrink-0 pl-12 md:pl-0">
                    {alert.actionPath && (
                      <Link
                        to={alert.actionPath}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
                      >
                        Review <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    )}

                    {isAck ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onReopen(alert.alertKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Reopen
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onAcknowledge(alert)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                        )}
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default AlertsTab
