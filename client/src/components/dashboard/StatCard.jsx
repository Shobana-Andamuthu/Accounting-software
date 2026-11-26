import React from 'react'
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react'

const StatCard = ({
  title,
  value,
  subtext,
  icon: Icon,
  colorScheme = 'blue',
  trend,
  trendType = 'up', // 'up' | 'down' | 'neutral'
  badge,
  onClick,
}) => {
  const schemeStyles = {
    green: {
      bg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      iconBg: 'bg-emerald-500 text-white shadow-emerald-200',
      border: 'hover:border-emerald-300',
    },
    blue: {
      bg: 'bg-blue-50 text-blue-600 border-blue-100',
      iconBg: 'bg-blue-600 text-white shadow-blue-200',
      border: 'hover:border-blue-300',
    },
    purple: {
      bg: 'bg-purple-50 text-purple-600 border-purple-100',
      iconBg: 'bg-purple-600 text-white shadow-purple-200',
      border: 'hover:border-purple-300',
    },
    amber: {
      bg: 'bg-amber-50 text-amber-600 border-amber-100',
      iconBg: 'bg-amber-500 text-white shadow-amber-200',
      border: 'hover:border-amber-300',
    },
    rose: {
      bg: 'bg-rose-50 text-rose-600 border-rose-100',
      iconBg: 'bg-rose-500 text-white shadow-rose-200',
      border: 'hover:border-rose-300',
    },
    teal: {
      bg: 'bg-teal-50 text-teal-600 border-teal-100',
      iconBg: 'bg-teal-600 text-white shadow-teal-200',
      border: 'hover:border-teal-300',
    },
    red: {
      bg: 'bg-red-50 text-red-600 border-red-100',
      iconBg: 'bg-red-600 text-white shadow-red-200',
      border: 'hover:border-red-300',
    },
  }

  const currentScheme = schemeStyles[colorScheme] || schemeStyles.blue

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-sm transition-all duration-200 flex flex-col justify-between ${
        onClick ? 'cursor-pointer hover:shadow-md' : ''
      } ${currentScheme.border} min-w-0 w-full overflow-hidden`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <span className="text-xs sm:text-sm font-medium text-slate-500 truncate" title={title}>
          {title}
        </span>
        <div
          className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm ${currentScheme.iconBg}`}
        >
          {Icon && <Icon className="h-4 w-4 sm:h-5 sm:w-5" />}
        </div>
      </div>

      <div className="space-y-1.5 min-w-0">
        <div className="text-xl sm:text-2xl lg:text-[26px] font-bold text-slate-900 tracking-tight truncate">
          {value}
        </div>

        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {trend && (
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded ${
                trendType === 'up'
                  ? 'bg-emerald-50 text-emerald-700'
                  : trendType === 'down'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {trendType === 'up' && <ArrowUpRight className="h-3 w-3" />}
              {trendType === 'down' && <ArrowDownRight className="h-3 w-3" />}
              {trendType === 'neutral' && <Minus className="h-3 w-3" />}
              {trend}
            </span>
          )}

          {badge && (
            <span className="text-[11px] font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full truncate">
              {badge}
            </span>
          )}

          {subtext && (
            <span className="text-xs text-slate-400 truncate" title={subtext}>
              {subtext}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default StatCard
