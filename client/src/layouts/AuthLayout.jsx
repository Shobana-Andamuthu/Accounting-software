import React from 'react'
import { BookOpen, TrendingUp, Shield, Users, FileText } from 'lucide-react'

const features = [
  { icon: TrendingUp, text: 'Real-time financial reporting & analytics' },
  { icon: FileText, text: 'Automated invoicing and billing management' },
  { icon: Users, text: 'Multi-role access control & team management' },
  { icon: Shield, text: 'Bank-grade security & data encryption' },
]

const AuthLayout = ({ children }) => {
  return (
    <div className="min-h-screen flex">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-gradient-to-br from-navy-900 via-navy-800 to-navy-950 p-10 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-teal-500 blur-3xl -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-96 h-96 rounded-full bg-navy-400 blur-3xl translate-y-1/2 -translate-x-1/2" />
        </div>

        <div className="relative z-10">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-12">
            <div className="bg-teal-500 rounded-xl p-2.5">
              <BookOpen className="h-7 w-7 text-white" />
            </div>
            <span className="text-2xl font-bold text-white tracking-tight">AccuBooks</span>
          </div>

          {/* Headline */}
          <div className="mb-10">
            <h1 className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-4">
              Professional
              <br />
              <span className="text-teal-400">Accounting</span>
              <br />
              Software
            </h1>
            <p className="text-navy-200 text-lg leading-relaxed">
              Streamline your financial operations with our powerful, intuitive accounting platform
              built for modern businesses.
            </p>
          </div>

          {/* Feature list */}
          <ul className="space-y-4">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <div className="bg-navy-700 rounded-lg p-2 flex-shrink-0">
                  <Icon className="h-4 w-4 text-teal-400" />
                </div>
                <span className="text-navy-100 text-sm">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer tagline */}
        <div className="relative z-10">
          <p className="text-navy-400 text-sm">
            &copy; {new Date().getFullYear()} AccuBooks Inc. &mdash; Trusted by 10,000+ businesses
          </p>
        </div>
      </div>

      {/* Right content panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10 bg-white overflow-y-auto">
        {/* Mobile brand header */}
        <div className="flex lg:hidden items-center gap-2 mb-8">
          <div className="bg-navy-800 rounded-lg p-2">
            <BookOpen className="h-5 w-5 text-teal-400" />
          </div>
          <span className="text-xl font-bold text-navy-900">AccuBooks</span>
        </div>

        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  )
}

export default AuthLayout
