import { Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './context/AuthContext.tsx'
import AuthCallback from './pages/AuthCallback.tsx'
import AppShell from './components/AppShell.tsx'
import ProtectedRoute from './components/ProtectedRoute.tsx'
import Dashboard from './pages/Dashboard.tsx'
import Devices from './pages/Devices.tsx'
import DeviceForm from './pages/DeviceForm.tsx'
import Payments from './pages/Payments.tsx'
import PaymentReceipt from './pages/PaymentReceipt.tsx'
import ForgotPassword from './pages/ForgotPassword.tsx'
import Login from './pages/Login.tsx'
import ResetPassword from './pages/ResetPassword.tsx'
import SignUp from './pages/SignUp.tsx'
import Subscribers from './pages/Subscribers.tsx'
import SubscriberDetails from './pages/SubscriberDetails.tsx'
import Billing from './pages/Billing.tsx'
import Alerts from './pages/Alerts.tsx'
import VerifyEmail from './pages/VerifyEmail.tsx'

type PublicAuthPageProps = {
  children: ReactNode
}

function PublicAuthPage({ children }: PublicAuthPageProps) {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page text-sm text-secondary">
        Naglo-load...
      </main>
    )
  }

  return session?.user.email_confirmed_at ? <Navigate to="/" replace /> : children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicAuthPage><Login /></PublicAuthPage>} />
      <Route path="/signup" element={<PublicAuthPage><SignUp /></PublicAuthPage>} />
      <Route
        path="/forgot-password"
        element={<PublicAuthPage><ForgotPassword /></PublicAuthPage>}
      />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/payments/:id/receipt" element={<PaymentReceipt />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/subscribers/:id" element={<SubscriberDetails />} />
          <Route path="/subscribers" element={<Subscribers />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/devices/new" element={<DeviceForm />} />
          <Route path="/devices/:id/edit" element={<DeviceForm />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/reports" element={<PlaceholderPage title="Reports" />} />
          <Route path="/settings" element={<PlaceholderPage title="Settings" />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function PlaceholderPage({ title }: { title: string }) {
  return (
    <section className="placeholder-page">
      <h1>{title}</h1>
    </section>
  )
}
