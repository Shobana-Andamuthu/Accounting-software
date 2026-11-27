import React, { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { KeyRound, Loader2, CheckCircle, AlertTriangle } from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import PasswordInput from '../components/common/PasswordInput'
import Alert from '../components/common/Alert'
import authService from '../services/authService'
import { validatePassword, validatePasswordMatch } from '../utils/validators'

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const validate = () => {
    const newErrors = {}
    const passErr = validatePassword(form.newPassword)
    if (passErr) newErrors.newPassword = passErr
    const matchErr = validatePasswordMatch(form.newPassword, form.confirmPassword)
    if (matchErr) newErrors.confirmPassword = matchErr
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return

    setIsLoading(true)
    try {
      await authService.resetPassword(token, form.newPassword)
      setSuccess(true)
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Password reset failed. The link may have expired.'
      setServerError(msg)
    } finally {
      setIsLoading(false)
    }
  }

  if (!token) {
    return (
      <AuthLayout>
        <div className="animate-slide-up text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-yellow-100 rounded-full p-4">
              <AlertTriangle className="h-12 w-12 text-yellow-500" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-3">Invalid reset link</h2>
          <p className="text-slate-500 mb-8">
            This password reset link is invalid or malformed. Please request a new one.
          </p>
          <Link to="/forgot-password" className="btn-primary inline-flex">
            Request new link
          </Link>
        </div>
      </AuthLayout>
    )
  }

  if (success) {
    return (
      <AuthLayout>
        <div className="animate-slide-up text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-green-100 rounded-full p-4">
              <CheckCircle className="h-12 w-12 text-green-500" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-3">Password reset!</h2>
          <p className="text-slate-500 mb-8">
            Your password has been updated successfully. You can now sign in with your new password.
          </p>
          <Link
            to="/login"
            className="btn-primary inline-flex"
          >
            Sign in now
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="animate-slide-up">
        <div className="text-center mb-6">
          <div className="bg-blue-50 w-fit mx-auto rounded-xl p-3 mb-4">
            <KeyRound className="h-7 w-7 text-blue-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-1.5">Reset your password</h2>
          <p className="text-sm text-slate-500">Enter a strong new password for your account.</p>
        </div>

        {serverError && (
          <div className="mb-6">
            <Alert type="error" message={serverError} onClose={() => setServerError('')} />
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <PasswordInput
            label="New Password"
            name="newPassword"
            value={form.newPassword}
            onChange={handleChange}
            error={errors.newPassword}
            placeholder="Create a strong password"
            autoComplete="new-password"
          />

          <PasswordInput
            label="Confirm New Password"
            name="confirmPassword"
            value={form.confirmPassword}
            onChange={handleChange}
            error={errors.confirmPassword}
            placeholder="Repeat your new password"
            autoComplete="new-password"
          />

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-600 mb-1">Password requirements:</p>
            <p>• At least 8 characters</p>
            <p>• One uppercase and one lowercase letter</p>
            <p>• One number and one special character</p>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full py-3 text-base"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Resetting password…
              </>
            ) : (
              <>
                <KeyRound className="h-5 w-5" />
                Reset password
              </>
            )}
          </button>
        </form>
      </div>
    </AuthLayout>
  )
}

export default ResetPasswordPage
