import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus, Loader2 } from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import FormField from '../components/common/FormField'
import PasswordInput from '../components/common/PasswordInput'
import Alert from '../components/common/Alert'
import { useAuth } from '../context/AuthContext'
import {
  validateEmail,
  validatePassword,
  validateName,
  validatePhone,
  validatePasswordMatch,
} from '../utils/validators'

const RegisterPage = () => {
  const navigate = useNavigate()
  const { register } = useAuth()

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((f) => ({ ...f, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const validate = () => {
    const newErrors = {}
    const nameErr = validateName(form.fullName)
    if (nameErr) newErrors.fullName = nameErr

    const emailErr = validateEmail(form.email)
    if (emailErr) newErrors.email = emailErr

    const phoneErr = validatePhone(form.phone)
    if (phoneErr) newErrors.phone = phoneErr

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
      const { confirmPassword, ...payload } = form
      await register(payload)
      navigate('/dashboard')
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        'Registration failed. Please try again.'
      setServerError(msg)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthLayout>
      <div className="animate-slide-up">
        <div className="text-center mb-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-1.5">Create account</h2>
          <p className="text-sm text-slate-500">Join AccuBooks to manage your finances</p>
        </div>

        {serverError && (
          <div className="mb-6">
            <Alert type="error" message={serverError} onClose={() => setServerError('')} />
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <FormField
            label="Full Name"
            name="fullName"
            type="text"
            value={form.fullName}
            onChange={handleChange}
            error={errors.fullName}
            placeholder="John Smith"
            autoComplete="name"
            required
          />

          <FormField
            label="Email address"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            error={errors.email}
            placeholder="you@company.com"
            autoComplete="email"
            required
          />

          <FormField
            label="Phone number (optional)"
            name="phone"
            type="tel"
            value={form.phone}
            onChange={handleChange}
            error={errors.phone}
            placeholder="+1 555 000 0000"
            autoComplete="tel"
          />

          <PasswordInput
            label="Password"
            name="password"
            value={form.password}
            onChange={handleChange}
            error={errors.password}
            placeholder="Create a strong password"
            autoComplete="new-password"
          />

          <PasswordInput
            label="Confirm Password"
            name="confirmPassword"
            value={form.confirmPassword}
            onChange={handleChange}
            error={errors.confirmPassword}
            placeholder="Repeat your password"
            autoComplete="new-password"
          />

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-1">
            <p className="text-xs text-blue-700">
              <span className="font-semibold">Note:</span> Role assignment is handled by
              administrators after registration.
            </p>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full py-3 text-base mt-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Creating account…
              </>
            ) : (
              <>
                <UserPlus className="h-5 w-5" />
                Create account
              </>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-blue-600 hover:text-blue-800 transition-colors"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}

export default RegisterPage
