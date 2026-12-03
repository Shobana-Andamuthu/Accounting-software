import React from 'react'
import { X, Loader2 } from 'lucide-react'
import Alert from '../common/Alert'

const getNestedValue = (obj, path) => {
  const parts = path.split('.')
  let curr = obj
  for (const p of parts) {
    if (curr == null) return ''
    curr = curr[p]
  }
  return curr ?? ''
}

const MasterFormModal = ({
  open,
  onClose,
  onSubmit,
  title,
  subtitle,
  fields = [],
  form,
  onChange,
  errors = {},
  serverError = '',
  onClearServerError,
  saving = false,
  isEditing = false,
  lookups = {},
}) => {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-slide-up"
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
            aria-label="Close form dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 flex-shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {serverError && (
              <Alert type="error" message={serverError} onClose={onClearServerError} />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              {fields.map((field) => {
                const rawVal = getNestedValue(form, field.name)
                const fieldErr = errors[field.name]
                const spanClass = field.fullWidth ? 'sm:col-span-2' : ''

                if (field.type === 'section') {
                  return (
                    <div key={field.name} className="sm:col-span-2 pt-2 border-t border-slate-200 first:border-t-0 first:pt-0">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-navy-800">
                        {field.label}
                      </h4>
                    </div>
                  )
                }

                if (field.type === 'checkbox') {
                  return (
                    <div key={field.name} className={`flex items-center gap-2.5 py-1 ${spanClass}`}>
                      <input
                        id={`field-${field.name}`}
                        name={field.name}
                        type="checkbox"
                        checked={Boolean(rawVal)}
                        onChange={onChange}
                        className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-500"
                      />
                      <label
                        htmlFor={`field-${field.name}`}
                        className="text-xs sm:text-sm font-medium text-slate-700 cursor-pointer"
                      >
                        {field.label}
                      </label>
                    </div>
                  )
                }

                const options =
                  typeof field.getOptions === 'function'
                    ? field.getOptions(lookups, form)
                    : field.options || []

                return (
                  <div key={field.name} className={`min-w-0 ${spanClass}`}>
                    <label htmlFor={`field-${field.name}`} className="label text-xs sm:text-sm">
                      {field.label}{' '}
                      {field.required && <span className="text-navy-800">*</span>}
                    </label>

                    {field.type === 'select' ? (
                      <select
                        id={`field-${field.name}`}
                        name={field.name}
                        value={rawVal}
                        onChange={onChange}
                        className={`input-field py-2 text-xs sm:text-sm ${
                          fieldErr ? 'input-error' : ''
                        }`}
                      >
                        {field.emptyLabel !== undefined && (
                          <option value="">{field.emptyLabel}</option>
                        )}
                        {options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'textarea' ? (
                      <textarea
                        id={`field-${field.name}`}
                        name={field.name}
                        rows={field.rows || 2}
                        value={rawVal}
                        onChange={onChange}
                        placeholder={field.placeholder || ''}
                        className={`input-field py-2 text-xs sm:text-sm resize-y ${
                          fieldErr ? 'input-error' : ''
                        }`}
                      />
                    ) : (
                      <input
                        id={`field-${field.name}`}
                        name={field.name}
                        type={field.type || 'text'}
                        step={field.step}
                        min={field.min}
                        max={field.max}
                        value={rawVal}
                        onChange={onChange}
                        placeholder={field.placeholder || ''}
                        className={`input-field py-2 text-xs sm:text-sm ${
                          field.uppercase ? 'uppercase font-mono' : ''
                        } ${fieldErr ? 'input-error' : ''}`}
                      />
                    )}

                    {fieldErr && <p className="error-text text-xs">{fieldErr}</p>}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/70">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn-secondary py-2 px-4 text-xs sm:text-sm w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2 px-5 text-xs sm:text-sm w-full sm:w-auto"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                'Save Changes'
              ) : (
                'Create Record'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default MasterFormModal
