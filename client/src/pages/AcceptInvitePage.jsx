import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  UserCheck,
  Loader2,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import PasswordInput from '../components/common/PasswordInput'
import Alert from '../components/common/Alert'
import userRoleService from '../services/userRoleService'
import { validatePassword, validatePasswordMatch } from '../utils/validators'
import { getRoleLabel } from '../utils/helpers'

const AcceptInvitePage = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [checking, setChecking] = useState(Boolean(token))
  const [inviteInfo, setInviteInfo] = useState(null)
  const [tokenError, setTokenError] = useState('')

  const [form, setForm] = useState({ password: '', confirmPassword: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (!token) {
      setChecking(false)
      setTokenError('Missing invitation token. Please use the exact link from your invitation.')
      return
    }
    let mounted = true
    ;(async () => {
      try {
        const { data } = await userRoleService.verifyInviteToken(token)
        if (mounted) {
          setInviteInfo(data?.data?.invitation || data?.data || data)
          setTokenError('')
        }
      } catch (err) {
        if (mounted) {
          setTokenError(
            err?.response?.data?.message ||
              'This invitation link is invalid, expired, or has already been accepted.'
          )
        }
      } finally {
        if (mounted) setChecking(false)
      }
    })()
    return () => {
      mounted = false
    }
  }, [token])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const validate = () => {
    const newErrors = {}
    const passErr = validatePassword(form.password)
    if (passErr) newErrors.password = passErr
    const matchErr = validatePasswordMatch(form.password, form.confirmPassword)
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
      await userRoleService.acceptInvite(token, form.password)
      setSuccess(true)
    } catch (err) {
      setServerError(
        err?.response?.data?.message ||
          'Unable to activate account. The invitation link may have expired.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  if (checking) {
    return (
      <AuthLayout>
        <div className="py-12 text-center space-y-3">
          <Loader2 className="h-10 w-10 animate-spin text-navy-700 mx-auto" />
          <p className="text-sm font-medium text-slate-600">Verifying your invitation link…</p>
        </div>
      </AuthLayout>
    )
  }

  if (!token || tokenError) {
    return (
      <AuthLayout>
        <div className="animate-slide-up text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-amber-100 rounded-full p-4">
              <AlertTriangle className="h-12 w-12 text-amber-600" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-3">Invitation Unavailable</h2>
          <p className="text-slate-500 mb-8 text-sm">{tokenError}</p>
          <Link to="/login" className="btn-primary inline-flex">
            Back to Sign In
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
            <div className="bg-emerald-100 rounded-full p-4">
              <CheckCircle className="h-12 w-12 text-emerald-600" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Account Activated</h2>
          <p className="text-slate-500 mb-8 text-sm">
            Welcome aboard, <span className="font-semibold text-slate-700">{inviteInfo?.name}</span>! Your password has been set and your account is now active.
          </p>
          <Link to="/login" className="btn-primary inline-flex">
            Continue to Login
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="animate-slide-up">
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-navy-50 text-navy-800 text-xs font-semibold mb-3">
            <ShieldCheck className="h-4 w-4" />
            AccuBooks Employee Onboarding
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1.5">
            Accept Invitation
          </h2>
          <p className="text-sm text-slate-500">
            Set a strong password to activate your account for{' '}
            <span className="font-semibold text-slate-700">{inviteInfo?.email}</span>
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <span className="text-slate-400 block">Employee Name</span>
            <span className="font-semibold text-slate-800">{inviteInfo?.name || '—'}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Assigned Role</span>
            <span className="font-semibold text-navy-800">
              {inviteInfo?.roleName || getRoleLabel(inviteInfo?.role)}
            </span>
          </div>
          {inviteInfo?.department && (
            <div>
              <span className="text-slate-400 block">Department</span>
              <span className="font-medium text-slate-700">{inviteInfo.department}</span>
            </div>
          )}
          {inviteInfo?.branch && (
            <div>
              <span className="text-slate-400 block">Branch</span>
              <span className="font-medium text-slate-700">{inviteInfo.branch}</span>
            </div>
          )}
        </div>

        {serverError && (
          <div className="mb-5">
            <Alert type="error" message={serverError} onClose={() => setServerError('')} />
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="password" className="label">
              Create Password <span className="text-red-500">*</span>
            </label>
            <PasswordInput
              name="password"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              placeholder="Min 8 chars with A-Z, a-z, 0-9 & symbol"
              autoComplete="new-password"
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="label">
              Confirm Password <span className="text-red-500">*</span>
            </label>
            <PasswordInput
              name="confirmPassword"
              value={form.confirmPassword}
              onChange={handleChange}
              error={errors.confirmPassword}
              placeholder="Re-enter your password"
              autoComplete="new-password"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full py-3 text-base"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Activating Account…
              </>
            ) : (
              <>
                <UserCheck className="h-5 w-5" />
                Activate Account & Set Password
              </>
            )}
          </button>
        </form>
      </div>
    </AuthLayout>
  )
}

export default AcceptInvitePage
