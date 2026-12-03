import React from 'react'
import { BookOpen } from 'lucide-react'

const AuthLayout = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 bg-slate-50 overflow-y-auto">
      {/* Brand header */}
      <div className="flex items-center gap-2.5 mb-6">
        <div className="bg-navy-800 rounded-lg p-2">
          <BookOpen className="h-5 w-5 text-teal-400" />
        </div>
        <span className="text-xl font-bold text-navy-900 tracking-tight">AccuBooks</span>
      </div>

      {/* Centered auth content */}
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        {children}
      </div>
    </div>
  )
}

export default AuthLayout
