import { useEffect, useState } from 'react'
import { ArrowLeft, Mail } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.tsx'
import Toast from '../components/Toast.tsx'
import { useAuth } from '../context/AuthContext.tsx'

type VerificationState = {
  email?: unknown
}

function getEmailFromState(state: unknown) {
  if (typeof state === 'object' && state !== null && 'email' in state) {
    const verificationState = state as VerificationState
    if (typeof verificationState.email === 'string' && verificationState.email.trim()) {
      return verificationState.email.trim()
    }
  }

  try {
    return sessionStorage.getItem('konekta:verify-email')?.trim() ?? ''
  } catch (storageError: unknown) {
    console.error('Unable to read the verification email.', storageError)
    return ''
  }
}

function getEmailAppUrl(email: string) {
  const domain = email.split('@').at(-1)?.toLowerCase() ?? ''

  if (domain === 'gmail.com') return 'https://mail.google.com'
  if (/^(outlook|hotmail|live)\./.test(domain)) {
    return 'https://outlook.live.com'
  }
  if (domain.startsWith('yahoo.') || domain.includes('.yahoo.')) {
    return 'https://mail.yahoo.com'
  }

  return `mailto:${email}`
}

export default function VerifyEmail() {
  const location = useLocation()
  const { resendSignupEmail } = useAuth()
  const [email] = useState(() => getEmailFromState(location.state))
  const [isResending, setIsResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [toast, setToast] = useState<{
    message: string
    variant: 'success' | 'error'
  } | null>(null)

  useEffect(() => {
    if (cooldown === 0) return
    const timeoutId = window.setTimeout(() => {
      setCooldown((remaining) => Math.max(remaining - 1, 0))
    }, 1000)

    return () => window.clearTimeout(timeoutId)
  }, [cooldown])

  useEffect(() => {
    if (!toast) return
    const timeoutId = window.setTimeout(() => setToast(null), 5000)

    return () => window.clearTimeout(timeoutId)
  }, [toast])

  async function handleResend() {
    if (isResending || cooldown > 0) return

    setToast(null)
    setIsResending(true)

    try {
      const { error } = await resendSignupEmail(email)
      if (error) {
        const normalizedMessage = error.message.toLowerCase()
        const message =
          normalizedMessage.includes('rate limit') ||
          normalizedMessage.includes('too many requests')
            ? 'Masyadong maraming request. Maghintay muna bago subukan ulit.'
            : 'Hindi naipadala ang email. Pakisubukan muli.'
        setToast({ message, variant: 'error' })
      } else {
        setToast({ message: 'Naipadala na ulit ang email', variant: 'success' })
      }
    } catch (resendError: unknown) {
      console.error('Unable to resend the verification email.', resendError)
      setToast({
        message: 'Hindi naipadala ang email. Pakisubukan muli.',
        variant: 'error',
      })
    } finally {
      setCooldown(60)
      setIsResending(false)
    }
  }

  if (!email) return <Navigate to="/login" replace />

  return (
    <AuthLayout contentWidth="wide">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-primary-tint text-primary">
          <Mail aria-hidden="true" size={28} strokeWidth={1.8} />
        </span>
        <h1 className="mt-4 text-[30px] leading-tight font-semibold tracking-tight text-ink">
          Check your email
        </h1>
        <p className="mt-1.5 text-[15px] leading-snug text-secondary">
          Nagpadala kami ng verification link sa {email}. I-click ito para ma-activate ang account
          mo.
        </p>

        <a
          className="mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          href={getEmailAppUrl(email)}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open email app
        </a>

        <p className="mt-5 text-sm text-secondary">
          Hindi dumating?{' '}
          <button
            aria-label={
              cooldown > 0
                ? `Resend verification email in ${cooldown} seconds`
                : 'Resend verification email'
            }
            className="font-semibold text-primary hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
            disabled={isResending || cooldown > 0}
            onClick={handleResend}
            type="button"
          >
            {isResending
              ? 'Nagpapadala...'
              : cooldown > 0
                ? `Resend in ${cooldown}s`
                : 'Resend email'}
          </button>
        </p>

        {toast && (
          <div className="mt-4 w-full">
            <Toast message={toast.message} variant={toast.variant} />
          </div>
        )}

        <p className="mt-5 text-center text-xs">
          <Link
            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            to="/login"
          >
            <ArrowLeft aria-hidden="true" size={14} />
            Back to login
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
