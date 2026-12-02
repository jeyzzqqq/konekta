import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.tsx'
import { useAuth } from '../context/AuthContext.tsx'

function getResetErrorMessage(message: string) {
  const normalizedMessage = message.toLowerCase()

  if (normalizedMessage.includes('rate limit') || normalizedMessage.includes('too many requests')) {
    return 'Masyadong maraming pagsubok. Maghintay muna at subukan muli.'
  }
  if (normalizedMessage.includes('network')) {
    return 'May problema sa koneksyon. Pakisubukan muli.'
  }

  return 'Hindi naipadala ang request. Pakisubukan muli.'
}

export default function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [requestSent, setRequestSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')
    setRequestSent(false)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setErrorMessage('Ilagay ang email address mo.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Maglagay ng valid na email address.')
      return
    }

    setIsSubmitting(true)

    try {
      const { error } = await resetPassword(trimmedEmail)
      if (error) {
        const normalizedMessage = error.message.toLowerCase()
        if (
          normalizedMessage.includes('user not found') ||
          normalizedMessage.includes('email not found')
        ) {
          setRequestSent(true)
        } else {
          setErrorMessage(getResetErrorMessage(error.message))
        }
      } else {
        setRequestSent(true)
      }
    } catch (requestError: unknown) {
      console.error('Password reset request failed.', requestError)
      setErrorMessage('Hindi naipadala ang request. Pakisubukan muli.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <header>
        <h2 className="text-[28px] leading-tight font-bold tracking-tight text-ink">
          Forgot password?
        </h2>
        <p className="mt-1.5 text-sm text-secondary">
          Ilagay ang email mo at magpapadala kami ng link para mag-reset ng password.
        </p>
      </header>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="email">
            Email
          </label>
          <input
            autoComplete="email"
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
            id="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@email.com"
            required
            type="email"
            value={email}
          />
        </div>

        {errorMessage && (
          <p
            className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-xs text-danger"
            role="alert"
          >
            {errorMessage}
          </p>
        )}

        {requestSent && (
          <p
            className="rounded-lg border border-success/20 bg-success-bg px-3 py-2.5 text-sm text-success"
            role="status"
          >
            Kung may account na naka-link sa email na ito, makakatanggap ka ng reset link. Check
            your inbox.
          </p>
        )}

        <button
          className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Nagpapadala...' : 'Send reset link'}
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
    </AuthLayout>
  )
}
