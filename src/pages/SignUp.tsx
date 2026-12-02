import { useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout.tsx'
import { useAuth } from '../context/AuthContext.tsx'

function getAuthErrorMessage(message: string) {
  const normalizedMessage = message.toLowerCase()

  if (normalizedMessage.includes('already registered')) {
    return 'May account na gamit ang email na ito.'
  }
  if (normalizedMessage.includes('invalid email')) {
    return 'Hindi valid ang email address.'
  }
  if (
    normalizedMessage.includes('password should be at least') ||
    normalizedMessage.includes('password is too short')
  ) {
    return 'Masyadong maikli ang password.'
  }
  if (normalizedMessage.includes('rate limit') || normalizedMessage.includes('too many requests')) {
    return 'Masyadong maraming pagsubok. Maghintay muna at subukan muli.'
  }

  return 'Hindi nagtagumpay ang pag-sign up. Pakisubukan muli.'
}

function preventPolicyNavigation(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  // TODO: Connect the Terms and Privacy Policy links.
}

export default function SignUp() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage('')

    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
      setErrorMessage('Punan ang lahat ng fields.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Maglagay ng valid na email address.')
      return
    }
    if (password.length < 8) {
      setErrorMessage('Dapat hindi bababa sa 8 characters ang password.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Hindi magkapareho ang password.')
      return
    }
    if (!agreedToTerms) {
      setErrorMessage('Kailangan mong sumang-ayon sa Terms at Privacy Policy.')
      return
    }

    setIsSubmitting(true)

    try {
      const normalizedEmail = email.trim()
      const { error, user } = await signUp(normalizedEmail, password, fullName.trim())
      if (user?.identities && user.identities.length === 0) {
        setErrorMessage('May account na gamit ang email na ito')
      } else if (error) {
        setErrorMessage(getAuthErrorMessage(error.message))
      } else {
        try {
          sessionStorage.setItem('konekta:verify-email', normalizedEmail)
        } catch (storageError: unknown) {
          console.error('Unable to persist the verification email.', storageError)
        }
        navigate('/verify-email', { state: { email: normalizedEmail } })
      }
    } catch (authError: unknown) {
      console.error('Sign up request failed.', authError)
      setErrorMessage('Hindi nagtagumpay ang pag-sign up. Pakisubukan muli.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <header>
        <h2 className="text-[28px] leading-tight font-bold tracking-tight text-ink">
          Create your account
        </h2>
        <p className="mt-1.5 text-sm text-secondary">
          Mag-sign up para makapagsimula sa Konekta.
        </p>
      </header>

      <form className="mt-5 space-y-3.5" onSubmit={handleSubmit} noValidate>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="full-name">
            Full name
          </label>
          <input
            autoComplete="name"
            className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
            id="full-name"
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Juan Dela Cruz"
            required
            value={fullName}
          />
        </div>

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

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="password">
            Password
          </label>
          <div className="relative">
            <input
              autoComplete="new-password"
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
          <p className="mt-1.5 text-xs text-muted">At least 8 characters</p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="confirm-password">
            Confirm password
          </label>
          <div className="relative">
            <input
              autoComplete="new-password"
              className="h-11 w-full rounded-lg border border-line bg-surface px-3 pr-11 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
              id="confirm-password"
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type={showConfirmPassword ? 'text' : 'password'}
              value={confirmPassword}
            />
            <button
              aria-label={showConfirmPassword ? 'Itago ang password' : 'Ipakita ang password'}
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

        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-secondary">
          <input
            checked={agreedToTerms}
            className="size-[15px] shrink-0 accent-primary"
            onChange={(event) => setAgreedToTerms(event.target.checked)}
            type="checkbox"
          />
          <span>
            I agree to the{' '}
            <a
              className="text-primary underline-offset-2 hover:underline"
              href="#terms"
              onClick={preventPolicyNavigation}
            >
              Terms
            </a>{' '}
            and{' '}
            <a
              className="text-primary underline-offset-2 hover:underline"
              href="#privacy"
              onClick={preventPolicyNavigation}
            >
              Privacy Policy
            </a>
          </span>
        </label>

        {errorMessage && (
          <p
            className="rounded-lg border border-danger/20 bg-danger-bg px-3 py-2 text-xs text-danger"
            role="alert"
            aria-live="assertive"
          >
            {errorMessage}
          </p>
        )}

        <button
          className="flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-70"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Gumagawa ng account...' : 'Create account'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-muted">
        Already have an account?{' '}
        <Link className="font-semibold text-primary hover:text-primary-hover" to="/login">
          Login
        </Link>
      </p>
    </AuthLayout>
  )
}
