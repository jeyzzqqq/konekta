import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import type { PostgrestError } from '@supabase/supabase-js'
import { useSearchParams } from 'react-router-dom'
import BillingTable from '../components/billing/BillingTable.tsx'
import type { BillingTableRow } from '../components/billing/BillingTable.tsx'
import { BillingEmptyState, BillingLoadError } from '../components/billing/BillingStates.tsx'
import RecordPaymentDialog from '../components/RecordPaymentDialog.tsx'
import type { RecordPaymentValues } from '../components/RecordPaymentDialog.tsx'
import Toast from '../components/Toast.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import { getBillingSummary, getCalendarDayDifference, getDueDate } from '../lib/billing.ts'
import type { BillingStatus } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Payment, Subscriber } from '../types/database.ts'

type BillingTab = 'overdue' | 'due-soon' | 'unpaid' | 'paid'
type AgingBand = '1–7 days' | '8–30 days' | '30+ days'

const pageSize = 8
const subscriberFields = 'id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at'
const paymentFields = 'id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at'

function isBillingTab(value: string | null): value is BillingTab {
  return value === 'overdue' || value === 'due-soon' || value === 'unpaid' || value === 'paid'
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function localDateStamp(date: Date): string {
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function agingBand(days: number): AgingBand {
  if (days <= 7) return '1–7 days'
  if (days <= 30) return '8–30 days'
  return '30+ days'
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`
}

function latestPaymentFor(subscriberId: string, payments: Payment[]): Payment | null {
  return payments
    .filter((payment) => payment.subscriber_id === subscriberId)
    .sort((left, right) =>
      right.paid_on.localeCompare(left.paid_on) || right.created_at.localeCompare(left.created_at),
    )[0] ?? null
}

function sortByName(left: BillingTableRow, right: BillingTableRow): number {
  return left.subscriber.name.localeCompare(right.subscriber.name)
}

function statusRank(status: BillingStatus): number {
  if (status === 'overdue') return 0
  if (status === 'due_soon') return 1
  if (status === 'upcoming') return 2
  return 3
}

export default function Billing() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const tab: BillingTab = isBillingTab(requestedTab) ? requestedTab : 'overdue'
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pagination, setPagination] = useState<{ tab: BillingTab; page: number }>({
    tab: 'overdue',
    page: 1,
  })
  const page = pagination.tab === tab ? pagination.page : 1
  const [paymentSubscriber, setPaymentSubscriber] = useState<Subscriber | null>(null)
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null)
  const [now] = useState(() => new Date())
  const money = useMemo(() => new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }), [])

  function setPage(nextPage: number | ((currentPage: number) => number)) {
    setPagination((current) => {
      const currentPage = current.tab === tab ? current.page : 1
      return {
        tab,
        page: typeof nextPage === 'function' ? nextPage(currentPage) : nextPage,
      }
    })
  }

  const fetchRecords = useCallback(async () => {
    if (!userId) return { subscribers: [] as Subscriber[], payments: [] as Payment[] }
    const [subscriberResult, paymentResult] = await Promise.all([
      supabase.from('subscribers').select(subscriberFields).eq('user_id', userId),
      supabase.from('payments').select(paymentFields).eq('user_id', userId),
    ])
    const failures = [subscriberResult.error, paymentResult.error]
      .filter((error): error is PostgrestError => error !== null)
    if (failures.length) throw new Error(failures.map((error) => error.message).join(' · '))
    return {
      subscribers: subscriberResult.data ?? [],
      payments: paymentResult.data ?? [],
    }
  }, [userId])

  useEffect(() => {
    if (!isBillingTab(requestedTab)) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.set('tab', 'overdue')
      setSearchParams(nextParams, { replace: true })
    }
  }, [requestedTab, searchParams, setSearchParams])

  useEffect(() => {
    let active = true
    void fetchRecords().then((records) => {
      if (!active) return
      setSubscribers(records.subscribers)
      setPayments(records.payments)
    }).catch((error: unknown) => {
      if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load billing.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => {
      active = false
    }
  }, [fetchRecords, retry])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const eligibleSubscribers = useMemo(
    () => subscribers.filter((subscriber) => subscriber.status === 'active' || subscriber.status === 'suspended'),
    [subscribers],
  )
  const rowById = useMemo(() => {
    const paymentBySubscriber = new Map<string, Payment | null>()
    return new Map(eligibleSubscribers.map((subscriber) => {
      if (!paymentBySubscriber.has(subscriber.id)) {
        paymentBySubscriber.set(subscriber.id, latestPaymentFor(subscriber.id, payments))
      }
      const summary = getBillingSummary(subscriber, payments, now)
      const dueDate = getDueDate(subscriber, monthKey(now))
      return [subscriber.id, {
        subscriber,
        summary,
        currentDueDate: dueDate,
        daysUntilDue: Math.max(0, getCalendarDayDifference(now, dueDate)),
        latestPayment: paymentBySubscriber.get(subscriber.id) ?? null,
      }]
    }))
  }, [eligibleSubscribers, now, payments])
  const allRows = useMemo(() => [...rowById.values()], [rowById])
  const overdueRows = useMemo(() => allRows
    .filter((row) => row.summary.billingStatus === 'overdue')
    .sort((left, right) => right.summary.daysOverdue - left.summary.daysOverdue || sortByName(left, right)),
  [allRows])
  const dueSoonRows = useMemo(() => allRows
    .filter((row) => row.summary.billingStatus === 'due_soon')
    .sort((left, right) => left.currentDueDate.getTime() - right.currentDueDate.getTime() || sortByName(left, right)),
  [allRows])
  const unpaidRows = useMemo(() => allRows
    .filter((row) => row.summary.billingStatus !== 'paid')
    .sort((left, right) =>
      statusRank(left.summary.billingStatus) - statusRank(right.summary.billingStatus) ||
      (left.summary.billingStatus === 'overdue' && right.summary.billingStatus === 'overdue'
        ? right.summary.daysOverdue - left.summary.daysOverdue
        : left.currentDueDate.getTime() - right.currentDueDate.getTime()) ||
      sortByName(left, right),
    ),
  [allRows])
  const paidRows = useMemo(() => allRows
    .filter((row) => row.summary.billingStatus === 'paid')
    .sort(sortByName),
  [allRows])

  const rows = tab === 'overdue'
    ? overdueRows
    : tab === 'due-soon'
      ? dueSoonRows
      : tab === 'unpaid'
        ? unpaidRows
        : paidRows
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize)
  const firstItem = rows.length ? (safePage - 1) * pageSize + 1 : 0
  const lastItem = Math.min(safePage * pageSize, rows.length)
  const currentMonthName = now.toLocaleDateString('en-PH', { month: 'long' })
  const overdueBands = useMemo(() => {
    const bands: { label: AgingBand; total: number; count: number }[] = [
      { label: '1–7 days', total: 0, count: 0 },
      { label: '8–30 days', total: 0, count: 0 },
      { label: '30+ days', total: 0, count: 0 },
    ]
    for (const row of overdueRows) {
      const band = bands.find((item) => item.label === agingBand(row.summary.daysOverdue))
      if (band) {
        band.total += row.summary.balance
        band.count += 1
      }
    }
    return bands
  }, [overdueRows])

  function chooseTab(nextTab: BillingTab) {
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tab', nextTab)
    setSearchParams(nextParams)
    setPagination({ tab: nextTab, page: 1 })
  }

  function exportRows() {
    const headings = ['subscriber', 'plan (Mbps)', 'due date', 'days overdue', 'aging', 'unpaid months', 'balance', 'status']
    const csvRows = rows.map(({ subscriber, summary, currentDueDate }) => [
      subscriber.name,
      subscriber.plan_speed_mbps === null ? '' : String(subscriber.plan_speed_mbps),
      formatDate(summary.oldestUnpaidDueDate ?? currentDueDate),
      String(summary.daysOverdue),
      summary.billingStatus === 'overdue' ? agingBand(summary.daysOverdue) : '',
      String(summary.unpaidCount),
      String(summary.balance),
      summary.billingStatus,
    ])
    const csv = [headings, ...csvRows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `konekta-billing-${tab}-${localDateStamp(now)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function savePayment(values: RecordPaymentValues): Promise<string | null> {
    if (!userId) return 'You must be signed in to record a payment.'
    const { error } = await supabase.from('payments').insert({
      subscriber_id: values.subscriber_id,
      amount: values.amount,
      paid_on: values.paid_on,
      period_month: values.period_month,
      method: values.method,
      reference_no: values.reference_no || null,
      notes: values.notes || null,
    })
    return error?.message ?? null
  }

  async function refreshAfterPayment() {
    setLoading(true)
    try {
      const records = await fetchRecords()
      setSubscribers(records.subscribers)
      setPayments(records.payments)
      setLoadError('')
      setToast({ message: 'Payment recorded', variant: 'success' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to refresh billing.'
      setLoadError(`Payment recorded, but billing could not be refreshed: ${message}`)
      setToast({ message: 'Payment recorded, but billing could not be refreshed.', variant: 'error' })
    } finally {
      setLoading(false)
    }
  }

  function retryLoad() {
    setLoading(true)
    setLoadError('')
    setRetry((current) => current + 1)
  }

  const tabCounts: { id: BillingTab; label: string; count: number }[] = [
    { id: 'overdue', label: 'Overdue', count: overdueRows.length },
    { id: 'due-soon', label: 'Due soon', count: dueSoonRows.length },
    { id: 'unpaid', label: 'Unpaid', count: unpaidRows.length },
    { id: 'paid', label: 'Paid', count: paidRows.length },
  ]

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[23px] font-semibold tracking-tight text-ink">Billing</h1>
          <p className="mt-1 text-xs text-secondary">Overdue and due soon in {currentMonthName}</p>
        </div>
        <button
          className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary"
          onClick={exportRows}
          type="button"
        >
          <Download aria-hidden="true" size={14} /> Export
        </button>
      </header>

      <section aria-label="Overdue balance by age" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {overdueBands.map((band, index) => (
          <article className="rounded-lg border border-line bg-surface px-3.5 py-3" key={band.label}>
            <h2 className="text-[10px] font-medium text-secondary">{band.label} overdue</h2>
            <p className={`mt-1 text-[19px] font-semibold tracking-tight ${index === 0 ? 'text-warning' : 'text-danger'}`}>
              {money.format(band.total)}
            </p>
            <p className="mt-0.5 text-[9px] text-muted">
              {band.count} {band.count === 1 ? 'subscriber' : 'subscribers'}
            </p>
          </article>
        ))}
      </section>

      <section aria-label="Billing records" className="overflow-hidden rounded-lg border border-line bg-surface">
        <nav aria-label="Billing status tabs" className="flex overflow-x-auto border-b border-line px-2.5" role="tablist">
          {tabCounts.map((item) => (
            <button
              aria-selected={tab === item.id}
              className={`relative h-[40px] shrink-0 px-2.5 text-[10px] font-medium ${tab === item.id ? 'text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-primary' : 'text-secondary hover:text-ink'}`}
              key={item.id}
              onClick={() => chooseTab(item.id)}
              role="tab"
              type="button"
            >
              {item.label} ({item.count})
            </button>
          ))}
        </nav>

        {loading ? (
          <BillingTable loading onRecordPayment={setPaymentSubscriber} rows={[]} tab={tab} />
        ) : loadError ? (
          <BillingLoadError error={loadError} onRetry={retryLoad} />
        ) : rows.length === 0 ? (
          <BillingEmptyState
            description={tab === 'overdue' ? 'Everyone is paid up.' : undefined}
            title={tab === 'overdue'
              ? 'No overdue accounts'
              : tab === 'due-soon'
                ? 'Nothing due soon'
                : tab === 'unpaid'
                  ? 'No unpaid subscribers'
                  : 'No paid subscribers yet'}
          />
        ) : (
          <>
            <BillingTable
              loading={false}
              onRecordPayment={setPaymentSubscriber}
              rows={visibleRows}
              tab={tab}
            />
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5 text-[9px] text-secondary">
              <span>Showing {firstItem}–{lastItem} of {rows.length}</span>
              {totalPages > 1 && (
                <nav aria-label="Billing list pages" className="flex items-center gap-1">
                  <button
                    aria-label="Previous page"
                    className="grid size-7 place-items-center rounded-md border border-line bg-surface text-secondary hover:border-primary hover:text-primary disabled:opacity-40"
                    disabled={safePage <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    type="button"
                  >
                    <ChevronLeft aria-hidden="true" size={15} />
                  </button>
                  {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                    <button
                      aria-current={pageNumber === safePage ? 'page' : undefined}
                      className={`grid size-7 place-items-center rounded-md border text-[10px] ${pageNumber === safePage ? 'border-primary bg-primary-tint text-primary' : 'border-line bg-surface text-secondary hover:border-primary hover:text-primary'}`}
                      key={pageNumber}
                      onClick={() => setPage(pageNumber)}
                      type="button"
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button
                    aria-label="Next page"
                    className="grid size-7 place-items-center rounded-md border border-line bg-surface text-secondary hover:border-primary hover:text-primary disabled:opacity-40"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                    type="button"
                  >
                    <ChevronRight aria-hidden="true" size={15} />
                  </button>
                </nav>
              )}
            </footer>
          </>
        )}
      </section>

      {paymentSubscriber && (
        <RecordPaymentDialog
          defaultPeriodMonth={rowById.get(paymentSubscriber.id)?.summary.unpaidMonths[0]?.slice(0, 7)}
          onClose={() => setPaymentSubscriber(null)}
          onSave={savePayment}
          onSaved={refreshAfterPayment}
          payments={payments}
          selectedSubscriber={paymentSubscriber}
          subscribers={eligibleSubscribers}
        />
      )}
      {toast && (
        <div className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2.5rem))]">
          <Toast message={toast.message} variant={toast.variant} />
        </div>
      )}
    </div>
  )
}
