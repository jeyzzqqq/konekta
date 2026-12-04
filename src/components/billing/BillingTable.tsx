import { Link } from 'react-router-dom'
import { getDueDay } from '../../lib/billing.ts'
import type { BillingStatus, BillingSummary } from '../../lib/billing.ts'
import type { Payment, Subscriber } from '../../types/database.ts'

export type BillingTableRow = {
  subscriber: Subscriber
  summary: BillingSummary
  latestPayment: Payment | null
}

type BillingTableProps = {
  tab: 'overdue' | 'due-soon' | 'unpaid' | 'paid'
  rows: BillingTableRow[]
  loading: boolean
  onRecordPayment: (subscriber: Subscriber) => void
}

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'S'
}

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return '—'
  const date = value instanceof Date
    ? value
    : new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatMonth(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 7)}-01T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
}

function ordinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13
    ? 'th'
    : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

function statusStyle(status: BillingStatus | null): string {
  if (status === 'overdue') return 'bg-danger-bg text-danger'
  if (status === 'due_soon') return 'bg-warning-bg text-warning'
  return 'bg-page text-secondary'
}

function statusLabel(status: BillingStatus | null): string {
  if (!status) return '—'
  if (status === 'due_soon') return 'Due soon'
  return status === 'upcoming' ? 'Upcoming' : status === 'paid' ? 'Paid' : 'Overdue'
}

function agingLabel(daysOverdue: number): string {
  if (daysOverdue <= 7) return '1–7 days'
  if (daysOverdue <= 30) return '8–30 days'
  return '30+ days'
}

function TableHead({ tab }: { tab: BillingTableProps['tab'] }) {
  const headings = tab === 'overdue'
    ? ['Subscriber', 'Due date', 'Days overdue', 'Aging', 'Unpaid', 'Balance']
    : tab === 'due-soon'
      ? ['Subscriber', 'Due date', 'Due in', 'Amount due']
      : tab === 'unpaid'
        ? ['Subscriber', 'Due date', 'Status', 'Unpaid', 'Balance']
        : ['Subscriber', 'Due day', 'Last paid', 'Month covered', 'Amount']

  return (
    <thead className="bg-page text-[9px] font-medium text-muted">
      <tr>
        {headings.map((heading) => (
          <th className="h-[34px] px-2.5 font-medium first:pl-3" key={heading} scope="col">
            {heading}
          </th>
        ))}
        {tab !== 'paid' && <th className="w-[130px] px-2.5"><span className="sr-only">Actions</span></th>}
      </tr>
    </thead>
  )
}

function SubscriberCell({ subscriber }: { subscriber: Subscriber }) {
  return (
    <td className="h-[48px] px-2.5 first:pl-3">
      <span className="inline-flex min-w-[145px] items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-tint-strong text-[8px] font-semibold text-primary">
          {initials(subscriber.name)}
        </span>
        <span className="flex min-w-0 flex-col">
          <Link
            className="max-w-[180px] truncate text-[10px] font-medium text-ink hover:text-primary"
            to={`/subscribers/${subscriber.id}`}
          >
            {subscriber.name}
          </Link>
          <span className="text-[9px] text-muted">
            {subscriber.plan_speed_mbps === null ? '—' : `${subscriber.plan_speed_mbps} Mbps`}
          </span>
        </span>
      </span>
    </td>
  )
}

function ActionCell({ subscriber, onRecordPayment }: {
  subscriber: Subscriber
  onRecordPayment: (subscriber: Subscriber) => void
}) {
  return (
    <td className="px-2.5 text-right">
      <button
        className="inline-flex h-[28px] items-center justify-center whitespace-nowrap rounded-md border border-line bg-surface px-2.5 text-[9px] font-medium text-ink hover:border-primary hover:text-primary"
        onClick={() => onRecordPayment(subscriber)}
        type="button"
      >
        Record payment
      </button>
    </td>
  )
}

function SkeletonRows({ tab }: { tab: BillingTableProps['tab'] }) {
  const columns = tab === 'overdue' || tab === 'unpaid' ? 7 : tab === 'due-soon' ? 5 : 5
  return (
    <tbody aria-label="Loading billing records" className="animate-pulse">
      {Array.from({ length: 8 }, (_, row) => (
        <tr className="border-t border-line" key={row}>
          {Array.from({ length: columns }, (_, column) => (
            <td className="h-[48px] px-2.5 first:pl-3" key={column}>
              <span className={`block h-2 rounded bg-page ${column === 0 ? 'w-24' : 'w-14'}`} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  )
}

export default function BillingTable({ tab, rows, loading, onRecordPayment }: BillingTableProps) {
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  })

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[850px] border-collapse text-left text-[10px]">
        <TableHead tab={tab} />
        {loading ? (
          <SkeletonRows tab={tab} />
        ) : (
          <tbody>
            {rows.map(({ subscriber, summary, latestPayment }) => (
              <tr className="border-t border-line text-secondary" key={subscriber.id}>
                <SubscriberCell subscriber={subscriber} />
                {tab === 'overdue' && (
                  <>
                    <td className="whitespace-nowrap px-2.5">{formatDate(summary.oldestUnpaidDueDate)}</td>
                    <td className="whitespace-nowrap px-2.5">{summary.daysOverdue} days</td>
                    <td className="px-2.5">
                      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-medium ${summary.daysOverdue <= 7 ? 'bg-warning-bg text-warning' : 'bg-danger-bg text-danger'}`}>
                        <span className={`size-1.5 rounded-full ${summary.daysOverdue <= 7 ? 'bg-warning' : 'bg-danger'}`} />
                        {agingLabel(summary.daysOverdue)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5">{summary.unpaidCount} {summary.unpaidCount === 1 ? 'month' : 'months'}</td>
                    <td className="whitespace-nowrap px-2.5 font-semibold text-ink">{money.format(summary.balance)}</td>
                    <ActionCell onRecordPayment={onRecordPayment} subscriber={subscriber} />
                  </>
                )}
                {tab === 'due-soon' && (
                  <>
                    <td className="whitespace-nowrap px-2.5">{formatDate(summary.currentMonthDueDate)}</td>
                    <td className="whitespace-nowrap px-2.5">
                      {summary.daysUntilCurrentDue === 0
                        ? 'today'
                        : `in ${summary.daysUntilCurrentDue ?? 0} days`}
                    </td>
                    <td className="whitespace-nowrap px-2.5 font-semibold text-ink">{money.format(summary.currentMonthRemaining)}</td>
                    <ActionCell onRecordPayment={onRecordPayment} subscriber={subscriber} />
                  </>
                )}
                {tab === 'unpaid' && (
                  <>
                    <td className="whitespace-nowrap px-2.5">{formatDate(summary.oldestUnpaidDueDate ?? summary.currentMonthDueDate)}</td>
                    <td className="px-2.5">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-medium ${statusStyle(summary.billingStatus)}`}>
                        {statusLabel(summary.billingStatus)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5">{summary.unpaidCount} {summary.unpaidCount === 1 ? 'month' : 'months'}</td>
                    <td className="whitespace-nowrap px-2.5 font-semibold text-ink">
                      {money.format(summary.billingStatus === 'overdue' ? summary.balance : summary.currentMonthRemaining)}
                    </td>
                    <ActionCell onRecordPayment={onRecordPayment} subscriber={subscriber} />
                  </>
                )}
                {tab === 'paid' && (
                  <>
                    <td className="whitespace-nowrap px-2.5">{ordinal(getDueDay(subscriber))}</td>
                    <td className="whitespace-nowrap px-2.5">{formatDate(latestPayment?.paid_on)}</td>
                    <td className="whitespace-nowrap px-2.5">{formatMonth(latestPayment?.period_month)}</td>
                    <td className="whitespace-nowrap px-2.5 font-semibold text-ink">
                      {latestPayment ? money.format(latestPayment.amount) : '—'}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  )
}
