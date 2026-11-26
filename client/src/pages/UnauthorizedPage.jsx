import React from 'react'
import { Link } from 'react-router-dom'
import { ShieldX, ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import RoleBadge from '../components/common/RoleBadge'

const UnauthorizedPage = () => {
  const { user } = useAuth()

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center animate-slide-up">
        <div className="flex justify-center mb-6">
          <div className="bg-red-100 rounded-full p-6">
            <ShieldX className="h-16 w-16 text-red-500" />
          </div>
        </div>

        <h1 className="text-4xl font-extrabold text-slate-900 mb-3">403</h1>
        <h2 className="text-2xl font-bold text-slate-800 mb-3">Access Denied</h2>
        <p className="text-slate-500 mb-6">
          You don&apos;t have permission to view this page. Contact your administrator if you
          believe this is a mistake.
        </p>

        {user && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-8 inline-flex flex-col items-center gap-2">
            <p className="text-sm text-slate-500">Signed in as</p>
            <p className="font-semibold text-slate-800">{user.name || user.fullName || user.email}</p>
            <RoleBadge role={user.role} />
          </div>
        )}

        <div className="flex justify-center">
          <Link
            to="/dashboard"
            className="btn-primary inline-flex gap-2 items-center"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  )
}

export default UnauthorizedPage
