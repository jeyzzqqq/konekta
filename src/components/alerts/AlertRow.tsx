import { createElement } from 'react'
import {
  Check,
  CreditCard,
  ShieldAlert,
  Smartphone,
  TriangleAlert,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Alert } from '../../types/database.ts'

type AlertRowProps = {
  alert: Alert
  tab: 'active' | 'resolved' | 'dismissed'
  onResolve: (id: string) => void
  onDismiss: (id: string) => void
  onRestore: (id: string) => void
}

function relativeTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const elapsed = Math.max(0, Date.now() - date.getTime())
  const today = new Date()
  const ageDays = Math.floor((
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  ) / 86400000)
  if (ageDays === 1) return 'Yesterday'
  if (ageDays > 1) {
    return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
  }
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function alertIcon(alert: Alert): LucideIcon {
  if (alert.severity === 'critical') return TriangleAlert
  if (alert.type === 'too_many_devices') return Smartphone
  if (alert.type === 'duplicate_payment') return CreditCard
  if (alert.type === 'unknown_device') return ShieldAlert
  return TriangleAlert
}

export default function AlertRow({ alert, tab, onResolve, onDismiss, onRestore }: AlertRowProps) {
  const critical = alert.severity === 'critical'
  const metaTime = tab === 'resolved' ? alert.resolved_at ?? alert.created_at : alert.created_at
  const subscriberUrl = alert.subscriber_id ? `/subscribers/${alert.subscriber_id}` : null
  const deviceUrl = alert.device_id ? `/devices/${alert.device_id}/edit` : null
  const viewLabel = deviceUrl ? 'View device' : 'View subscriber'
  const viewUrl = deviceUrl ?? subscriberUrl

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-line px-4 py-3.5 last:border-b-0 sm:flex-nowrap sm:px-5">
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${critical ? 'bg-danger-bg text-danger' : 'bg-warning-bg text-warning'}`}>
        {createElement(alertIcon(alert), { 'aria-hidden': true, size: 17 })}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-xs font-semibold text-ink">{alert.title}</h3>
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            critical ? 'bg-danger-bg text-danger' :
              alert.severity === 'info' ? 'bg-info-bg text-info' : 'bg-warning-bg text-warning'
          }`}>
            <span className="size-1.5 rounded-full bg-current" />
            {critical ? 'Critical' : alert.severity === 'info' ? 'Info' : 'Warning'}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-5 text-secondary">{alert.message}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-muted">
          {tab === 'resolved' ? (
            <>
              <span>Resolved {relativeTime(metaTime)}</span>
              {alert.resolved_by === 'system' && <span>Resolved automatically</span>}
            </>
          ) : (
            <span>{relativeTime(metaTime)}</span>
          )}
          {viewUrl && (
            <Link className="font-medium text-primary hover:text-primary-hover" to={viewUrl}>
              {viewLabel}
            </Link>
          )}
        </div>
      </div>
      {tab === 'active' && (
        <div className="ml-12 flex flex-wrap items-center gap-2 sm:ml-0 sm:shrink-0">
          <button
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[10px] font-medium text-ink hover:border-primary hover:text-primary"
            onClick={() => onResolve(alert.id)}
            type="button"
          >
            <Check aria-hidden="true" size={13} />
            Mark as resolved
          </button>
          <button
            className="h-8 px-1.5 text-[10px] font-medium text-secondary hover:text-danger"
            onClick={() => onDismiss(alert.id)}
            type="button"
          >
            Dismiss
          </button>
        </div>
      )}
      {tab === 'dismissed' && alert.cleared_at === null && (
        <button
          className="ml-12 h-8 px-1.5 text-[10px] font-medium text-primary hover:text-primary-hover sm:ml-0"
          onClick={() => onRestore(alert.id)}
          type="button"
        >
          Restore
        </button>
      )}
    </li>
  )
}
