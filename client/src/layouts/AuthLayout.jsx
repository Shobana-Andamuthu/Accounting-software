import React from 'react'
import { BookOpen } from 'lucide-react'

const AuthLayout = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 bg-slate-50/70">
      <div className="w-full max-w-md">
        {/* Auth Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-sm">
          {/* Logo & Company Name */}
          <div className="flex items-center justify-center gap-2.5 mb-6">
            <div className="bg-blue-600 rounded-xl p-2.5 flex items-center justify-center shadow-sm">
              <BookOpen className="h-6 w-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-slate-900 tracking-tight">AccuBooks</span>
          </div>

          {children}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-slate-400 mt-6">
          &copy; {new Date().getFullYear()} AccuBooks Inc. &mdash; Professional Accounting Software
        </p>
      </div>
    </div>
  )
}

export default AuthLayout
