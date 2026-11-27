import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, ArrowLeft, Loader2, CheckCircle } from 'lucide-react'
import AuthLayout from '../layouts/AuthLayout'
import FormField from '../components/common/FormField'
import Alert from '../components/common/Alert'
import authService from '../services/authService'
import { validateEmail } from '../utils/validators'

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [serverError, setServerError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleChange = (e) => {
    setEmail(e.target.value)
    if (emailError) setEmailError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')

    const err = validateEmail(email)
    if (err) {
      setEmailError(err)
      return
    }

    setIsLoading(true)
    try {
      await authService.forgotPassword(email)
      setSubmitted(true)
    } catch (err) {
      // Always show success to prevent user enumeration
      setSubmitted(true)
    } finally {
      setIsLoading(false)
    }
  }

  if (submitted) {
    return (
      <AuthLayout>
        <div className="animate-slide-up text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-green-100 rounded-full p-4">
              <CheckCircle className="h-12 w-12 text-green-500" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-3">Check your inbox</h2>
          <p className="text-slate-500 mb-2">
            If an account with <span className="font-medium text-slate-700">{email}</span> exists,
            we&apos;ve sent a password reset link to that address.
          </p>
          <p className="text-sm text-slate-400 mb-8">
            The link will expire in 1 hour. Check your spam folder if you don&apos;t see the email.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sign In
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
            <Mail className="h-7 w-7 text-blue-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-1.5">Forgot password?</h2>
          <p className="text-sm text-slate-500">
            Enter your email address and we&apos;ll send you a link to reset your password.
          </p>
        </div>

        {serverError && (
          <div className="mb-6">
            <Alert type="error" message={serverError} onClose={() => setServerError('')} />
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <FormField
            label="Email address"
            name="email"
            type="email"
            value={email}
            onChange={handleChange}
            error={emailError}
            placeholder="you@company.com"
            autoComplete="email"
            required
          />

          <button
            type="submit"
            disabled={isLoading}
            className="btn-primary w-full py-3 text-base"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Sending link…
              </>
            ) : (
              <>
                <Mail className="h-5 w-5" />
                Send reset link
              </>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
