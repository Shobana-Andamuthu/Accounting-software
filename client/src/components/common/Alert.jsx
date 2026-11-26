import React from 'react'
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react'

const configs = {
  success: {
    icon: CheckCircle,
    bg: 'bg-green-50 border-green-200',
    text: 'text-green-800',
    icon_cls: 'text-green-500',
  },
  error: {
    icon: XCircle,
    bg: 'bg-red-50 border-red-200',
    text: 'text-red-800',
    icon_cls: 'text-red-500',
  },
  warning: {
    icon: AlertTriangle,
    bg: 'bg-yellow-50 border-yellow-200',
    text: 'text-yellow-800',
    icon_cls: 'text-yellow-500',
  },
  info: {
    icon: Info,
    bg: 'bg-blue-50 border-blue-200',
    text: 'text-blue-800',
    icon_cls: 'text-blue-500',
  },
}

const Alert = ({ type = 'info', message, onClose }) => {
  const cfg = configs[type] || configs.info
  const Icon = cfg.icon

  if (!message) return null

  return (
    <div
      className={`flex items-start gap-3 p-4 rounded-lg border ${cfg.bg} animate-fade-in`}
      role="alert"
    >
      <Icon className={`h-5 w-5 mt-0.5 flex-shrink-0 ${cfg.icon_cls}`} />
      <p className={`flex-1 text-sm font-medium ${cfg.text}`}>{message}</p>
      {onClose && (
        <button
          onClick={onClose}
          className={`flex-shrink-0 ${cfg.text} hover:opacity-70 transition-opacity`}
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

export default Alert
