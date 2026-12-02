import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.tsx'
import { useAuth } from '../context/AuthContext.tsx'

function getAuthErrorMessage(message: string) {
  const normalizedMessage = message.toLowerCase()

  if (normalizedMessage.includes('invalid login credentials')) {
    return 'Mali ang email o password.'
  }
  if (normalizedMessage.includes('invalid email')) {
    return 'Hindi valid ang email address.'
  }
  if (normalizedMessage.includes('rate limit') || normalizedMessage.includes('too many requests')) {
    return 'Masyadong maraming pagsubok. Maghintay muna at subukan muli.'
  }

  return 'Hindi nagtagumpay ang request. Pakisubukan muli.'
}

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [verificationEmail, setVerificationEmail] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setVerificationEmail('')

    if (!email.trim() || !password) {
      setErrorMessage('Ilagay ang email at password.')
      return
    }

    setIsSubmitting(true)

    try {
      const { error } = await signIn(email.trim(), password)
      if (error) {
        if (
          error.code === 'email_not_confirmed' ||
          error.message.toLowerCase().includes('email not confirmed')
        ) {
          const normalizedEmail = email.trim()
          setErrorMessage('Hindi pa na-verify ang email mo')
          setVerificationEmail(normalizedEmail)
          try {
            sessionStorage.setItem('konekta:verify-email', normalizedEmail)
          } catch (storageError: unknown) {
            console.error('Unable to persist the verification email.', storageError)
          }
        } else {
          setErrorMessage(getAuthErrorMessage(error.message))
        }
      } else {
        navigate('/', { replace: true })
      }
    } catch (authError: unknown) {
      console.error('Authentication request failed.', authError)
      setErrorMessage('Hindi nagtagumpay ang request. Pakisubukan muli.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <header>
        <h2 className="text-[28px] leading-tight font-bold tracking-tight text-ink">
          Welcome back
        </h2>
        <p className="mt-1.5 text-sm text-secondary">Mag-login para ma-manage ang Konekta.</p>
      </header>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="email">
            Email
          </label>
          <input
            autoComplete="email"
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            id="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            required
            type="email"
            value={email}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="password">
            Password
          </label>
          <div className="relative">
            <input
              autoComplete="current-password"
              className="h-11 w-full rounded-lg border border-line bg-surface px-3 pr-11 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
              id="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type={showPassword ? 'text' : 'password'}
              value={password}
            />
            <button
              aria-label={showPassword ? 'Itago ang password' : 'Ipakita ang password'}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink"
              onClick={() => setShowPassword((isVisible) => !isVisible)}
              type="button"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" size={16} />
              ) : (
                <Eye aria-hidden="true" size={16} />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-secondary">
            {/* TODO: Connect Remember me to persistent session behavior. */}
            <input
              checked={rememberMe}
              className="size-[15px] accent-primary"
              onChange={(event) => setRememberMe(event.target.checked)}
              type="checkbox"
            />
            Remember me
          </label>
          <Link className="text-xs font-semibold text-primary hover:text-primary-hover" to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        {errorMessage && (
          <div
            className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-xs text-danger"
            role="alert"
            aria-live="assertive"
          >
            <p>{errorMessage}</p>
            {verificationEmail && (
              <Link
                className="mt-1 inline-block font-semibold underline underline-offset-2"
                state={{ email: verificationEmail }}
                to="/verify-email"
              >
                Resend verification email
              </Link>
            )}
          </div>
        )}

        <button
          className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Naglo-login...' : 'Login'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-muted">
        Wala pang account?{' '}
        <Link className="font-semibold text-primary hover:text-primary-hover" to="/signup">
          Sign up
        </Link>
      </p>

      <div className="mt-5 flex items-center gap-2 rounded-lg bg-primary-tint px-3 py-2.5 text-xs text-secondary">
        <ShieldCheck aria-hidden="true" className="shrink-0 text-primary" size={15} />
        <span>Prototype: bukas ang Sign up para sa testing.</span>
      </div>
    </AuthLayout>
  )
}
