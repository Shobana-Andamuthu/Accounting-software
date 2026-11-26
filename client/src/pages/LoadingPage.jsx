import React from 'react'
import { BookOpen } from 'lucide-react'
import LoadingSpinner from '../components/common/LoadingSpinner'

const LoadingPage = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 to-navy-950 flex flex-col items-center justify-center gap-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="bg-teal-500 rounded-xl p-3">
          <BookOpen className="h-8 w-8 text-white" />
        </div>
        <span className="text-3xl font-bold text-white tracking-tight">AccuBooks</span>
      </div>
      <LoadingSpinner size="lg" />
      <p className="text-navy-300 text-sm animate-pulse">Loading your workspace…</p>
    </div>
  )
}

export default LoadingPage
