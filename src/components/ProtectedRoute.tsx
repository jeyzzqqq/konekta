import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.tsx'

export default function ProtectedRoute() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page text-sm text-secondary">
        Naglo-load...
      </main>
    )
  }

  if (!session?.user.email_confirmed_at) return <Navigate to="/login" replace />

  return <Outlet />
}
