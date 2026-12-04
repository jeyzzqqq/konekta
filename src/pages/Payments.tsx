import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import RecordPaymentDialog from '../components/RecordPaymentDialog.tsx'
import type { RecordPaymentSaveResult, RecordPaymentValues } from '../components/RecordPaymentDialog.tsx'
import Toast from '../components/Toast.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import { formatPaymentMethod } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Payment, Subscriber } from '../types/database.ts'

type PaymentFilter = 'all' | 'cash' | 'gcash'
type PaymentWithSubscriber = Payment & { subscriberName: string }

const pageSize = 8
const paymentFields = 'id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at'
const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function dateOnly(value: string): Date | null {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value: string): string {
  return dateOnly(value)?.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) ?? '—'
}

function formatMonth(value: string): string {
  return dateOnly(value)?.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) ?? '—'
}

function localDateStamp(): string {
  const date = new Date()
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`
}

function receiptNumber(payment: Payment): string {
  return `#${String(payment.receipt_no).padStart(6, '0')}`
}

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'S'
}

function methodClass(method: Payment['method']): string {
  if (method === 'gcash') return 'bg-info-bg text-info'
  if (method === 'cash') return 'bg-primary-tint text-primary'
  return 'bg-page text-secondary'
}

function methodDotClass(method: Payment['method']): string {
  if (method === 'gcash') return 'bg-info'
  if (method === 'cash') return 'bg-primary'
  return 'bg-muted'
}

function currentMonthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })
}

export default function Payments() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const subscriberParam = searchParams.get('subscriber')
  const userId = user?.id ?? ''
  const [payments, setPayments] = useState<Payment[]>([])
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [search, setSearch] = useState('')
  const [monthFilter, setMonthFilter] = useState(() =>
    subscriberParam ? 'all' : monthKey(new Date()),
  )
  const [methodFilter, setMethodFilter] = useState<PaymentFilter>('all')
  const [subscriberFilter, setSubscriberFilter] = useState(subscriberParam ?? 'all')
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Payment | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PaymentWithSubscriber | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null)

  const refresh = useCallback(async () => {
    if (!userId) {
      setPayments([])
      setSubscribers([])
      setLoading(false)
      return
    }

    try {
      const [paymentResult, subscriberResult] = await Promise.all([
        supabase.from('payments').select(paymentFields).eq('user_id', userId),
        supabase.from('subscribers')
          .select('id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at')
          .eq('user_id', userId),
      ])
      const failures = [paymentResult.error, subscriberResult.error].filter((error) => error !== null)
      if (failures.length) throw new Error(failures.map((error) => error.message).join(' · '))
      setPayments(paymentResult.data ?? [])
      setSubscribers(subscriberResult.data ?? [])
      setLoadError('')
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load payments.')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh, retry])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setSubscriberFilter(subscriberParam ?? 'all')
      setMonthFilter(subscriberParam ? 'all' : monthKey(new Date()))
      setPage(1)
    }, 0)
    return () => window.clearTimeout(timeoutId)
  }, [subscriberParam])

  const subscriberMap = useMemo(
    () => new Map(subscribers.map((subscriber) => [subscriber.id, subscriber])),
    [subscribers],
  )
  const paymentsWithNames = useMemo<PaymentWithSubscriber[]>(() =>
    payments.map((payment) => ({
      ...payment,
      subscriberName: subscriberMap.get(payment.subscriber_id)?.name ?? 'Unknown subscriber',
    })),
  [payments, subscriberMap])
  const currentMonth = monthKey(new Date())
  const monthOptions = useMemo(() => {
    const values = new Set(payments.map((payment) => payment.paid_on.slice(0, 7)))
    values.add(currentMonth)
    return [...values].sort((left, right) => right.localeCompare(left))
  }, [currentMonth, payments])
  const subscribersSorted = useMemo(
    () => [...subscribers].sort((left, right) => left.name.localeCompare(right.name)),
    [subscribers],
  )

  const summaryPayments = payments.filter((payment) =>
    monthFilter === 'all' || payment.paid_on.slice(0, 7) === monthFilter,
  )
  const cashPayments = summaryPayments.filter((payment) => payment.method === 'cash')
  const gcashPayments = summaryPayments.filter((payment) => payment.method === 'gcash')
  const otherPayments = summaryPayments.filter((payment) => payment.method !== 'cash' && payment.method !== 'gcash')
  const totalOf = (items: Payment[]) => items.reduce((total, payment) => total + payment.amount, 0)
  const collectedTitle = monthFilter === 'all'
    ? 'Collected'
    : monthFilter === currentMonth
      ? 'Collected this month'
      : `Collected in ${currentMonthLabel(monthFilter)}`
  const subtitle = monthFilter === 'all'
    ? `All months · ${summaryPayments.length} payments recorded`
    : `${currentMonthLabel(monthFilter)} · ${summaryPayments.length} payments recorded`

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return paymentsWithNames.filter((payment) => {
      const matchesMonth = monthFilter === 'all' || payment.paid_on.slice(0, 7) === monthFilter
      const matchesMethod = methodFilter === 'all' || payment.method === methodFilter
      const matchesSubscriber = subscriberFilter === 'all' || payment.subscriber_id === subscriberFilter
      const matchesSearch = !query ||
        payment.subscriberName.toLocaleLowerCase().includes(query) ||
        (payment.reference_no ?? '').toLocaleLowerCase().includes(query)
      return matchesMonth && matchesMethod && matchesSubscriber && matchesSearch
    }).sort((left, right) =>
      right.paid_on.localeCompare(left.paid_on) || right.created_at.localeCompare(left.created_at),
    )
  }, [methodFilter, monthFilter, paymentsWithNames, search, subscriberFilter])

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const firstItem = filteredPayments.length ? (safePage - 1) * pageSize + 1 : 0
  const lastItem = Math.min(safePage * pageSize, filteredPayments.length)
  const visiblePayments = filteredPayments.slice((safePage - 1) * pageSize, safePage * pageSize)

  function resetPage() {
    setPage(1)
  }

  function exportPayments() {
    const headings = ['receipt no', 'subscriber', 'amount', 'date paid', 'month covered', 'method', 'reference no', 'notes']
    const rows = filteredPayments.map((payment) => [
      receiptNumber(payment),
      payment.subscriberName,
      String(payment.amount),
      payment.paid_on.slice(0, 10),
      formatMonth(payment.period_month),
      formatPaymentMethod(payment.method),
      payment.reference_no ?? '',
      payment.notes ?? '',
    ])
    const csv = [headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `konekta-payments-${localDateStamp()}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function savePayment(values: RecordPaymentValues, paymentId?: string): Promise<RecordPaymentSaveResult> {
    const valuesToSave = {
      subscriber_id: values.subscriber_id,
      amount: values.amount,
      paid_on: values.paid_on,
      period_month: values.period_month,
      method: values.method,
      reference_no: values.reference_no || null,
      notes: values.notes || null,
    }
    if (paymentId) {
      const { error } = await supabase.from('payments').update(valuesToSave)
        .eq('id', paymentId)
        .eq('user_id', userId)
      return error?.message ?? null
    }
    const result = await supabase.from('payments').insert(valuesToSave).select('id').single()
    return result.error ? result.error.message : { paymentId: result.data.id }
  }

  async function deletePayment() {
    if (!deleteTarget || !userId) return
    setDeleting(true)
    setDeleteError('')
    const { error } = await supabase.from('payments')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('user_id', userId)
    if (error) {
      setDeleteError(error.message)
      setDeleting(false)
      return
    }
    setDeleteTarget(null)
    setDeleting(false)
    await refresh()
    setToast({ message: 'Payment deleted', variant: 'success' })
  }

  function openRecordDialog() {
    setEditTarget(null)
    setDialogOpen(true)
  }

  function openEditDialog(payment: Payment) {
    setEditTarget(payment)
    setDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[23px] font-semibold tracking-tight text-ink">Payments</h1>
          <p className="mt-1 text-xs text-secondary">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary" onClick={exportPayments} type="button">
            <Download aria-hidden="true" size={14} /> Export
          </button>
          <button className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover" onClick={openRecordDialog} type="button">
            <Plus aria-hidden="true" size={15} /> Record payment
          </button>
        </div>
      </header>

      <section aria-label="Payment summaries" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            title: collectedTitle,
            total: totalOf(summaryPayments),
            count: summaryPayments.length,
            extra: otherPayments.length
              ? ` · ${money.format(totalOf(otherPayments))} other methods`
              : '',
          },
          { title: 'Cash', total: totalOf(cashPayments), count: cashPayments.length, extra: '' },
          { title: 'GCash', total: totalOf(gcashPayments), count: gcashPayments.length, extra: '' },
        ].map((card) => (
          <article className="rounded-lg border border-line bg-surface px-3.5 py-3" key={card.title}>
            <h2 className="text-[10px] font-medium text-secondary">{card.title}</h2>
            <p className="mt-1 text-[19px] font-semibold tracking-tight text-ink">{money.format(card.total)}</p>
            <p className="mt-0.5 text-[9px] text-muted">{card.count} payments{card.extra}</p>
          </article>
        ))}
      </section>

      <section aria-label="Payment records" className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
          <label className="flex h-[34px] w-full max-w-[250px] items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-muted">
            <Search aria-hidden="true" size={14} />
            <input aria-label="Search subscriber or reference number" className="w-full min-w-0 bg-transparent text-[10px] text-ink outline-none placeholder:text-muted" onChange={(event) => { setSearch(event.target.value); resetPage() }} placeholder="Search subscriber or reference no." type="search" value={search} />
          </label>
          <label className="relative">
            <span className="sr-only">Filter by month paid</span>
            <select className="h-[34px] max-w-full appearance-none rounded-md border border-line bg-surface py-0 pl-2.5 pr-7 text-[10px] text-ink outline-none focus:border-primary" onChange={(event) => { setMonthFilter(event.target.value); resetPage() }} value={monthFilter}>
              <option value="all">Month: All months</option>
              {monthOptions.map((month) => <option key={month} value={month}>Month: {currentMonthLabel(month)}</option>)}
            </select>
          </label>
          <label className="relative">
            <span className="sr-only">Filter by payment method</span>
            <select className="h-[34px] appearance-none rounded-md border border-line bg-surface py-0 pl-2.5 pr-7 text-[10px] text-ink outline-none focus:border-primary" onChange={(event) => { setMethodFilter(event.target.value as PaymentFilter); resetPage() }} value={methodFilter}>
              <option value="all">Method: all</option>
              <option value="cash">Method: Cash</option>
              <option value="gcash">Method: GCash</option>
            </select>
          </label>
          <label className="relative">
            <span className="sr-only">Filter by subscriber</span>
            <select className="h-[34px] max-w-[220px] appearance-none rounded-md border border-line bg-surface py-0 pl-2.5 pr-7 text-[10px] text-ink outline-none focus:border-primary" onChange={(event) => { setSubscriberFilter(event.target.value); resetPage() }} value={subscriberFilter}>
              <option value="all">Subscriber: all</option>
              {subscribersSorted.map((subscriber) => <option key={subscriber.id} value={subscriber.id}>Subscriber: {subscriber.name}</option>)}
            </select>
          </label>
        </div>

        {loading ? (
          <div aria-label="Loading payments" className="animate-pulse">
            <div className="h-[31px] bg-page" />
            {Array.from({ length: pageSize }, (_, index) => (
              <div className="flex h-[42px] items-center gap-4 border-t border-line px-3" key={index}>
                <span className="h-5 w-5 rounded-full bg-page" />
                <span className="h-2 w-32 rounded bg-page" />
                <span className="ml-auto h-2 w-14 rounded bg-page" />
                <span className="h-2 w-16 rounded bg-page" />
                <span className="h-2 w-20 rounded bg-page" />
                <span className="h-5 w-14 rounded-full bg-page" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="flex min-h-[236px] flex-col items-center justify-center px-5 py-8 text-center">
            <span className="mb-2.5 grid size-9 place-items-center rounded-lg bg-danger-bg text-danger"><TriangleAlert aria-hidden="true" size={18} /></span>
            <h2 className="text-xs font-semibold text-ink">Could not load payments</h2>
            <p className="mt-1 max-w-[320px] text-[10px] leading-relaxed text-secondary">{loadError}</p>
            <button className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary" onClick={() => { setLoading(true); setRetry((current) => current + 1) }} type="button">Try again</button>
          </div>
        ) : payments.length === 0 ? (
          <div className="flex min-h-[236px] flex-col items-center justify-center px-5 py-8 text-center">
            <h2 className="text-xs font-semibold text-ink">No payments recorded</h2>
            <button className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover" onClick={openRecordDialog} type="button"><Plus aria-hidden="true" size={14} /> Record payment</button>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="flex min-h-[180px] items-center justify-center px-5 py-8 text-center text-xs text-secondary">No payments match these filters.</div>
        ) : (
          <>
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[950px] border-collapse text-left text-[10px]">
                <thead className="bg-page text-[9px] font-medium text-muted">
                  <tr>
                    {['Subscriber', 'Amount', 'Date paid', 'Month covered', 'Method', 'Reference no.'].map((heading) => <th className="h-[31px] px-2.5 font-medium first:pl-3" key={heading} scope="col">{heading}</th>)}
                    <th className="w-[100px] px-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePayments.map((payment) => (
                    <tr className="border-t border-line text-secondary" key={payment.id}>
                      <td className="h-[42px] px-2.5 first:pl-3">
                        <span className="inline-flex min-w-[140px] items-center gap-2">
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-tint-strong text-[8px] font-semibold text-primary">{initials(payment.subscriberName)}</span>
                          <span className="max-w-[180px] truncate font-medium text-ink">{payment.subscriberName}</span>
                        </span>
                      </td>
                      <td className="px-2.5 font-semibold text-ink">{money.format(payment.amount)}</td>
                      <td className="px-2.5">{formatDate(payment.paid_on)}</td>
                      <td className="px-2.5">{formatMonth(payment.period_month)}</td>
                      <td className="px-2.5">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[9px] font-medium ${methodClass(payment.method)}`}>
                          <span className={`size-1.5 rounded-full ${methodDotClass(payment.method)}`} />
                          {formatPaymentMethod(payment.method)}
                        </span>
                      </td>
                      <td className="px-2.5">{payment.reference_no || '—'}</td>
                      <td className="px-2.5">
                        <div className="flex items-center justify-end gap-0.5">
                          <button aria-label={`Print receipt ${receiptNumber(payment)}`} className="grid size-7 place-items-center rounded-md text-muted hover:bg-page hover:text-ink" onClick={() => navigate(`/payments/${payment.id}/receipt`)} type="button"><Printer aria-hidden="true" size={14} /></button>
                          <button aria-label={`Edit payment ${receiptNumber(payment)}`} className="grid size-7 place-items-center rounded-md text-muted hover:bg-page hover:text-ink" onClick={() => openEditDialog(payment)} type="button"><Pencil aria-hidden="true" size={14} /></button>
                          <details className="group relative">
                            <summary aria-label={`More actions for payment ${receiptNumber(payment)}`} className="grid size-7 cursor-pointer list-none place-items-center rounded-md text-muted hover:bg-page hover:text-ink [&::-webkit-details-marker]:hidden">
                              <MoreHorizontal aria-hidden="true" size={15} />
                            </summary>
                            <div className="absolute right-0 top-full z-10 mt-1 min-w-36 rounded-md border border-line bg-surface p-1 shadow-lg">
                              <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-ink hover:bg-page" onClick={() => navigate(`/payments/${payment.id}/receipt`)} type="button"><Printer aria-hidden="true" size={13} /> View receipt</button>
                              <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-ink hover:bg-page" onClick={() => openEditDialog(payment)} type="button"><Pencil aria-hidden="true" size={13} /> Edit</button>
                              <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[10px] text-danger hover:bg-danger-bg" onClick={() => { setDeleteTarget(payment); setDeleteError('') }} type="button"><Trash2 aria-hidden="true" size={13} /> Delete</button>
                            </div>
                          </details>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="flex min-h-[43px] items-center justify-between gap-3 border-t border-line px-3 py-1.5 text-[9px] text-secondary">
              <span>Showing {firstItem}–{lastItem} of {filteredPayments.length}</span>
              <nav aria-label="Payment list pages" className="flex items-center gap-1">
                <button aria-label="Previous page" className="grid size-[25px] place-items-center rounded-md border border-line bg-surface hover:border-primary disabled:opacity-40" disabled={safePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button"><ChevronLeft aria-hidden="true" size={15} /></button>
                {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                  <button aria-current={pageNumber === safePage ? 'page' : undefined} className={`grid size-[25px] place-items-center rounded-md border text-[9px] ${pageNumber === safePage ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-secondary hover:border-primary'}`} key={pageNumber} onClick={() => setPage(pageNumber)} type="button">{pageNumber}</button>
                ))}
                <button aria-label="Next page" className="grid size-[25px] place-items-center rounded-md border border-line bg-surface hover:border-primary disabled:opacity-40" disabled={safePage >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} type="button"><ChevronRight aria-hidden="true" size={15} /></button>
              </nav>
            </footer>
          </>
        )}
      </section>

      {dialogOpen && (
        <RecordPaymentDialog
          onClose={() => setDialogOpen(false)}
          onSave={savePayment}
          onSaved={async (editing) => {
            await refresh()
            setToast({ message: editing ? 'Changes saved' : 'Payment recorded', variant: 'success' })
            setDialogOpen(false)
          }}
          payment={editTarget}
          payments={payments}
          selectedSubscriber={null}
          subscribers={subscribers}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
          <section aria-labelledby="delete-payment-title" aria-modal="true" className="w-full max-w-[390px] rounded-xl border border-line bg-surface p-5 shadow-2xl" role="alertdialog">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink" id="delete-payment-title">Delete this payment?</h2>
                <p className="mt-2 text-[11px] text-secondary">This can&apos;t be undone.</p>
              </div>
              <button aria-label="Close dialog" className="grid size-7 place-items-center rounded-md text-muted hover:bg-page hover:text-ink" onClick={() => setDeleteTarget(null)} type="button"><X aria-hidden="true" size={17} /></button>
            </header>
            {deleteError && <p className="mt-3 text-[10px] text-danger" role="alert">{deleteError}</p>}
            <footer className="mt-5 flex justify-end gap-2">
              <button className="h-[34px] rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary" disabled={deleting} onClick={() => setDeleteTarget(null)} type="button">Cancel</button>
              <button className="h-[34px] rounded-md border border-danger bg-danger px-3 text-[11px] font-medium text-on-primary disabled:opacity-60" disabled={deleting} onClick={() => void deletePayment()} type="button">{deleting ? 'Deleting…' : 'Delete payment'}</button>
            </footer>
          </section>
        </div>
      )}

      {toast && <div className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2.5rem))]"><Toast message={toast.message} variant={toast.variant} /></div>}
    </div>
  )
}
