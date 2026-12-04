import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Plus,
  Router,
  Users,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import RecordPaymentDialog from '../components/RecordPaymentDialog.tsx'
import type { RecordPaymentValues } from '../components/RecordPaymentDialog.tsx'
import Toast from '../components/Toast.tsx'
import { useDashboardData } from '../hooks/useDashboardData.ts'
import { getBalance, getDueDay, hasPaymentForMonth, isDueSoon, isOverdue } from '../lib/billing.ts'
import { formatPaymentMethod } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Device, Payment, Subscriber } from '../types/database.ts'

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

const MAX_DEVICES_PER_SUBSCRIBER = 5

type DashboardAlert = {
  id: string
  kind: 'danger' | 'warning'
  message: string
  date: string | null
}

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'S'
}

function ordinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function dateFromString(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function relativeDate(value: string | null): string {
  const date = dateFromString(value)
  if (!date) return '—'
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - date.getTime()) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

function buildAlerts(data: { subscribers: Subscriber[]; devices: Device[]; payments: Payment[] }, now: Date): DashboardAlert[] {
  const alerts: DashboardAlert[] = []
  const currentMonthNumber = now.getFullYear() * 12 + now.getMonth()
  const subscriberById = new Map(data.subscribers.map((subscriber) => [subscriber.id, subscriber]))
  const paymentsBySubscriber = new Map<string, Payment[]>()
  const paymentsByPeriod = new Map<string, Payment[]>()

  for (const payment of data.payments) {
    const subscriberPayments = paymentsBySubscriber.get(payment.subscriber_id) ?? []
    subscriberPayments.push(payment)
    paymentsBySubscriber.set(payment.subscriber_id, subscriberPayments)
    const groupKey = `${payment.subscriber_id}:${payment.period_month}`
    const periodPayments = paymentsByPeriod.get(groupKey) ?? []
    periodPayments.push(payment)
    paymentsByPeriod.set(groupKey, periodPayments)
  }

  for (const subscriber of data.subscribers.filter((item) => item.status === 'active')) {
    const payments = paymentsBySubscriber.get(subscriber.id) ?? []
    const latestPeriod = payments
      .map((payment) => payment.period_month.slice(0, 7))
      .sort()
      .at(-1)
    const baseline = latestPeriod ?? subscriber.start_date.slice(0, 7)
    const [year, month] = baseline.split('-').map(Number)
    const monthsSincePayment = currentMonthNumber - (year * 12 + month - 1)
    if (monthsSincePayment >= 2) {
      alerts.push({
        id: `no-payment-${subscriber.id}`,
        kind: 'danger',
        message: `${subscriber.name} has no payment for 2 or more months`,
        date: payments.sort((left, right) => right.paid_on.localeCompare(left.paid_on))[0]?.paid_on ?? subscriber.start_date,
      })
    }
  }

  for (const [groupKey, payments] of paymentsByPeriod) {
    if (payments.length > 1) {
      const subscriber = subscriberById.get(payments[0].subscriber_id)
      alerts.push({
        id: `duplicate-${groupKey}`,
        kind: 'warning',
        message: `Possible duplicate payment: ${subscriber?.name ?? 'Subscriber'} (${new Date(`${payments[0].period_month}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })})`,
        date: payments.map((payment) => payment.paid_on).sort().at(-1) ?? null,
      })
    }
  }

  const deviceCounts = new Map<string, Device[]>()
  for (const device of data.devices) {
    if (device.owner_type === 'unknown') {
      alerts.push({
        id: `unknown-device-${device.id}`,
        kind: 'warning',
        message: `Unknown device: ${device.device_name || device.mac_address}`,
        date: device.first_seen ?? device.created_at,
      })
    }
    if (device.owner_type === 'subscriber' && device.subscriber_id) {
      const subscriberDevices = deviceCounts.get(device.subscriber_id) ?? []
      subscriberDevices.push(device)
      deviceCounts.set(device.subscriber_id, subscriberDevices)
    }
  }

  for (const [subscriberId, devices] of deviceCounts) {
    if (devices.length > MAX_DEVICES_PER_SUBSCRIBER) {
      const subscriber = subscriberById.get(subscriberId)
      alerts.push({
        id: `device-limit-${subscriberId}`,
        kind: 'warning',
        message: `${subscriber?.name ?? 'Subscriber'} has ${devices.length} devices connected`,
        date: devices.map((device) => device.created_at).sort().at(-1) ?? null,
      })
    }
  }

  return alerts.sort((left, right) => (right.date ?? '').localeCompare(left.date ?? ''))
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { data, loading, error, refresh } = useDashboardData()
  const [showGettingStarted, setShowGettingStarted] = useState(
    () => sessionStorage.getItem('konekta-getting-started-dismissed') !== 'true',
  )
  const [paymentSubscriber, setPaymentSubscriber] = useState<Subscriber | null | undefined>(undefined)
  const [paymentToast, setPaymentToast] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey(new Date()))
  const now = new Date()
  const currentMonth = selectedMonth
  const monthTitle = new Date(`${currentMonth}-01T00:00:00`).toLocaleDateString('en-PH', {
    month: 'long',
    year: 'numeric',
  })
  const activeSubscribers = data.subscribers.filter((subscriber) => subscriber.status === 'active')
  const paidCount = activeSubscribers.filter((subscriber) =>
    hasPaymentForMonth(subscriber.id, data.payments, currentMonth),
  ).length
  const attentionCandidates = activeSubscribers.map((subscriber) => ({
    subscriber,
    balance: getBalance(subscriber, data.payments, currentMonth),
  }))
  const overdueRows = attentionCandidates.filter(({ subscriber, balance }) =>
    isOverdue(subscriber, balance, currentMonth, now),
  )
  const dueSoonRows = attentionCandidates.filter(({ subscriber, balance }) =>
    !isOverdue(subscriber, balance, currentMonth, now) && isDueSoon(subscriber, balance, currentMonth, now),
  )
  const unpaidTotal = overdueRows.reduce((total, row) => total + row.balance, 0)
  const incomePayments = data.payments.filter((payment) => payment.paid_on.slice(0, 7) === currentMonth)
  const incomeThisMonth = incomePayments.reduce((total, payment) => total + payment.amount, 0)
  const devicesHomeCount = data.devices.filter((device) => device.owner_type === 'personal').length
  const devicesSubscriberCount = data.devices.filter((device) => device.owner_type === 'subscriber').length
  const hasAnyData = data.subscribers.length > 0 || data.devices.length > 0 || data.payments.length > 0
  const collectionRate = activeSubscribers.length
    ? Math.round((paidCount / activeSubscribers.length) * 100)
    : null
  const monthStart = new Date(`${currentMonth}-01T00:00:00`)
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(monthStart.getFullYear(), monthStart.getMonth() - 11 + index, 1)
    const key = monthKey(date)
    const income = data.payments
      .filter((payment) => payment.paid_on.slice(0, 7) === key)
      .reduce((total, payment) => total + payment.amount, 0)
    return { key, label: date.toLocaleDateString('en-PH', { month: 'short' }), income, current: key === currentMonth }
  })
  const maxIncome = Math.max(...months.map((month) => month.income), 1)
  const maxBarHeight = 104
  const hasMonthlyIncome = months.some((month) => month.income > 0)
  const attentionRows = [...overdueRows, ...dueSoonRows].slice(0, 5)
  const latestPayments = [...data.payments]
    .sort((left, right) => right.paid_on.localeCompare(left.paid_on))
    .slice(0, 5)
  const previousMonthIncome = months.at(-2)?.income ?? 0
  const incomeChange = previousMonthIncome
    ? Math.round(((incomeThisMonth - previousMonthIncome) / previousMonthIncome) * 100)
    : null

  async function savePayment(values: RecordPaymentValues): Promise<string | null> {
    const { error: saveError } = await supabase.from('payments').insert({
      subscriber_id: values.subscriber_id,
      amount: values.amount,
      paid_on: values.paid_on,
      period_month: values.period_month,
      method: values.method,
      reference_no: values.reference_no || null,
      notes: values.notes || null,
    })
    if (saveError) return saveError.message
    return null
  }
  const newSubscriberCount = activeSubscribers.filter((subscriber) => subscriber.start_date.slice(0, 7) === currentMonth).length
  const alerts = buildAlerts(data, now)
  const selectableMonths = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1)
    return { value: monthKey(date), label: date.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) }
  })

  function dismissGettingStarted() {
    setShowGettingStarted(false)
    sessionStorage.setItem('konekta-getting-started-dismissed', 'true')
  }

  return (
    <div className="dashboard-page">
      {error && (
        <div className="data-error" role="alert">
          <AlertTriangle aria-hidden="true" size={17} />
          <span>Some dashboard data could not be loaded: {error}</span>
        </div>
      )}

      {!loading && !error && !hasAnyData && showGettingStarted && (
        <section className="getting-started-card">
          <button aria-label="Dismiss getting started" className="dismiss-button" onClick={dismissGettingStarted} type="button">
            <X aria-hidden="true" size={16} />
          </button>
          <div>
            <h2>Get started with Konekta</h2>
            <p>Add your business details to see your subscriber and payment overview here.</p>
          </div>
          <div className="getting-started-steps">
            <button onClick={() => navigate('/subscribers')} type="button"><span>1</span>Add a subscriber</button>
            <button onClick={() => navigate('/devices')} type="button"><span>2</span>Add a device</button>
            <button onClick={() => setPaymentSubscriber(null)} type="button"><span>3</span>Record a payment</button>
          </div>
        </section>
      )}

      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Here's your Konekta overview for {monthTitle}.</p>
        </div>
        <div className="heading-actions">
          <label className="month-picker">
            <CalendarDays aria-hidden="true" size={15} />
            <select aria-label="Select dashboard month" onChange={(event) => setSelectedMonth(event.target.value)} value={currentMonth}>
              {selectableMonths.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
            </select>
          </label>
          <button className="primary-button" onClick={() => setPaymentSubscriber(null)} type="button">
            <Plus aria-hidden="true" size={16} /> Record payment
          </button>
        </div>
      </div>

      <section aria-label="Business summary" className="stats-grid">
        <StatCard
          caption={loading ? 'Loading…' : activeSubscribers.length ? `+${newSubscriberCount} this month` : 'No data yet'}
          icon={<Users size={16} />}
          iconTone="blue"
          label="Active subscribers"
          value={loading ? '—' : String(activeSubscribers.length)}
        />
        <StatCard
          caption={loading ? 'Loading…' : collectionRate === null ? 'No data yet' : `${collectionRate}% collected`}
          icon={<CheckCircle2 size={16} />}
          iconTone="green"
          label="Paid this month"
          value={loading ? '—' : String(paidCount)}
        />
        <StatCard
          caption={loading ? 'Loading…' : overdueRows.length ? `${money.format(unpaidTotal)} unpaid` : 'No data yet'}
          icon={<AlertTriangle size={16} />}
          iconTone="red"
          label="Overdue"
          value={loading ? '—' : String(overdueRows.length)}
        />
        <StatCard
          caption={loading ? 'Loading…' : incomeChange === null ? 'No data yet' : `${incomeChange >= 0 ? '+' : ''}${incomeChange}% vs prev. month`}
          icon={<DollarSign size={16} />}
          iconTone="cyan"
          label="Income this month"
          value={loading ? '—' : money.format(incomeThisMonth)}
        />
        <StatCard
          caption={loading ? 'Loading…' : data.devices.length ? `${devicesHomeCount} home · ${devicesSubscriberCount} subscribers` : 'No data yet'}
          icon={<Router size={16} />}
          iconTone="amber"
          label="Total devices"
          value={loading ? '—' : String(data.devices.length)}
        />
      </section>

      <section className="dashboard-row dashboard-row-top">
        <article className="panel income-panel">
          <PanelHeading title="Monthly income">
            <button className="text-link" type="button">Last 12 months</button>
          </PanelHeading>
          <div aria-label="Monthly income bar chart" className={`income-chart${!hasMonthlyIncome ? ' chart-empty' : ''}`}>
            {!hasMonthlyIncome && !loading && <p className="chart-empty-message">No income recorded yet</p>}
            <div className="chart-bars">
              {months.map((month) => (
                <div className="chart-column" key={month.key}>
                  <div className="chart-bar-wrap">
                    {month.current && month.income > 0 && <span className="current-income-label">{money.format(month.income)}</span>}
                    <span
                      className={`chart-bar${month.current && month.income ? ' chart-bar-current' : ''}${month.income ? '' : ' chart-bar-empty'}`}
                      style={{ height: `${month.income ? Math.max((month.income / maxIncome) * maxBarHeight, 5) : 6}px` }}
                    />
                  </div>
                  <span className="chart-month">{month.label}</span>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="panel collection-panel">
          <PanelHeading title="Collection status" />
          <div className="collection-total">
            <strong>{loading ? '—' : collectionRate === null ? '—' : `${collectionRate}%`}</strong>
            <span>collected this month</span>
          </div>
          <div aria-label={collectionRate === null ? 'No collection data' : `${collectionRate}% collected`} className="progress-track">
            {collectionRate !== null && (
              <>
                <span className="progress-paid" style={{ width: `${collectionRate}%` }} />
                <span className="progress-due" style={{ width: `${(dueSoonRows.length / Math.max(activeSubscribers.length, 1)) * 100}%` }} />
                <span className="progress-overdue" style={{ width: `${(overdueRows.length / Math.max(activeSubscribers.length, 1)) * 100}%` }} />
              </>
            )}
          </div>
          <div className="collection-legend">
            <LegendRow color="green" count={loading ? '—' : String(paidCount)} label="Paid" />
            <LegendRow color="amber" count={loading ? '—' : String(dueSoonRows.length)} label="Due soon" />
            <LegendRow color="red" count={loading ? '—' : String(overdueRows.length)} label="Overdue" />
          </div>
        </article>
      </section>

      <section className="dashboard-row dashboard-row-middle">
        <article className="panel attention-panel">
          <PanelHeading title="Needs attention">
            <button className="text-link" onClick={() => navigate('/billing')} type="button">View billing</button>
          </PanelHeading>
          {attentionRows.length ? (
            <div className="table-scroll">
              <table className="dashboard-table attention-table">
                <thead><tr><th>Subscriber</th><th>Plan</th><th>Due day</th><th>Balance</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {attentionRows.map(({ subscriber, balance }) => {
                    const overdue = isOverdue(subscriber, balance, currentMonth, now)
                    return (
                      <tr key={subscriber.id}>
                        <td><PersonCell name={subscriber.name} detail={subscriber.contact ?? undefined} /></td>
                        <td>{subscriber.plan_speed_mbps === null ? '—' : `${subscriber.plan_speed_mbps} Mbps`}</td>
                        <td>{ordinal(getDueDay(subscriber))}</td>
                        <td className="strong-cell">{money.format(balance)}</td>
                        <td><StatusBadge status={overdue ? 'Overdue' : 'Due soon'} /></td>
                        <td><button className="small-outline-button" onClick={() => setPaymentSubscriber(subscriber)} type="button">Record payment</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : loading ? <LoadingLine /> : (
            <EmptyState icon={<CheckCircle2 size={22} />} title="All caught up" text="Subscribers with overdue or upcoming payments will show here." />
          )}
        </article>

        <article className="panel alerts-panel">
          <PanelHeading title="Alerts">
            <button className="text-link" onClick={() => navigate('/alerts')} type="button">View all</button>
          </PanelHeading>
          {attentionRows.length ? (
            <ul className="alert-list">
              {alerts.slice(0, 3).map((alert) => {
                return (
                  <li key={alert.id}>
                    <span className={`alert-icon ${alert.kind === 'danger' ? 'alert-icon-danger' : 'alert-icon-warning'}`}>
                      <AlertTriangle aria-hidden="true" size={15} />
                    </span>
                    <span className="alert-copy">
                      <strong>{alert.message}</strong>
                      <small>{relativeDate(alert.date)}</small>
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : loading ? <LoadingLine /> : (
            <EmptyState icon={<BellIcon />} title="No alerts" text="You're all clear for now." compact />
          )}
        </article>
      </section>

      <section className="panel recent-panel">
        <PanelHeading title="Recent payments">
          <button className="text-link" onClick={() => navigate('/payments')} type="button">View all</button>
        </PanelHeading>
        {latestPayments.length ? (
          <div className="table-scroll">
            <table className="dashboard-table recent-table">
              <thead><tr><th>Subscriber</th><th>Amount</th><th>Month covered</th><th>Method</th><th>Date</th></tr></thead>
              <tbody>
                {latestPayments.map((payment, index) => {
                  const subscriber = data.subscribers.find((item) => item.id === payment.subscriber_id)
                  const name = subscriber?.name ?? 'Subscriber'
                  const period = new Date(`${payment.period_month.slice(0, 10)}T00:00:00`)
                  return (
                    <tr key={payment.id || `${name}-${index}`}>
                      <td><PersonCell name={name} /></td>
                      <td className="strong-cell">{money.format(payment.amount)}</td>
                      <td>{period.toLocaleDateString('en-PH', { month: 'long' })}</td>
                      <td><span className={`method-chip ${payment.method === 'gcash' || payment.method === 'maya' ? 'method-gcash' : ''}`}>{formatPaymentMethod(payment.method)}</span></td>
                      <td>{dateFromString(payment.paid_on)?.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : loading ? <LoadingLine /> : (
          <EmptyState
            action={<button className="primary-button" onClick={() => setPaymentSubscriber(null)} type="button"><Plus size={15} />Record your first payment</button>}
            icon={<CreditCard size={22} />}
            title="No payments yet"
            text="Your latest payments will appear here."
          />
        )}
      </section>
      {paymentSubscriber !== undefined && (
        <RecordPaymentDialog
          onClose={() => setPaymentSubscriber(undefined)}
          onSave={savePayment}
          onSaved={async () => {
            await refresh()
            setPaymentToast(true)
            window.setTimeout(() => setPaymentToast(false), 5000)
          }}
          payments={data.payments}
          selectedSubscriber={paymentSubscriber}
          subscribers={data.subscribers}
        />
      )}
      {paymentToast && <div className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2.5rem))]"><Toast message="Payment recorded" variant="success" /></div>}
    </div>
  )
}

function StatCard({
  label,
  value,
  caption,
  icon,
  iconTone,
}: {
  label: string
  value: string
  caption: string
  icon: ReactNode
  iconTone: string
}) {
  return (
    <article className="stat-card">
      <span className={`stat-icon icon-${iconTone}`}>{icon}</span>
      <p>{label}</p>
      <strong>{value}</strong>
      <small className={iconTone === 'red' ? 'caption-danger' : iconTone === 'green' ? 'caption-success' : ''}>{caption}</small>
    </article>
  )
}

function PanelHeading({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="panel-heading"><h2>{title}</h2>{children}</div>
}

function LegendRow({ color, count, label }: { color: string; count: string; label: string }) {
  return <div className="legend-row"><span className={`legend-dot legend-${color}`} /><span>{label}</span><strong>{count}</strong></div>
}

function PersonCell({ name, detail }: { name: string; detail?: string }) {
  return (
    <span className="person-cell">
      <span className="person-avatar">{initials(name)}</span>
      <span className="person-copy"><strong>{name}</strong>{detail && <small>{detail}</small>}</span>
    </span>
  )
}

function StatusBadge({ status }: { status: 'Overdue' | 'Due soon' }) {
  return <span className={`status-badge ${status === 'Overdue' ? 'status-overdue' : 'status-due'}`}><span />{status}</span>
}

function EmptyState({
  icon,
  title,
  text: description,
  action,
  compact = false,
}: {
  icon: ReactNode
  title: string
  text: string
  action?: ReactNode
  compact?: boolean
}) {
  return (
    <div className={`empty-state${compact ? ' empty-state-compact' : ''}`}>
      <span className="empty-icon">{icon}</span>
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  )
}

function LoadingLine() {
  return <div aria-label="Loading section" className="loading-line" />
}

function BellIcon() {
  return <Bell size={21} />
}
