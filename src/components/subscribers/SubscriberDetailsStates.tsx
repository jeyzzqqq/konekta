import { Link } from 'react-router-dom'
import { RefreshCw, TriangleAlert } from 'lucide-react'

export function SubscriberDetailsSkeleton() {
  return (
    <div aria-label="Loading subscriber details" className="flex flex-col gap-4">
      <div className="h-16 animate-pulse rounded-[10px] border border-line bg-surface" />
      <div className="h-9 animate-pulse border-b border-line" />
      <div className="grid gap-3 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div className="h-24 animate-pulse rounded-[10px] border border-line bg-surface" key={index} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div className="h-64 animate-pulse rounded-[10px] border border-line bg-surface" key={index} />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-[10px] border border-line bg-surface" />
    </div>
  )
}

export function SubscriberDetailsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[10px] border border-line bg-surface px-5 py-8 text-center">
      <span className="mb-2.5 grid size-9 place-items-center rounded-lg bg-danger-bg text-danger">
        <TriangleAlert aria-hidden="true" size={18} />
      </span>
      <h2 className="text-xs font-semibold text-ink">Could not load subscriber</h2>
      <p className="mt-1 max-w-[260px] text-[10px] leading-relaxed text-secondary">
        There&apos;s a problem connecting to the server. Please try again later.
      </p>
      <button
        className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[11px] font-medium text-ink hover:border-primary hover:text-primary"
        onClick={onRetry}
        type="button"
      >
        <RefreshCw aria-hidden="true" size={14} /> Try again
      </button>
    </div>
  )
}

export function SubscriberNotFound() {
  return (
    <section className="rounded-[10px] border border-line bg-surface px-5 py-12 text-center">
      <h1 className="text-base font-semibold text-ink">Subscriber not found</h1>
      <Link className="mt-3 inline-block text-xs font-medium text-primary hover:text-primary-hover" to="/subscribers">
        Back to Subscribers
      </Link>
    </section>
  )
}
