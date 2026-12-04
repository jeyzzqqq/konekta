import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowLeft,
  Check,
  CreditCard,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import RecordPaymentDialog from '../components/RecordPaymentDialog.tsx'
import type { RecordPaymentValues } from '../components/RecordPaymentDialog.tsx'
import SubscriberDeleteDialog from '../components/subscribers/SubscriberDeleteDialog.tsx'
import SubscriberDeviceList from '../components/subscribers/SubscriberDeviceList.tsx'
import PaymentHistoryTable from '../components/subscribers/PaymentHistoryTable.tsx'
import Toast from '../components/Toast.tsx'
import {
  SubscriberDetailsError,
  SubscriberDetailsSkeleton,
  SubscriberNotFound,
} from '../components/subscribers/SubscriberDetailsStates.tsx'
import SubscriberFormDialog from '../components/subscribers/SubscriberFormDialog.tsx'
import type { SubscriberFormValues } from '../components/subscribers/SubscriberFormDialog.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import {
  getBalance,
  getDueDay,
  getSubscriberPaymentStatus,
  getUnpaidMonthsCount,
} from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import { deleteSubscriberRecords } from '../lib/subscriberRecords.ts'
import type { Device, Payment, Subscriber } from '../types/database.ts'

const subscriberFields = 'id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at'
const paymentFields = 'id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at'
const deviceFields = 'id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at'

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

type DetailsTab = 'overview' | 'devices' | 'payments' | 'activity'

function formatDate(value: string | null, options: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}): string {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-PH', options)
}

function monthLabel(value: string): string {
  return formatDate(value, { month: 'long', year: 'numeric' })
}

function ordinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'S'
}

function statusStyle(status: Subscriber['status']): string {
  if (status === 'active') return 'bg-success-bg text-success'
  return 'bg-page text-secondary'
}

function paymentStyle(status: ReturnType<typeof getSubscriberPaymentStatus>): string {
  if (status === 'paid') return 'bg-success-bg text-success'
  if (status === 'due soon') return 'bg-warning-bg text-warning'
  if (status === 'overdue') return 'bg-danger-bg text-danger'
  return 'bg-page text-secondary'
}

function paymentLabel(status: ReturnType<typeof getSubscriberPaymentStatus>): string {
  return status === 'ended' ? '—' : status === 'due soon'
    ? 'Due soon'
    : status.charAt(0).toUpperCase() + status.slice(1)
}

function StatusBadge({ status }: { status: Subscriber['status'] }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1)
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[9px] font-medium ${statusStyle(status)}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  )
}

function PaymentBadge({ status }: { status: ReturnType<typeof getSubscriberPaymentStatus> }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[9px] font-medium ${paymentStyle(status)}`}>
      {status !== 'ended' && <span className="size-1.5 rounded-full bg-current" />}
      {paymentLabel(status)}
    </span>
  )
}

function StatCard({
  label,
  value,
  detail,
  valueClass = 'text-ink',
}: {
  label: string
  value: ReactNode
  detail: ReactNode
  valueClass?: string
}) {
  return (
    <article className="min-w-0 rounded-[10px] border border-line bg-surface p-3.5">
      <h2 className="text-[10px] font-medium text-secondary">{label}</h2>
      <div className={`mt-2 text-xl font-semibold tracking-tight ${valueClass}`}>{value}</div>
      <div className="mt-1 text-[9px] text-muted">{detail}</div>
    </article>
  )
}

function SubscriberInfo({ subscriber, onEdit }: { subscriber: Subscriber; onEdit: () => void }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: 'Contact no.', value: subscriber.contact || '—' },
    { label: 'Address', value: subscriber.address || '—' },
    {
      label: 'Plan',
      value: subscriber.plan_speed_mbps === null ? '—' : `${subscriber.plan_speed_mbps} Mbps`,
    },
    { label: 'Monthly rate', value: money.format(subscriber.monthly_fee) },
    { label: 'Due day', value: `${ordinal(getDueDay(subscriber))} of the month` },
    { label: 'Start date', value: formatDate(subscriber.start_date) },
    { label: 'Status', value: <StatusBadge status={subscriber.status} /> },
  ]
  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <header className="flex items-center justify-between border-b border-line px-3.5 py-3">
        <h2 className="text-xs font-semibold text-ink">Subscriber info</h2>
        <button className="text-[10px] font-medium text-primary hover:text-primary-hover" onClick={onEdit} type="button">
          Edit
        </button>
      </header>
      <dl className="space-y-3 px-3.5 py-3.5">
        {rows.map((row) => (
          <div className="flex items-center justify-between gap-3 text-[10px]" key={row.label}>
            <dt className="shrink-0 text-muted">{row.label}</dt>
            <dd className="min-w-0 truncate text-right font-medium text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function PaymentHistoryCard({
  payments,
  onRecordPayment,
  onPrint,
}: {
  payments: Payment[]
  onRecordPayment: () => void
  onPrint: (payment: Payment) => void
}) {
  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-3">
        <h2 className="text-xs font-semibold text-ink">Payment history</h2>
        <button
          className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:text-primary-hover"
          onClick={onRecordPayment}
          type="button"
        >
          <Plus aria-hidden="true" size={13} /> Record payment
        </button>
      </header>
      <PaymentHistoryTable onPrint={onPrint} payments={payments} />
    </section>
  )
}

type ActivityItem = {
  id: string
  title: string
  date: string
}

function ActivityTimeline({
  subscriber,
  payments,
  devices,
}: {
  subscriber: Subscriber
  payments: Payment[]
  devices: Device[]
}) {
  const activity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [{
      id: `subscriber-${subscriber.id}`,
      title: 'Subscriber added',
      date: subscriber.created_at,
    }]
    payments.forEach((payment) => {
      items.push({
        id: `payment-${payment.id}`,
        title: `Payment of ${money.format(payment.amount)} recorded for ${monthLabel(payment.period_month)}`,
        date: payment.paid_on,
      })
    })
    devices.forEach((device) => {
      items.push({
        id: `device-${device.id}`,
        title: `Device added: ${device.device_name}`,
        date: device.created_at,
      })
    })
    return items
      .sort((left, right) => right.date.localeCompare(left.date))
      .slice(0, 20)
  }, [subscriber, payments, devices])

  return activity.length ? (
    <ol className="space-y-4 px-3.5 py-4">
      {activity.map((item, index) => (
        <li className="relative flex gap-3" key={item.id}>
          <span className="relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary-tint text-primary">
            {index === 0 ? <Check aria-hidden="true" size={12} /> : <span className="size-1.5 rounded-full bg-current" />}
            {index < activity.length - 1 && <span className="absolute left-1/2 top-6 h-5 w-px -translate-x-1/2 bg-line" />}
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <strong className="text-[10px] font-medium text-ink">{item.title}</strong>
            <small className="text-[9px] text-muted">{formatDate(item.date)}</small>
          </span>
        </li>
      ))}
    </ol>
  ) : (
    <p className="px-3.5 py-5 text-[10px] text-muted">No activity yet</p>
  )
}

export default function SubscriberDetails() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const activeTab: DetailsTab = requestedTab === 'devices' || requestedTab === 'payments' || requestedTab === 'activity'
    ? requestedTab
    : 'overview'
  const [subscriber, setSubscriber] = useState<Subscriber | null>(null)
  const [payments, setPayments] = useState<Payment[]>([])
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [actionError, setActionError] = useState('')
  const [retryNumber, setRetryNumber] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [paymentToast, setPaymentToast] = useState(false)
  const [now] = useState(() => new Date())

  const fetchDetails = useCallback(async () => {
    if (!userId || !id) throw new Error('You must be signed in to view this subscriber.')
    const [subscriberResult, paymentResult, deviceResult] = await Promise.all([
      supabase.from('subscribers').select(subscriberFields).eq('id', id).eq('user_id', userId).maybeSingle(),
      supabase.from('payments').select(paymentFields).eq('subscriber_id', id).eq('user_id', userId),
      supabase.from('devices').select(deviceFields).eq('subscriber_id', id).eq('user_id', userId),
    ])
    const failures = [subscriberResult.error, paymentResult.error, deviceResult.error]
      .filter((failure) => failure !== null)
    if (failures.length) throw new Error(failures.map((failure) => failure.message).join(' · '))
    return {
      subscriber: subscriberResult.data,
      payments: paymentResult.data ?? [],
      devices: deviceResult.data ?? [],
    }
  }, [id, userId])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await fetchDetails()
        if (!active) return
        setSubscriber(result.subscriber)
        setPayments(result.payments)
        setDevices(result.devices)
        setLoadError(false)
        setActionError('')
      } catch {
        if (active) setLoadError(true)
      } finally {
        if (active) setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [fetchDetails, retryNumber])

  const paymentStatus = subscriber
    ? getSubscriberPaymentStatus(subscriber, payments, now)
    : 'upcoming'
  const lastPaid = payments
    .map((payment) => payment.paid_on.slice(0, 10))
    .sort()
    .at(-1) ?? null
  const balance = subscriber ? Math.max(0, getBalance(
    subscriber,
    payments,
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
  )) : 0
  const unpaidMonths = subscriber ? getUnpaidMonthsCount(subscriber, payments, now) : 0
  const subtitleParts = subscriber ? [
    subscriber.contact,
    subscriber.address,
    subscriber.start_date ? `Subscriber since ${formatDate(subscriber.start_date)}` : '',
  ].filter((part): part is string => Boolean(part?.trim())) : []

  async function saveSubscriber(values: SubscriberFormValues): Promise<string | null> {
    if (!subscriber || !userId) return 'Subscriber could not be found.'
    const { data, error: saveError } = await supabase
      .from('subscribers')
      .update({
        name: values.name,
        contact: values.contact || null,
        plan_speed_mbps: values.plan_speed_mbps,
        monthly_fee: values.monthly_fee,
        due_day: values.due_day,
        status: values.status,
      })
      .eq('id', subscriber.id)
      .eq('user_id', userId)
      .select(subscriberFields)
      .single()
    if (saveError) return saveError.message
    setSubscriber(data)
    return null
  }

  async function savePayment(values: RecordPaymentValues): Promise<string | null> {
    const { data, error: saveError } = await supabase.from('payments').insert({
      subscriber_id: values.subscriber_id,
      amount: values.amount,
      paid_on: values.paid_on,
      period_month: values.period_month,
      method: values.method,
      reference_no: values.reference_no || null,
      notes: values.notes || null,
    }).select(paymentFields).single()
    if (saveError) return saveError.message
    setPayments((current) => [data, ...current])
    return null
  }

  async function setSubscriberStatus(status: Subscriber['status']): Promise<string | null> {
    if (!subscriber || !userId) return 'Subscriber could not be found.'
    const { data, error: updateError } = await supabase
      .from('subscribers')
      .update({ status })
      .eq('id', subscriber.id)
      .eq('user_id', userId)
      .select(subscriberFields)
      .single()
    if (updateError) return updateError.message
    setSubscriber(data)
    return null
  }

  async function disconnectSubscriber() {
    if (!subscriber) return
    setDisconnecting(true)
    setActionError('')
    try {
      const result = await setSubscriberStatus('ended')
      if (result) setActionError(result)
      else setDisconnectOpen(false)
    } catch (disconnectError: unknown) {
      setActionError(disconnectError instanceof Error ? disconnectError.message : 'Unable to disconnect subscriber.')
    } finally {
      setDisconnecting(false)
    }
  }

  async function deleteSubscriber(): Promise<string | null> {
    if (!subscriber || !userId) return 'Subscriber could not be found.'
    const result = await deleteSubscriberRecords(subscriber.id, userId)
    if (result) return result
    navigate('/subscribers', { state: { toastMessage: `${subscriber.name} deleted` } })
    return null
  }

  function selectTab(tab: DetailsTab) {
    const next = new URLSearchParams(searchParams)
    next.set('tab', tab)
    setSearchParams(next)
  }

  function retry() {
    setLoading(true)
    setLoadError(false)
    setRetryNumber((current) => current + 1)
  }

  return (
    <div className="flex flex-col gap-4">
      <Link className="inline-flex w-fit items-center gap-1.5 text-[11px] font-medium text-secondary hover:text-primary" to="/subscribers">
        <ArrowLeft aria-hidden="true" size={14} /> Subscribers
      </Link>

      {loading ? (
        <SubscriberDetailsSkeleton />
      ) : loadError ? (
        <SubscriberDetailsError onRetry={retry} />
      ) : !subscriber ? (
        <SubscriberNotFound />
      ) : (
        <>
          {actionError && !disconnectOpen && (
            <div className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2.5 text-xs text-danger" role="alert">
              {actionError}
            </div>
          )}

          <section className="flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-surface p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint-strong text-[11px] font-semibold text-primary">
              {initials(subscriber.name)}
            </span>
            <div className="min-w-[180px] flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-ink">{subscriber.name}</h1>
                <StatusBadge status={subscriber.status} />
                <PaymentBadge status={paymentStatus} />
              </div>
              <p className="mt-1 text-[9px] text-muted">{subtitleParts.join(' · ') || '—'}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                className="subscriber-primary-button"
                onClick={() => setPaymentOpen(true)}
                type="button"
              >
                <CreditCard aria-hidden="true" size={14} /> Record payment
              </button>
              <button className="subscriber-secondary-button" onClick={() => setFormOpen(true)} type="button">
                <Pencil aria-hidden="true" size={13} /> Edit
              </button>
              <button
                className="subscriber-secondary-button"
                onClick={() => {
                  setActionError('')
                  const status = subscriber.status === 'ended' || subscriber.status === 'suspended'
                    ? 'active'
                    : 'suspended'
                  void setSubscriberStatus(status).then((result) => {
                    if (result) setActionError(result)
                  }).catch((statusError: unknown) => {
                    setActionError(statusError instanceof Error ? statusError.message : 'Unable to update subscriber status.')
                  })
                }}
                type="button"
              >
                <UserRound aria-hidden="true" size={13} />
                {subscriber.status === 'active' ? 'Suspend' : 'Reactivate'}
              </button>
              {subscriber.status !== 'ended' && (
                <button
                  className="subscriber-secondary-button border-danger/30 text-danger hover:bg-danger-bg"
                  onClick={() => {
                    setActionError('')
                    setDisconnectOpen(true)
                  }}
                  type="button"
                >
                  <X aria-hidden="true" size={13} /> Disconnect
                </button>
              )}
              <button
                className="subscriber-secondary-button border-danger/30 text-danger hover:bg-danger-bg"
                onClick={() => setDeleteOpen(true)}
                type="button"
              >
                <Trash2 aria-hidden="true" size={13} /> Delete
              </button>
            </div>
          </section>

          <nav aria-label="Subscriber details" className="flex gap-5 overflow-x-auto border-b border-line">
            {([
              ['overview', 'Overview'],
              ['devices', `Devices (${devices.length})`],
              ['payments', 'Payments'],
              ['activity', 'Notes & activity'],
            ] as const).map(([tab, label]) => (
              <button
                aria-current={activeTab === tab ? 'page' : undefined}
                className={`-mb-px shrink-0 border-b-2 px-0.5 pb-2.5 text-[10px] font-medium ${
                  activeTab === tab ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-ink'
                }`}
                key={tab}
                onClick={() => selectTab(tab)}
                type="button"
              >
                {label}
              </button>
            ))}
          </nav>

          {activeTab === 'overview' && (
            <div className="flex flex-col gap-4">
              <section aria-label="Subscriber summary" className="grid gap-3 md:grid-cols-3">
                <StatCard
                  detail={balance > 0 ? `${unpaidMonths} ${unpaidMonths === 1 ? 'month' : 'months'} unpaid` : 'No balance'}
                  label="Balance due"
                  value={money.format(balance)}
                  valueClass={balance > 0 ? 'text-danger' : 'text-ink'}
                />
                <StatCard
                  detail={lastPaid ? `Last paid ${formatDate(lastPaid)}` : 'No payments yet'}
                  label="Payment status"
                  value={<PaymentBadge status={paymentStatus} />}
                />
                <StatCard
                  detail={`${subscriber.plan_speed_mbps === null ? '' : `${subscriber.plan_speed_mbps} Mbps · `}due every ${ordinal(getDueDay(subscriber))}`}
                  label="Monthly rate"
                  value={money.format(subscriber.monthly_fee)}
                />
              </section>

              <div className="grid items-start gap-4 lg:grid-cols-2">
                <SubscriberInfo onEdit={() => setFormOpen(true)} subscriber={subscriber} />
                <SubscriberDeviceList devices={devices} subscriberId={subscriber.id} />
              </div>
              <PaymentHistoryCard
                onPrint={(payment) => navigate(`/payments/${payment.id}/receipt`)}
                onRecordPayment={() => setPaymentOpen(true)}
                payments={payments}
              />
            </div>
          )}

          {activeTab === 'devices' && (
            <SubscriberDeviceList devices={devices} subscriberId={subscriber.id} />
          )}
          {activeTab === 'payments' && (
            <PaymentHistoryCard
              onPrint={(payment) => navigate(`/payments/${payment.id}/receipt`)}
              onRecordPayment={() => setPaymentOpen(true)}
              payments={payments}
            />
          )}
          {activeTab === 'activity' && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
                <header className="flex items-center justify-between border-b border-line px-3.5 py-3">
                  <h2 className="text-xs font-semibold text-ink">Notes</h2>
                  <button className="text-[10px] font-medium text-primary hover:text-primary-hover" onClick={() => setFormOpen(true)} type="button">
                    Edit
                  </button>
                </header>
                <p className="whitespace-pre-wrap px-3.5 py-4 text-[10px] leading-relaxed text-secondary">
                  {subscriber.notes?.trim() || 'No notes yet'}
                </p>
              </section>
              <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
                <header className="border-b border-line px-3.5 py-3">
                  <h2 className="text-xs font-semibold text-ink">Activity</h2>
                </header>
                <ActivityTimeline devices={devices} payments={payments} subscriber={subscriber} />
              </section>
            </div>
          )}
        </>
      )}

      {subscriber && formOpen && (
        <SubscriberFormDialog
          onClose={() => setFormOpen(false)}
          onSave={saveSubscriber}
          subscriber={subscriber}
        />
      )}
      {subscriber && paymentOpen && (
        <RecordPaymentDialog
          onClose={() => setPaymentOpen(false)}
          onSave={savePayment}
          onSaved={async () => {
            try {
              const result = await fetchDetails()
              setSubscriber(result.subscriber)
              setPayments(result.payments)
              setDevices(result.devices)
            } catch (refreshError: unknown) {
              setActionError(refreshError instanceof Error
                ? `Payment recorded, but the subscriber could not be refreshed: ${refreshError.message}`
                : 'Payment recorded, but the subscriber could not be refreshed.')
            }
            setPaymentToast(true)
            window.setTimeout(() => setPaymentToast(false), 5000)
          }}
          payments={payments}
          selectedSubscriber={subscriber}
          subscribers={[subscriber]}
        />
      )}
      {paymentToast && <div className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2.5rem))]"><Toast message="Payment recorded" variant="success" /></div>}
      {subscriber && deleteOpen && (
        <SubscriberDeleteDialog
          onClose={() => setDeleteOpen(false)}
          onDelete={deleteSubscriber}
          subscriber={subscriber}
        />
      )}
      {subscriber && disconnectOpen && (
        <div className="subscriber-modal-backdrop">
          <section
            aria-labelledby="disconnect-subscriber-title"
            aria-modal="true"
            className="subscriber-dialog"
            role="alertdialog"
          >
            <header className="subscriber-dialog-header">
              <div>
                <h2 id="disconnect-subscriber-title">Disconnect {subscriber.name}?</h2>
                <p>Their status will be set to Ended. Their payment history and devices are kept.</p>
              </div>
              <button
                aria-label="Close dialog"
                className="subscriber-icon-button"
                disabled={disconnecting}
                onClick={() => setDisconnectOpen(false)}
                type="button"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </header>
            {actionError && <p className="subscriber-form-error" role="alert">{actionError}</p>}
            <footer className="subscriber-dialog-actions">
              <button
                className="subscriber-secondary-button"
                disabled={disconnecting}
                onClick={() => setDisconnectOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="subscriber-danger-button"
                disabled={disconnecting}
                onClick={() => void disconnectSubscriber()}
                type="button"
              >
                {disconnecting ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
