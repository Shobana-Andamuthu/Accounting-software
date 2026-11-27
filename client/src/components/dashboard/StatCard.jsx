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
    blue: {
      bg: 'bg-blue-50 text-blue-700 border-blue-100',
      iconBg: 'bg-blue-600 text-white shadow-blue-200',
      border: 'hover:border-blue-400',
    },
    red: {
      bg: 'bg-rose-50 text-rose-700 border-rose-100',
      iconBg: 'bg-rose-600 text-white shadow-rose-200',
      border: 'hover:border-rose-400',
    },
    rose: {
      bg: 'bg-rose-50 text-rose-700 border-rose-100',
      iconBg: 'bg-rose-600 text-white shadow-rose-200',
      border: 'hover:border-rose-400',
    },
  }

  // All cards unify to single primary blue unless explicitly danger
  const currentScheme = schemeStyles[colorScheme] || schemeStyles.blue

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl border border-slate-200/90 p-3 sm:p-3.5 shadow-xs transition-all duration-200 flex flex-col justify-between ${
        onClick ? 'cursor-pointer hover:shadow-xs' : ''
      } ${currentScheme.border} min-w-0 w-full overflow-hidden`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate" title={title}>
          {title}
        </span>
        <div
          className={`h-7 w-7 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center flex-shrink-0 shadow-xs ${currentScheme.iconBg}`}
        >
          {Icon && <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
        </div>
      </div>

      <div className="space-y-1 min-w-0">
        <div className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
          {value}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          {trend && (
            <span
              className={`inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded ${
                trendType === 'up'
                  ? 'bg-blue-50 text-blue-700'
                  : trendType === 'down'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {trendType === 'up' && <ArrowUpRight className="h-2.5 w-2.5" />}
              {trendType === 'down' && <ArrowDownRight className="h-2.5 w-2.5" />}
              {trendType === 'neutral' && <Minus className="h-2.5 w-2.5" />}
              {trend}
            </span>
          )}

          {badge && (
            <span className="text-[10px] font-medium bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded truncate">
              {badge}
            </span>
          )}

          {subtext && (
            <span className="text-[10px] sm:text-[11px] text-slate-400 truncate" title={subtext}>
              {subtext}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default StatCard
