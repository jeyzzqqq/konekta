import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.tsx'
import { useAuth } from '../context/AuthContext.tsx'

function getUpdateErrorMessage(message: string) {
  const normalizedMessage = message.toLowerCase()

  if (
    normalizedMessage.includes('password should be at least') ||
    normalizedMessage.includes('password is too short')
  ) {
    return 'Masyadong maikli ang password.'
  }
  if (normalizedMessage.includes('rate limit') || normalizedMessage.includes('too many requests')) {
    return 'Masyadong maraming pagsubok. Maghintay muna at subukan muli.'
  }

  return 'Hindi na-update ang password. Pakisubukan muli.'
}

export default function ResetPassword() {
  const { isRecovering, loading, signOut, updatePassword, user } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState(false)
  const [shouldRedirect, setShouldRedirect] = useState(false)

  useEffect(() => {
    if (!shouldRedirect) return

    const timeoutId = window.setTimeout(() => {
      navigate('/login', { replace: true })
    }, 2000)

    return () => window.clearTimeout(timeoutId)
  }, [navigate, shouldRedirect])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setSuccessMessage(false)

    if (password.length < 8) {
      setErrorMessage('Dapat hindi bababa sa 8 characters ang password.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Hindi magkapareho ang password.')
      return
    }

    setIsSubmitting(true)
    let passwordUpdated = false

    try {
      const { error } = await updatePassword(password)
      if (error) {
        setErrorMessage(getUpdateErrorMessage(error.message))
        return
      }

      passwordUpdated = true
      setSuccessMessage(true)
      const { error: signOutError } = await signOut()
      if (signOutError) {
        console.error('Password was updated, but sign out failed.', signOutError)
        setErrorMessage('Na-update ang password, pero hindi makapag-logout. Pakisubukan muli.')
        return
      }

      setShouldRedirect(true)
    } catch (updateError: unknown) {
      console.error('Password update failed.', updateError)
      setErrorMessage(
        passwordUpdated
          ? 'Na-update ang password, pero nagkaproblema sa pag-logout. Pakisubukan muli.'
          : 'Hindi na-update ang password. Pakisubukan muli.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const hasRecoverySession = Boolean(user && isRecovering)

  return (
    <AuthLayout>
      <header>
        <h2 className="text-[28px] leading-tight font-bold tracking-tight text-ink">
          Set a new password
        </h2>
        <p className="mt-1.5 text-sm text-secondary">
          Pumili ng bagong password na hindi mo pa nagamit.
        </p>
      </header>

      {loading ? (
        <p className="mt-6 text-sm text-secondary">Naglo-load...</p>
      ) : successMessage ? (
        <div className="mt-6 space-y-4">
          <p
            className="rounded-lg border border-success/20 bg-success-bg px-3 py-2.5 text-sm text-success"
            role="status"
          >
            Na-update na ang password mo.
          </p>
          {errorMessage && (
            <p
              className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-xs text-danger"
              role="alert"
            >
              {errorMessage}
            </p>
          )}
        </div>
      ) : !hasRecoverySession ? (
        <div className="mt-6">
          <p
            className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2.5 text-sm text-danger"
            role="alert"
          >
            Expired o hindi valid ang link.
          </p>
          <Link
            className="inline-flex text-sm font-semibold text-primary hover:text-primary-hover"
            to="/forgot-password"
          >
            Humingi ng bagong reset link
          </Link>
          <p className="mt-5 text-center text-xs">
            <Link
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover"
              to="/login"
            >
              <ArrowLeft aria-hidden="true" size={14} />
              Back to login
            </Link>
          </p>
        </div>
      ) : (
        <>
          <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="new-password">
                New password
              </label>
              <div className="relative">
                <input
                  autoComplete="new-password"
                  className="h-11 w-full rounded-lg border border-line bg-surface px-3 pr-11 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  id="new-password"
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

            <div>
              <label
                className="mb-1.5 block text-xs font-medium text-ink"
                htmlFor="confirm-new-password"
              >
                Confirm new password
              </label>
              <div className="relative">
                <input
                  autoComplete="new-password"
                  className="h-11 w-full rounded-lg border border-line bg-surface px-3 pr-11 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                  id="confirm-new-password"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                />
                <button
                  aria-label={
                    showConfirmPassword ? 'Itago ang password' : 'Ipakita ang password'
                  }
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-ink"
                  onClick={() => setShowConfirmPassword((isVisible) => !isVisible)}
                  type="button"
                >
                  {showConfirmPassword ? (
                    <EyeOff aria-hidden="true" size={16} />
                  ) : (
                    <Eye aria-hidden="true" size={16} />
                  )}
                </button>
              </div>
            </div>

            {errorMessage && (
              <p
                className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-xs text-danger"
                role="alert"
              >
                {errorMessage}
              </p>
            )}

            <button
              className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? 'Sine-save...' : 'Reset password'}
            </button>
          </form>
          <p className="mt-5 text-center text-xs">
            <Link
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover"
              to="/login"
            >
              <ArrowLeft aria-hidden="true" size={14} />
              Back to login
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  )
}
