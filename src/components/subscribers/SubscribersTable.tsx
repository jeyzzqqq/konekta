import { CreditCard, Eye, MoreHorizontal, Pencil, Power, Trash2 } from 'lucide-react'
import { getDueDay } from '../../lib/billing.ts'
import type { BillingStatus } from '../../lib/billing.ts'
import type { Payment, Subscriber } from '../../types/database.ts'

type SubscribersTableProps = {
  subscribers: Subscriber[]
  payments: Payment[]
  billingStatusById: ReadonlyMap<string, BillingStatus | null>
  loading: boolean
  onViewDetails: (subscriber: Subscriber) => void
  onEdit: (subscriber: Subscriber) => void
  onRecordPayment: (subscriber: Subscriber) => void
  onToggleStatus: (subscriber: Subscriber) => void
  onDelete: (subscriber: Subscriber) => void
}

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'S'
}

function ordinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

function latestPaymentDate(subscriberId: string, payments: Payment[]): string {
  const paidOn = payments
    .filter((payment) => payment.subscriber_id === subscriberId)
    .map((payment) => payment.paid_on.slice(0, 10))
    .sort()
    .at(-1)
  if (!paidOn) return '—'
  const date = new Date(`${paidOn}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

const statusLabels = {
  active: 'Active',
  suspended: 'Suspended',
  ended: 'Ended',
} as const

function paymentLabel(status: BillingStatus | null): string {
  if (!status) return '—'
  if (status === 'due_soon') return 'Due soon'
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function paymentClass(status: BillingStatus | null): string {
  return status === 'due_soon' ? 'due-soon' : status ?? 'upcoming'
}

export default function SubscribersTable({
  subscribers,
  payments,
  billingStatusById,
  loading,
  onViewDetails,
  onEdit,
  onRecordPayment,
  onToggleStatus,
  onDelete,
}: SubscribersTableProps) {
  return (
    <div className="subscribers-table-scroll">
      <table className="subscribers-table">
        <thead>
          <tr>
            <th scope="col">Subscriber</th>
            <th scope="col">Plan</th>
            <th scope="col">Monthly rate</th>
            <th scope="col">Due day</th>
            <th scope="col">Last paid</th>
            <th scope="col">Payment</th>
            <th scope="col">Status</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 8 }, (_, index) => (
              <tr aria-hidden="true" className="border-t border-line" key={`skeleton-${index}`}>
                <td className="h-[42px] px-2.5 first:pl-3">
                  <span className="inline-flex items-center gap-2">
                    <span className="size-6 animate-pulse rounded-full bg-line" />
                    <span className="flex flex-col gap-1">
                      <span className="h-1.5 w-[70px] animate-pulse rounded-full bg-line" />
                      <span className="h-1.5 w-[48px] animate-pulse rounded-full bg-line" />
                    </span>
                  </span>
                </td>
                {['w-8', 'w-12', 'w-7', 'w-10', 'w-10', 'w-10', 'w-4'].map((width, cell) => (
                  <td className="h-[42px] px-2.5" key={cell}>
                    <span className={`block h-1.5 ${width} animate-pulse rounded-full bg-line`} />
                  </td>
                ))}
              </tr>
            ))
            : subscribers.length
              ? subscribers.map((subscriber) => {
            const paymentStatus = billingStatusById.get(subscriber.id) ?? null
            const plan = subscriber.plan_speed_mbps === null ? '—' : `${subscriber.plan_speed_mbps} Mbps`
            return (
              <tr
                key={subscriber.id}
                onClick={(event) => {
                  if (event.target instanceof Element && event.target.closest('button, a, summary, details')) return
                  onViewDetails(subscriber)
                }}
                onKeyDown={(event) => {
                  if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
                    event.preventDefault()
                    onViewDetails(subscriber)
                  }
                }}
                tabIndex={0}
              >
                <td>
                  <span className="subscriber-person">
                    <span aria-hidden="true" className="subscriber-avatar">{initials(subscriber.name)}</span>
                    <span className="subscriber-person-copy">
                      <strong>{subscriber.name}</strong>
                      <small>{subscriber.contact || 'No contact number'}</small>
                    </span>
                  </span>
                </td>
                <td>{plan}</td>
                <td className="subscriber-rate">{money.format(subscriber.monthly_fee)}</td>
                <td>{ordinal(getDueDay(subscriber))}</td>
                <td>{latestPaymentDate(subscriber.id, payments)}</td>
                <td>
                  <span className={`subscriber-payment-badge subscriber-payment-${paymentClass(paymentStatus)}`}>
                    {paymentStatus && <span aria-hidden="true" />}
                    {paymentLabel(paymentStatus)}
                  </span>
                </td>
                <td>
                  <span className={`subscriber-status-badge subscriber-status-${subscriber.status}`}>
                    <span aria-hidden="true" />
                    {statusLabels[subscriber.status]}
                  </span>
                </td>
                <td>
                  <details className="subscriber-row-actions">
                    <summary aria-label={`Actions for ${subscriber.name}`} onClick={(event) => event.stopPropagation()}>
                      <MoreHorizontal aria-hidden="true" size={17} />
                    </summary>
                    <div className="subscriber-row-menu">
                      <button
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open')
                          onViewDetails(subscriber)
                        }}
                        type="button"
                      >
                        <Eye aria-hidden="true" size={14} /> View details
                      </button>
                      <button
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open')
                          onEdit(subscriber)
                        }}
                        type="button"
                      >
                        <Pencil aria-hidden="true" size={14} /> Edit
                      </button>
                      <button
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open')
                          onRecordPayment(subscriber)
                        }}
                        type="button"
                      >
                        <CreditCard aria-hidden="true" size={14} /> Record payment
                      </button>
                      <button
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open')
                          onToggleStatus(subscriber)
                        }}
                        type="button"
                      >
                        <Power aria-hidden="true" size={14} />
                        {subscriber.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </button>
                      <button
                        className="subscriber-row-delete"
                        onClick={(event) => {
                          event.currentTarget.closest('details')?.removeAttribute('open')
                          onDelete(subscriber)
                        }}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" size={14} /> Delete
                      </button>
                    </div>
                  </details>
                </td>
              </tr>
            )
              })
              : (
                <tr>
                  <td className="h-36 px-4 text-center text-[10px] text-muted" colSpan={8}>
                    <strong className="font-semibold text-ink">No subscribers found</strong>
                    <p className="mt-1">Try adjusting your search or filters.</p>
                  </td>
                </tr>
              )}
        </tbody>
      </table>
    </div>
  )
}
