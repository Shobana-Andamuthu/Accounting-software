import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

const PasswordInput = ({
  label,
  name,
  value,
  onChange,
  error,
  placeholder = 'Enter password',
  autoComplete,
}) => {
  const [show, setShow] = useState(false)

  return (
    <div>
      {label && (
        <label htmlFor={name} className="label">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={name}
          name={name}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`input-field pr-11 ${error ? 'input-error' : ''}`}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}
    </div>
  )
}

export default PasswordInput
