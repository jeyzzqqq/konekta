import { Plus, RefreshCw, TriangleAlert, Users } from 'lucide-react'

export function SubscribersEmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex min-h-[236px] flex-col items-center justify-center px-5 py-8 text-center">
      <span className="mb-2.5 grid size-9 place-items-center rounded-lg bg-primary-tint text-primary">
        <Users aria-hidden="true" size={18} />
      </span>
      <h2 className="text-xs font-semibold text-ink">No subscribers yet</h2>
      <p className="mt-1 max-w-[260px] text-[10px] leading-relaxed text-secondary">
        Add your first subscriber to start billing and tracking devices.
      </p>
      <button className="subscriber-primary-button mt-3" onClick={onAdd} type="button">
        <Plus aria-hidden="true" size={14} /> Add subscriber
      </button>
    </div>
  )
}

export function SubscribersLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[236px] flex-col items-center justify-center px-5 py-8 text-center">
      <span className="mb-2.5 grid size-9 place-items-center rounded-lg bg-danger-bg text-danger">
        <TriangleAlert aria-hidden="true" size={18} />
      </span>
      <h2 className="text-xs font-semibold text-ink">Could not load subscribers</h2>
      <p className="mt-1 max-w-[260px] text-[10px] leading-relaxed text-secondary">
        There&apos;s a problem connecting to the server. Please try again later.
      </p>
      <button className="subscriber-secondary-button mt-3" onClick={onRetry} type="button">
        <RefreshCw aria-hidden="true" size={14} /> Try again
      </button>
    </div>
  )
}
