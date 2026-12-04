import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { formatPaymentMethod, getDueDay, getEarliestUnpaidMonth, getMonthKey } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Payment, Subscriber } from '../types/database.ts'

export type RecordPaymentValues = {
  subscriber_id: string
  amount: number
  paid_on: string
  period_month: string
  method: 'cash' | 'gcash'
  reference_no: string
  notes: string
}

export type RecordPaymentSaveResult = string | { paymentId: string } | null

type RecordPaymentDialogProps = {
  subscribers: Subscriber[]
  payments: Payment[]
  selectedSubscriber: Subscriber | null
  payment?: Payment | null
  onClose: () => void
  onSave: (values: RecordPaymentValues, paymentId?: string) => Promise<RecordPaymentSaveResult>
  onSaved: (editing: boolean) => Promise<void> | void
}

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function monthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number)
  const date = new Date(year, month - 1, 1)
  const currentYear = new Date().getFullYear()
  return date.toLocaleDateString('en-PH', year === currentYear
    ? { month: 'long' }
    : { month: 'long', year: 'numeric' })
}

function formatShortDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })
}

function ordinal(value: number): string {
  const suffix = value % 100 >= 11 && value % 100 <= 13
    ? 'th'
    : ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th'
  return `${value}${suffix}`
}

export default function RecordPaymentDialog({
  subscribers,
  payments,
  selectedSubscriber,
  payment = null,
  onClose,
  onSave,
  onSaved,
}: RecordPaymentDialogProps) {
  const [saving, setSaving] = useState(false)
  const today = new Date()
  const initialSubscriber = subscribers.find((subscriber) =>
    subscriber.id === (payment?.subscriber_id ?? selectedSubscriber?.id),
  ) ?? selectedSubscriber
  const availableSubscribers = useMemo(() => {
    const active = subscribers.filter((subscriber) => subscriber.status !== 'ended')
    if (initialSubscriber && !active.some((subscriber) => subscriber.id === initialSubscriber.id)) {
      return [...active, initialSubscriber].sort((left, right) => left.name.localeCompare(right.name))
    }
    return active.sort((left, right) => left.name.localeCompare(right.name))
  }, [initialSubscriber, subscribers])
  const initialPeriodMonth = getEarliestUnpaidMonth(initialSubscriber, payments, today)
  const [subscriberId, setSubscriberId] = useState(payment?.subscriber_id ?? initialSubscriber?.id ?? '')
  const [amount, setAmount] = useState(payment ? String(payment.amount) : initialSubscriber ? String(initialSubscriber.monthly_fee) : '')
  const [amountEdited, setAmountEdited] = useState(Boolean(payment))
  const [paidOn, setPaidOn] = useState(payment?.paid_on.slice(0, 10) ?? dateInputValue(today))
  const [periodMonth, setPeriodMonth] = useState(
    payment?.period_month.slice(0, 7) ??
      initialPeriodMonth,
  )
  const [method, setMethod] = useState<'cash' | 'gcash'>(payment?.method === 'gcash' ? 'gcash' : 'cash')
  const [referenceNo, setReferenceNo] = useState(payment?.reference_no ?? '')
  const [notes, setNotes] = useState(payment?.notes ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saveError, setSaveError] = useState('')
  const selected = availableSubscribers.find((subscriber) => subscriber.id === subscriberId) ?? null
  const monthOptions = Array.from({ length: 15 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - 12 + index, 1)
    return { value: getMonthKey(date), label: monthLabel(getMonthKey(date)) }
  })
  const earliestMonth = getEarliestUnpaidMonth(selected, payments, today)
  if (!monthOptions.some((option) => option.value === earliestMonth)) {
    monthOptions.push({
      value: earliestMonth,
      label: monthLabel(earliestMonth),
    })
    monthOptions.sort((left, right) => left.value.localeCompare(right.value))
  }
  const duplicate = payments
    .filter((item) =>
      item.id !== payment?.id &&
      item.subscriber_id === subscriberId &&
      item.period_month.slice(0, 7) === periodMonth,
    )
    .sort((left, right) =>
      right.paid_on.localeCompare(left.paid_on) || right.created_at.localeCompare(left.created_at),
    )[0]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors: Record<string, string> = {}
    if (!subscriberId) validationErrors.subscriber_id = 'Choose a subscriber.'
    if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      validationErrors.amount = 'Enter an amount greater than zero.'
    }
    if (!paidOn) validationErrors.paid_on = 'Choose the date paid.'
    if (!periodMonth) validationErrors.period_month = 'Choose the month covered.'
    if (!method) validationErrors.method = 'Choose a payment method.'
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length) return

    setSaveError('')
    setSaving(true)

    try {
      const saveResult = await onSave({
        subscriber_id: subscriberId,
        amount: Number(amount),
        paid_on: paidOn,
        period_month: `${periodMonth}-01`,
        method,
        reference_no: referenceNo.trim(),
        notes: notes.trim(),
      }, payment?.id)
      if (typeof saveResult === 'string') setSaveError(saveResult)
      else {
        if (!payment && saveResult?.paymentId) {
          const subscriberName = availableSubscribers.find((item) => item.id === subscriberId)?.name
          const methodLabel = formatPaymentMethod(method)
          const via = methodLabel === '—' ? '' : ` via ${methodLabel}`
          void supabase.from('notifications').insert({
            type: 'payment_recorded',
            title: 'Payment recorded',
            message: `${subscriberName ?? 'Subscriber'} paid ${money.format(Number(amount))} for ${monthLabel(periodMonth)}${via}.`,
            link_path: `/payments/${saveResult.paymentId}/receipt`,
            link_label: 'View payment',
            alert_id: null,
            read_at: new Date().toISOString(),
          }).then(() => undefined, () => undefined)
        }
        await onSaved(Boolean(payment))
        onClose()
      }
    } catch (saveError: unknown) {
      setSaveError(saveError instanceof Error ? saveError.message : 'Unable to record payment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-ink/45 p-0 sm:items-center sm:p-5">
      <section
        aria-labelledby="record-payment-dialog-title"
        aria-modal="true"
        className="max-h-[calc(100dvh-1rem)] w-full max-w-[470px] overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-xl"
        role="dialog"
      >
        <header className="mb-4 flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2 className="text-sm font-semibold text-ink" id="record-payment-dialog-title">
              {payment ? 'Edit payment' : 'Record payment'}
            </h2>
            <p className="mt-1 text-[10px] text-secondary">Record a subscriber payment.</p>
          </div>
          <button           aria-label="Close dialog" className="grid size-7 place-items-center rounded-md text-muted hover:bg-page hover:text-ink" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <form className="flex flex-col gap-3" noValidate onSubmit={(event) => void handleSubmit(event)}>
          <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-subscriber">
            Subscriber
            <select
              autoFocus
              className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[11px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-tint"
              id="payment-subscriber"
              onChange={(event) => {
                setSubscriberId(event.target.value)
                const nextSubscriber = availableSubscribers.find((item) => item.id === event.target.value) ?? null
                if (!amountEdited) setAmount(nextSubscriber ? String(nextSubscriber.monthly_fee) : '')
                if (!payment) setPeriodMonth(getEarliestUnpaidMonth(nextSubscriber, payments, today))
              }}
              value={subscriberId}
            >
              <option value="">Select a subscriber</option>
              {availableSubscribers.map((subscriber) => (
                <option key={subscriber.id} value={subscriber.id}>{subscriber.name}</option>
              ))}
            </select>
            {errors.subscriber_id && <span className="text-[10px] text-danger">{errors.subscriber_id}</span>}
          </label>
          {selected && (
            <p className="-mt-1 text-[9px] text-muted">
              Monthly rate {money.format(selected.monthly_fee)} · due every {ordinal(getDueDay(selected))}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-amount">
              Amount
              <span className="flex h-9 items-center rounded-md border border-line bg-surface focus-within:border-primary focus-within:ring-2 focus-within:ring-primary-tint">
                <span className="pl-2.5 text-[11px] text-secondary">₱</span>
                <input
                  className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-[11px] text-ink outline-none"
                  id="payment-amount"
                  min="0.01"
                  onChange={(event) => {
                    setAmount(event.target.value)
                    setAmountEdited(true)
                  }}
                  step="0.01"
                  type="number"
                  value={amount}
                />
              </span>
              <span className="text-[9px] font-normal text-muted">Auto-filled from rate</span>
              {errors.amount && <span className="text-[10px] text-danger">{errors.amount}</span>}
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-paid-on">
              Date paid
              <input className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[11px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-tint" id="payment-paid-on" onChange={(event) => setPaidOn(event.target.value)} type="date" value={paidOn} />
              {errors.paid_on && <span className="text-[10px] text-danger">{errors.paid_on}</span>}
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-period">
              Month covered
              <select className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[11px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-tint" id="payment-period" onChange={(event) => setPeriodMonth(event.target.value)} value={periodMonth}>
                <option value="">Select a month</option>
                {monthOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {errors.period_month && <span className="text-[10px] text-danger">{errors.period_month}</span>}
            </label>
            <fieldset className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
              <legend>Method</legend>
              <div aria-label="Payment method" className="grid h-9 grid-cols-2 rounded-md border border-line bg-page p-0.5">
                {(['cash', 'gcash'] as const).map((value) => (
                  <button
                    aria-pressed={method === value}
                    className={`rounded border text-[10px] font-medium ${method === value ? 'border-primary bg-surface text-primary shadow-sm' : 'border-transparent text-secondary hover:text-ink'}`}
                    key={value}
                    onClick={() => setMethod(value)}
                    type="button"
                  >
                    {value === 'cash' ? 'Cash' : 'GCash'}
                  </button>
                ))}
              </div>
              {errors.method && <span className="text-[10px] text-danger">{errors.method}</span>}
            </fieldset>
          </div>

          <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-reference">
            Reference no.
            <input className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[11px] text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary-tint" id="payment-reference" maxLength={120} onChange={(event) => setReferenceNo(event.target.value)} placeholder="e.g. GC-12345678" value={referenceNo} />
          </label>

          {duplicate && selected && (
            <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-bg px-2.5 py-2 text-[10px] leading-relaxed text-warning" role="status">
              <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
              <span>
                {selected.name} already paid for {monthLabel(periodMonth)} ({formatShortDate(duplicate.paid_on)}, {money.format(duplicate.amount)}). This may be a duplicate.
              </span>
            </div>
          )}

          <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary" htmlFor="payment-notes">
            Notes
            <textarea className="min-h-12 w-full resize-y rounded-md border border-line bg-surface px-2.5 py-2 text-[11px] text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary-tint" id="payment-notes" maxLength={500} onChange={(event) => setNotes(event.target.value)} placeholder="Optional notes" value={notes} />
          </label>

          {saveError && <p className="m-0 text-[10px] text-danger" role="alert">{saveError}</p>}
          <footer className="mt-1 flex justify-end gap-2 border-t border-line pt-3">
            <button className="inline-flex h-[34px] items-center justify-center rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary" disabled={saving} onClick={onClose} type="button">Cancel</button>
            <button className="inline-flex h-[34px] items-center justify-center rounded-md border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70" disabled={saving} type="submit">
              {saving ? 'Saving…' : 'Save payment'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
