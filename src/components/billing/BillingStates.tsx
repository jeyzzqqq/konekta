import { TriangleAlert } from 'lucide-react'

type BillingLoadErrorProps = {
  error: string
  onRetry: () => void
}

export function BillingLoadError({ error, onRetry }: BillingLoadErrorProps) {
  return (
    <div className="flex min-h-[236px] flex-col items-center justify-center px-5 py-8 text-center">
      <span className="mb-2.5 grid size-9 place-items-center rounded-lg bg-danger-bg text-danger">
        <TriangleAlert aria-hidden="true" size={18} />
      </span>
      <h2 className="text-xs font-semibold text-ink">Could not load billing</h2>
      <p className="mt-1 max-w-[360px] text-[10px] leading-relaxed text-secondary">{error}</p>
      <button
        className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary"
        onClick={onRetry}
        type="button"
      >
        Try again
      </button>
    </div>
  )
}

type BillingEmptyStateProps = {
  title: string
  description?: string
}

export function BillingEmptyState({ title, description }: BillingEmptyStateProps) {
  return (
    <div className="flex min-h-[190px] flex-col items-center justify-center px-5 py-8 text-center">
      <h2 className="text-xs font-semibold text-ink">{title}</h2>
      {description && <p className="mt-1 text-[10px] text-secondary">{description}</p>}
    </div>
  )
}
