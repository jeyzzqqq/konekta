import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.tsx'
import { supabase } from '../lib/supabase.ts'

export default function Dashboard() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [connectionStatus, setConnectionStatus] = useState('Chine-check ang koneksyon...')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    void supabase.auth
      .getSession()
      .then(({ error: sessionError }) => {
        if (mounted) {
          setConnectionStatus(
            sessionError ? `May error: ${sessionError.message}` : 'Nakakonekta sa Supabase!',
          )
        }
      })
      .catch((connectionError: unknown) => {
        if (!mounted) return
        console.error('Unable to check the Supabase connection.', connectionError)
        setConnectionStatus('May error sa koneksyon sa Supabase.')
      })

    return () => {
      mounted = false
    }
  }, [])

  async function handleSignOut() {
    setError('')
    const { error: signOutError } = await signOut()
    if (signOutError) {
      setError('Hindi makapag-logout. Pakisubukan muli.')
      return
    }

    navigate('/login', { replace: true })
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-6">
      <section className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-[#0F172A]">Welcome to Konekta</h1>
        <p className="mt-3 text-sm text-[#475569]">{user?.email}</p>
        <p className="mt-2 text-xs text-[#64748B]">{connectionStatus}</p>
        {error && (
          <p className="mt-4 text-sm text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}
        <button
          className="mt-6 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          onClick={handleSignOut}
          type="button"
        >
          Logout
        </button>
      </section>
    </main>
  )
}
