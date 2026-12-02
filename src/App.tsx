import { Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './context/AuthContext.tsx'
import AuthCallback from './pages/AuthCallback.tsx'
import ProtectedRoute from './components/ProtectedRoute.tsx'
import Dashboard from './pages/Dashboard.tsx'
import ForgotPassword from './pages/ForgotPassword.tsx'
import Login from './pages/Login.tsx'
import ResetPassword from './pages/ResetPassword.tsx'
import SignUp from './pages/SignUp.tsx'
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
        <Route path="/" element={<Dashboard />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
