import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'

import ProtectedRoute from './routes/ProtectedRoute'
import PublicRoute from './routes/PublicRoute'

import LoginPage from './pages/LoginPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import DashboardPage from './pages/DashboardPage'
import CustomersPage from './pages/CustomersPage'
import MastersPage from './pages/MastersPage'
import SalesPage from './pages/SalesPage'
import PurchasePage from './pages/PurchasePage'
import AccountingPage from './pages/AccountingPage'
import InventoryPage from './pages/InventoryPage'
import BankingPage from './pages/BankingPage'
import ReceivablesPage from './pages/ReceivablesPage'
import PayablesPage from './pages/PayablesPage'
import GstTaxPage from './pages/GstTaxPage'
import ExpensesPage from './pages/ExpensesPage'
import FixedAssetsPage from './pages/FixedAssetsPage'
import BudgetCostingPage from './pages/BudgetCostingPage'
import ReportsPage from './pages/ReportsPage'
import UsersRolesPage from './pages/UsersRolesPage'
import SettingsPage from './pages/SettingsPage'
import AcceptInvitePage from './pages/AcceptInvitePage'
import ProfilePage from './pages/ProfilePage'
import UnauthorizedPage from './pages/UnauthorizedPage'

const App = () => {
  return (
    <AuthProvider>
      <Routes>
        {/* Root redirect */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* Public (auth) routes */}
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <PublicRoute>
              <ForgotPasswordPage />
            </PublicRoute>
          }
        />
        <Route
          path="/reset-password"
          element={
            <PublicRoute>
              <ResetPasswordPage />
            </PublicRoute>
          }
        />
        <Route
          path="/accept-invite"
          element={
            <PublicRoute>
              <AcceptInvitePage />
            </PublicRoute>
          }
        />

        {/* Protected routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customers"
          element={
            <ProtectedRoute>
              <CustomersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/masters"
          element={
            <ProtectedRoute>
              <MastersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sales"
          element={
            <ProtectedRoute>
              <SalesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/purchase"
          element={
            <ProtectedRoute>
              <PurchasePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/accounting"
          element={
            <ProtectedRoute requiredPermission={{ module: 'accounting', action: 'view' }}>
              <AccountingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inventory"
          element={
            <ProtectedRoute requiredPermission={{ module: 'inventory', action: 'view' }}>
              <InventoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/banking"
          element={
            <ProtectedRoute requiredPermission={{ module: 'banking', action: 'view' }}>
              <BankingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/receivables"
          element={
            <ProtectedRoute requiredPermission={{ module: 'receivables', action: 'view' }}>
              <ReceivablesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/payables"
          element={
            <ProtectedRoute requiredPermission={{ module: 'payables', action: 'view' }}>
              <PayablesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/gst"
          element={
            <ProtectedRoute requiredPermission={{ module: 'gst', action: 'view' }}>
              <GstTaxPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/expenses"
          element={
            <ProtectedRoute requiredPermission={{ module: 'expenses', action: 'view' }}>
              <ExpensesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/fixed-assets"
          element={
            <ProtectedRoute requiredPermission={{ module: 'fixed_assets', action: 'view' }}>
              <FixedAssetsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/budgeting"
          element={
            <ProtectedRoute requiredPermission={{ module: 'budgeting', action: 'view' }}>
              <BudgetCostingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute requiredPermission={{ module: 'reports', action: 'view' }}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/users-roles"
          element={
            <ProtectedRoute
              roles={['super_admin', 'admin', 'hr_manager']}
              requiredPermission={{ module: 'users_roles', action: 'view' }}
            >
              <UsersRolesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute requiredPermission={{ module: 'settings', action: 'view' }}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Misc */}
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  )
}

export default App
