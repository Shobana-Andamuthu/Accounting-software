import React, { useState } from 'react'
import { Loader2, Save, Lock, User, CheckCircle } from 'lucide-react'
import DashboardLayout from '../layouts/DashboardLayout'
import FormField from '../components/common/FormField'
import PasswordInput from '../components/common/PasswordInput'
import Alert from '../components/common/Alert'
import RoleBadge from '../components/common/RoleBadge'
import { useAuth } from '../context/AuthContext'
import { validateName, validatePhone, validatePassword, validatePasswordMatch } from '../utils/validators'
import { getInitials, formatDate } from '../utils/helpers'

const ProfilePage = () => {
  const { user, updateProfile, changePassword } = useAuth()

  const [activeTab, setActiveTab] = useState('profile')

  // Profile form
  const [profile, setProfile] = useState({
    name: user?.name || user?.fullName || '',
    phone: user?.phone || '',
  })
  const [profileErrors, setProfileErrors] = useState({})
  const [profileMsg, setProfileMsg] = useState(null)
  const [savingProfile, setSavingProfile] = useState(false)

  // Password form
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [passwordErrors, setPasswordErrors] = useState({})
  const [passwordMsg, setPasswordMsg] = useState(null)
  const [savingPassword, setSavingPassword] = useState(false)

  const initials = getInitials(user?.name || user?.fullName || '')

  // ── Profile handlers ──────────────────────────────────────
  const handleProfileChange = (e) => {
    const { name, value } = e.target
    setProfile((p) => ({ ...p, [name]: value }))
    if (profileErrors[name]) setProfileErrors((pe) => ({ ...pe, [name]: '' }))
  }

  const validateProfile = () => {
    const errs = {}
    const nameErr = validateName(profile.name)
    if (nameErr) errs.name = nameErr
    const phoneErr = validatePhone(profile.phone)
    if (phoneErr) errs.phone = phoneErr
    setProfileErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setProfileMsg(null)
    if (!validateProfile()) return

    setSavingProfile(true)
    try {
      await updateProfile({ name: profile.name, phone: profile.phone })
      setProfileMsg({ type: 'success', message: 'Profile updated successfully.' })
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to update profile.'
      setProfileMsg({ type: 'error', message: msg })
    } finally {
      setSavingProfile(false)
    }
  }

  // ── Password handlers ─────────────────────────────────────
  const handlePasswordChange = (e) => {
    const { name, value } = e.target
    setPasswords((p) => ({ ...p, [name]: value }))
    if (passwordErrors[name]) setPasswordErrors((pe) => ({ ...pe, [name]: '' }))
  }

  const validatePasswords = () => {
    const errs = {}
    if (!passwords.currentPassword) errs.currentPassword = 'Current password is required'
    const passErr = validatePassword(passwords.newPassword)
    if (passErr) errs.newPassword = passErr
    const matchErr = validatePasswordMatch(passwords.newPassword, passwords.confirmPassword)
    if (matchErr) errs.confirmPassword = matchErr
    setPasswordErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSavePassword = async (e) => {
    e.preventDefault()
    setPasswordMsg(null)
    if (!validatePasswords()) return

    setSavingPassword(true)
    try {
      await changePassword(passwords.currentPassword, passwords.newPassword)
      setPasswordMsg({ type: 'success', message: 'Password changed successfully.' })
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to change password. Check your current password.'
      setPasswordMsg({ type: 'error', message: msg })
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        {/* Profile header card */}
        <div className="card flex items-center gap-5">
          <div className="h-20 w-20 rounded-2xl bg-navy-800 flex items-center justify-center text-white text-2xl font-bold flex-shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 truncate">
              {user?.name || user?.fullName || 'User'}
            </h1>
            <p className="text-slate-500 text-sm truncate mb-2">{user?.email}</p>
            <div className="flex items-center gap-2 flex-wrap">
              <RoleBadge role={user?.role} />
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  user?.isActive !== false
                    ? 'bg-green-100 text-green-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    user?.isActive !== false ? 'bg-green-500' : 'bg-slate-400'
                  }`}
                />
                {user?.isActive !== false ? 'Active' : 'Inactive'}
              </span>
            </div>
            {user?.createdAt && (
              <p className="text-xs text-slate-400 mt-1.5">
                Member since {formatDate(user.createdAt)}
              </p>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          {[
            { id: 'profile', label: 'Profile Information', icon: User },
            { id: 'security', label: 'Security', icon: Lock },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                activeTab === id
                  ? 'bg-white text-navy-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Profile Information */}
        {activeTab === 'profile' && (
          <div className="card animate-fade-in">
            <h2 className="text-lg font-semibold text-slate-900 mb-5">Profile Information</h2>

            {profileMsg && (
              <div className="mb-5">
                <Alert
                  type={profileMsg.type}
                  message={profileMsg.message}
                  onClose={() => setProfileMsg(null)}
                />
              </div>
            )}

            <form onSubmit={handleSaveProfile} noValidate className="space-y-5">
              <FormField
                label="Full Name"
                name="name"
                type="text"
                value={profile.name}
                onChange={handleProfileChange}
                error={profileErrors.name}
                placeholder="Your full name"
                autoComplete="name"
                required
              />

              <div>
                <label className="label">Email address</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="input-field bg-slate-50 text-slate-400 cursor-not-allowed"
                />
                <p className="text-xs text-slate-400 mt-1">
                  Email cannot be changed. Contact your administrator.
                </p>
              </div>

              <FormField
                label="Phone number (optional)"
                name="phone"
                type="tel"
                value={profile.phone}
                onChange={handleProfileChange}
                error={profileErrors.phone}
                placeholder="+1 555 000 0000"
                autoComplete="tel"
              />

              <button
                type="submit"
                disabled={savingProfile}
                className="btn-primary"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save changes
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {/* Security */}
        {activeTab === 'security' && (
          <div className="card animate-fade-in">
            <h2 className="text-lg font-semibold text-slate-900 mb-5">Change Password</h2>

            {passwordMsg && (
              <div className="mb-5">
                <Alert
                  type={passwordMsg.type}
                  message={passwordMsg.message}
                  onClose={() => setPasswordMsg(null)}
                />
              </div>
            )}

            <form onSubmit={handleSavePassword} noValidate className="space-y-5">
              <PasswordInput
                label="Current Password"
                name="currentPassword"
                value={passwords.currentPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.currentPassword}
                placeholder="Enter current password"
                autoComplete="current-password"
              />

              <PasswordInput
                label="New Password"
                name="newPassword"
                value={passwords.newPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.newPassword}
                placeholder="Create a strong password"
                autoComplete="new-password"
              />

              <PasswordInput
                label="Confirm New Password"
                name="confirmPassword"
                value={passwords.confirmPassword}
                onChange={handlePasswordChange}
                error={passwordErrors.confirmPassword}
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
                disabled={savingPassword}
                className="btn-primary"
              >
                {savingPassword ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating…
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    Update password
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

export default ProfilePage
