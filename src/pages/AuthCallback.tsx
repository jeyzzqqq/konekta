import { useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import AuthLayout from '../components/AuthLayout.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import { supabase } from '../lib/supabase.ts'

type CallbackStatus = 'pending' | 'success' | 'error'

export default function AuthCallback() {
  const { loading } = useAuth()
  const navigate = useNavigate()
  const didProcessCallback = useRef(false)
  const [status, setStatus] = useState<CallbackStatus>('pending')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (loading || didProcessCallback.current) return

    didProcessCallback.current = true
    let active = true
    let redirectTimeout: number | undefined

    async function completeVerification() {
      const query = new URLSearchParams(window.location.search)
      const hash = new URLSearchParams(window.location.hash.slice(1))
      const linkError =
        query.get('error_description') ??
        hash.get('error_description') ??
        query.get('error') ??
        hash.get('error')

      if (linkError) {
        setErrorMessage('Expired o hindi valid ang verification link. Humingi ng bagong email.')
        setStatus('error')
        return
      }

      const tokenHash = query.get('token_hash')
      let verifiedUser: User | null

      if (tokenHash) {
        const type = query.get('type')
        if (type !== 'signup' && type !== 'email') {
          setErrorMessage('Expired o hindi valid ang verification link. Humingi ng bagong email.')
          setStatus('error')
          return
        }

        const { data, error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type,
        })
        if (error) {
          console.error('Email verification failed.', error)
          setErrorMessage('Expired o hindi valid ang verification link. Humingi ng bagong email.')
          setStatus('error')
          return
        }
        verifiedUser = data.user
      } else {
        const { data, error } = await supabase.auth.getSession()
        if (error) {
          console.error('Unable to read the verified session.', error)
          setErrorMessage('Hindi ma-verify ang link. Pakisubukan muli o humingi ng bagong email.')
          setStatus('error')
          return
        }
        verifiedUser = data.session?.user ?? null
      }

      if (!active) return

      if (!verifiedUser?.email_confirmed_at) {
        setErrorMessage('Expired o hindi valid ang verification link. Humingi ng bagong email.')
        setStatus('error')
        return
      }

      setStatus('success')
      redirectTimeout = window.setTimeout(() => {
        navigate('/', { replace: true })
      }, 2000)
    }

    void completeVerification().catch((callbackError: unknown) => {
      console.error('Unable to complete email verification.', callbackError)
      if (!active) return
      setErrorMessage('Hindi ma-verify ang link. Pakisubukan muli o humingi ng bagong email.')
      setStatus('error')
    })

    return () => {
      active = false
      if (redirectTimeout !== undefined) window.clearTimeout(redirectTimeout)
    }
  }, [loading, navigate])

  return (
    <AuthLayout>
      <div className="text-center">
        {status === 'success' ? (
          <>
            <CheckCircle2 aria-hidden="true" className="mx-auto text-success" size={32} />
            <h1 className="mt-4 text-[28px] leading-tight font-semibold tracking-tight text-ink">
              Na-verify na ang email mo
            </h1>
            <p aria-live="polite" className="mt-2 text-sm text-secondary">
              Ire-redirect ka na sa Konekta...
            </p>
          </>
        ) : status === 'error' ? (
          <>
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-ink">
              Hindi na-verify ang email
            </h1>
            <p
              aria-live="assertive"
              className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3 py-2.5 text-sm text-danger"
              role="alert"
            >
              {errorMessage}
            </p>
            <Link
              className="mt-5 inline-flex rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              to="/signup"
            >
              Bumalik sa sign up
            </Link>
          </>
        ) : (
          <p aria-live="polite" className="text-sm text-secondary">
            Chine-check ang verification link...
          </p>
        )}
      </div>
    </AuthLayout>
  )
}
