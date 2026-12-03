import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import { ChevronLeft, ChevronRight, Download, Plus, Search, X } from 'lucide-react'
import type { PostgrestError } from '@supabase/supabase-js'
import RecordPaymentDialog from '../components/RecordPaymentDialog.tsx'
import type { RecordPaymentValues } from '../components/RecordPaymentDialog.tsx'
import SubscriberFormDialog from '../components/subscribers/SubscriberFormDialog.tsx'
import type { SubscriberFormValues } from '../components/subscribers/SubscriberFormDialog.tsx'
import SubscribersTable from '../components/subscribers/SubscribersTable.tsx'
import '../components/subscribers/subscribers.css'
import { useAuth } from '../context/AuthContext.tsx'
import { getDueDay, getSubscriberPaymentStatus } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Payment, Subscriber } from '../types/database.ts'

type StatusFilter = 'all' | Subscriber['status']
type PaymentFilter = 'all' | 'paid' | 'due soon' | 'overdue'
type SortOption = 'name-asc' | 'name-desc' | 'rate-desc' | 'due-day' | 'paid-newest' | 'paid-oldest'

const pageSize = 8
const subscriberFields = 'id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at'
const paymentFields = 'id,user_id,subscriber_id,amount,paid_on,period_month,method,notes,created_at'

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function escapeCsv(value: string): string {
  return `"${value.replaceAll('"', '""')}"`
}

function getLatestPaidOn(subscriberId: string, payments: Payment[]): string {
  return payments
    .filter((payment) => payment.subscriber_id === subscriberId)
    .map((payment) => payment.paid_on.slice(0, 10))
    .sort()
    .at(-1) ?? ''
}

export default function Subscribers() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all')
  const [sortOption, setSortOption] = useState<SortOption>('name-asc')
  const [page, setPage] = useState(1)
  const [formSubscriber, setFormSubscriber] = useState<Subscriber | null | undefined>(undefined)
  const [paymentSubscriber, setPaymentSubscriber] = useState<Subscriber | null | undefined>(undefined)
  const [deleteSubscriber, setDeleteSubscriber] = useState<Subscriber | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [now] = useState(() => new Date())

  const loadData = useCallback(async () => {
    if (!userId) {
      return { subscribers: [] as Subscriber[], payments: [] as Payment[], error: '' }
    }

    const [subscriberResult, paymentResult] = await Promise.all([
      supabase.from('subscribers').select(subscriberFields).eq('user_id', userId),
      supabase.from('payments').select(paymentFields).eq('user_id', userId),
    ])
    const failures = [subscriberResult.error, paymentResult.error]
      .filter((result): result is PostgrestError => result !== null)
    return {
      subscribers: subscriberResult.data ?? [],
      payments: paymentResult.data ?? [],
      error: failures.map((failure) => failure.message).join(' · '),
    }
  }, [userId])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await loadData()
        if (!active) return
        setSubscribers(result.subscribers)
        setPayments(result.payments)
        setError(result.error)
      } catch (loadError: unknown) {
        if (!active) return
        setError(loadError instanceof Error ? loadError.message : 'Unable to load subscribers.')
      } finally {
        if (active) setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [loadData])

  const paymentStatusById = useMemo(
    () => new Map(subscribers.map((subscriber) => [
      subscriber.id,
      getSubscriberPaymentStatus(subscriber, payments, now),
    ])),
    [subscribers, payments, now],
  )

  const filteredSubscribers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const filtered = subscribers.filter((subscriber) => {
      const matchesSearch = !query ||
        subscriber.name.toLocaleLowerCase().includes(query) ||
        (subscriber.contact ?? '').toLocaleLowerCase().includes(query)
      const matchesStatus = statusFilter === 'all' || subscriber.status === statusFilter
      const paymentStatus = paymentStatusById.get(subscriber.id)
      const matchesPayment = paymentFilter === 'all' || paymentStatus === paymentFilter
      return matchesSearch && matchesStatus && matchesPayment
    })

    return filtered.sort((left, right) => {
      switch (sortOption) {
        case 'name-desc':
          return right.name.localeCompare(left.name)
        case 'rate-desc':
          return right.monthly_fee - left.monthly_fee || left.name.localeCompare(right.name)
        case 'due-day':
          return getDueDay(left) - getDueDay(right) || left.name.localeCompare(right.name)
        case 'paid-newest':
          return getLatestPaidOn(right.id, payments).localeCompare(getLatestPaidOn(left.id, payments)) ||
            left.name.localeCompare(right.name)
        case 'paid-oldest':
          return getLatestPaidOn(left.id, payments).localeCompare(getLatestPaidOn(right.id, payments)) ||
            left.name.localeCompare(right.name)
        default:
          return left.name.localeCompare(right.name)
      }
    })
  }, [subscribers, search, statusFilter, paymentFilter, sortOption, paymentStatusById, payments])

  const totalPages = Math.max(1, Math.ceil(filteredSubscribers.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const visibleSubscribers = filteredSubscribers.slice((safePage - 1) * pageSize, safePage * pageSize)
  const total = subscribers.length
  const active = subscribers.filter((subscriber) => subscriber.status === 'active').length
  const suspended = subscribers.filter((subscriber) => subscriber.status === 'suspended').length
  const firstItem = filteredSubscribers.length ? (safePage - 1) * pageSize + 1 : 0
  const lastItem = Math.min(safePage * pageSize, filteredSubscribers.length)

  function resetPage() {
    setPage(1)
  }

  function updateSearch(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.target.value)
    resetPage()
  }

  function exportSubscribers() {
    const headings = ['Name', 'Contact', 'Plan', 'Monthly rate', 'Due day', 'Last paid', 'Payment', 'Status']
    const rows = filteredSubscribers.map((subscriber) => [
      subscriber.name,
      subscriber.contact ?? '',
      subscriber.plan_speed_mbps === null ? '' : `${subscriber.plan_speed_mbps} Mbps`,
      String(subscriber.monthly_fee),
      String(getDueDay(subscriber)),
      getLatestPaidOn(subscriber.id, payments),
      paymentStatusById.get(subscriber.id) ?? 'upcoming',
      subscriber.status,
    ])
    const csv = [headings, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'subscribers.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function saveSubscriber(values: SubscriberFormValues): Promise<string | null> {
    if (!userId) return 'You must be signed in to save a subscriber.'

    setError('')
    const subscriberValues = {
      name: values.name,
      contact: values.contact || null,
      plan_speed_mbps: values.plan_speed_mbps,
      monthly_fee: values.monthly_fee,
      due_day: values.due_day,
      status: values.status,
    }
    const result = formSubscriber
      ? await supabase
        .from('subscribers')
        .update(subscriberValues)
        .eq('id', formSubscriber.id)
        .eq('user_id', userId)
        .select(subscriberFields)
        .single()
      : await supabase
        .from('subscribers')
        .insert({ ...subscriberValues, start_date: dateInputValue(new Date()) })
        .select(subscriberFields)
        .single()

    if (result.error) return result.error.message

    setSubscribers((current) => formSubscriber
      ? current.map((subscriber) => subscriber.id === result.data.id ? result.data : subscriber)
      : [result.data, ...current])
    setPage(1)
    return null
  }

  async function savePayment(values: RecordPaymentValues): Promise<string | null> {
    const { error: saveError } = await supabase.from('payments').insert({
      subscriber_id: values.subscriber_id,
      amount: values.amount,
      paid_on: values.paid_on,
      period_month: values.period_month,
      method: values.method,
      notes: values.notes || null,
    })
    if (saveError) return saveError.message

    try {
      const result = await loadData()
      setSubscribers(result.subscribers)
      setPayments(result.payments)
      setError(result.error)
    } catch (loadError: unknown) {
      setError(loadError instanceof Error
        ? `Payment recorded, but the list could not be refreshed: ${loadError.message}`
        : 'Payment recorded, but the list could not be refreshed.')
    }
    return null
  }

  async function toggleSubscriberStatus(subscriber: Subscriber) {
    const status = subscriber.status === 'active' ? 'suspended' : 'active'
    const { data: updatedSubscriber, error: updateError } = await supabase
      .from('subscribers')
      .update({ status })
      .eq('id', subscriber.id)
      .eq('user_id', userId)
      .select(subscriberFields)
      .single()
    if (updateError) {
      setError(updateError.message)
      return
    }
    setError('')
    setSubscribers((current) => current.map((item) =>
      item.id === updatedSubscriber.id ? updatedSubscriber : item,
    ))
  }

  async function confirmDeleteSubscriber() {
    if (!deleteSubscriber || !userId) return
    setDeleteError('')
    setDeleting(true)
    try {
      const { error: detachError } = await supabase
        .from('devices')
        .update({ subscriber_id: null })
        .eq('subscriber_id', deleteSubscriber.id)
        .eq('user_id', userId)
      if (detachError) {
        setDeleteError(`Could not unassign this subscriber's devices: ${detachError.message}`)
        return
      }

      const { error: paymentsError } = await supabase
        .from('payments')
        .delete()
        .eq('subscriber_id', deleteSubscriber.id)
        .eq('user_id', userId)
      if (paymentsError) {
        setDeleteError(`Devices were unassigned, but payment records could not be deleted: ${paymentsError.message}`)
        return
      }

      const { error: subscriberError } = await supabase
        .from('subscribers')
        .delete()
        .eq('id', deleteSubscriber.id)
        .eq('user_id', userId)
      if (subscriberError) {
        setDeleteError(`Devices were unassigned and payments deleted, but the subscriber could not be deleted: ${subscriberError.message}`)
        return
      }

      setSubscribers((current) => current.filter((subscriber) => subscriber.id !== deleteSubscriber.id))
      setPayments((current) => current.filter((payment) => payment.subscriber_id !== deleteSubscriber.id))
      setDeleteSubscriber(null)
      setError('')
    } catch (deleteError: unknown) {
      setDeleteError(deleteError instanceof Error ? deleteError.message : 'Unable to delete subscriber.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="subscribers-page">
      <div className="page-heading subscribers-heading">
        <div>
          <h1>Subscribers</h1>
          <p>{total} total · {active} active · {suspended} suspended</p>
        </div>
        <div className="subscribers-heading-actions">
          <button className="subscriber-secondary-button" onClick={exportSubscribers} type="button">
            <Download aria-hidden="true" size={15} />
            Export
          </button>
          <button className="subscriber-primary-button" onClick={() => setFormSubscriber(null)} type="button">
            <Plus aria-hidden="true" size={16} />
            Add subscriber
          </button>
        </div>
      </div>

      {error && <div className="data-error" role="alert">{error}</div>}

      <section aria-label="Subscriber list" className="subscribers-card">
        <div className="subscribers-toolbar">
          <label className="subscriber-search">
            <Search aria-hidden="true" size={15} />
            <input
              aria-label="Search name or contact no."
              onChange={updateSearch}
              placeholder="Search name or contact no."
              type="search"
              value={search}
            />
          </label>
          <label className="subscriber-filter">
            <span className="sr-only">Filter by status</span>
            <select
              onChange={(event) => {
                setStatusFilter(event.target.value as StatusFilter)
                resetPage()
              }}
              value={statusFilter}
            >
              <option value="all">Status: all</option>
              <option value="active">Status: active</option>
              <option value="suspended">Status: suspended</option>
              <option value="ended">Status: ended</option>
            </select>
          </label>
          <label className="subscriber-filter">
            <span className="sr-only">Filter by payment</span>
            <select
              onChange={(event) => {
                setPaymentFilter(event.target.value as PaymentFilter)
                resetPage()
              }}
              value={paymentFilter}
            >
              <option value="all">Payment: all</option>
              <option value="paid">Payment: paid</option>
              <option value="due soon">Payment: due soon</option>
              <option value="overdue">Payment: overdue</option>
            </select>
          </label>
          <label className="subscriber-filter subscriber-sort">
            <span className="sr-only">Sort subscribers</span>
            <select
              onChange={(event) => setSortOption(event.target.value as SortOption)}
              value={sortOption}
            >
              <option value="name-asc">Sort: name A–Z</option>
              <option value="name-desc">Sort: name Z–A</option>
              <option value="rate-desc">Sort: monthly rate high-low</option>
              <option value="due-day">Sort: due day</option>
              <option value="paid-newest">Sort: last paid newest</option>
              <option value="paid-oldest">Sort: last paid oldest</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p className="subscribers-loading">Loading subscribers…</p>
        ) : (
          <SubscribersTable
            now={now}
            onEdit={(subscriber) => setFormSubscriber(subscriber)}
            onDelete={(subscriber) => {
              setDeleteError('')
              setDeleteSubscriber(subscriber)
            }}
            onRecordPayment={(subscriber) => setPaymentSubscriber(subscriber)}
            onToggleStatus={(subscriber) => void toggleSubscriberStatus(subscriber)}
            payments={payments}
            subscribers={visibleSubscribers}
          />
        )}

        <footer className="subscribers-footer">
          <span>Showing {firstItem}–{lastItem} of {filteredSubscribers.length}</span>
          <nav aria-label="Subscriber list pages" className="subscriber-pagination">
            <button
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={15} />
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                aria-current={pageNumber === safePage ? 'page' : undefined}
                className={pageNumber === safePage ? 'subscriber-page-current' : ''}
                key={pageNumber}
                onClick={() => setPage(pageNumber)}
                type="button"
              >
                {pageNumber}
              </button>
            ))}
            <button
              aria-label="Next page"
              disabled={safePage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              type="button"
            >
              <ChevronRight aria-hidden="true" size={15} />
            </button>
          </nav>
        </footer>
      </section>

      {formSubscriber !== undefined && (
        <SubscriberFormDialog
          onClose={() => setFormSubscriber(undefined)}
          onSave={saveSubscriber}
          subscriber={formSubscriber}
        />
      )}
      {paymentSubscriber !== undefined && (
        <RecordPaymentDialog
          onClose={() => setPaymentSubscriber(undefined)}
          onSave={savePayment}
          selectedSubscriber={paymentSubscriber}
          subscribers={subscribers}
        />
      )}
      {deleteSubscriber && (
        <div className="subscriber-modal-backdrop">
          <section
            aria-labelledby="delete-subscriber-dialog-title"
            aria-modal="true"
            className="subscriber-dialog subscriber-delete-dialog"
            role="alertdialog"
          >
            <header className="subscriber-dialog-header">
              <div>
                <h2 id="delete-subscriber-dialog-title">Delete {deleteSubscriber.name}?</h2>
                <p>This action cannot be undone.</p>
              </div>
              <button
                aria-label="Close dialog"
                className="subscriber-icon-button"
                disabled={deleting}
                onClick={() => setDeleteSubscriber(null)}
                type="button"
              >
                <X aria-hidden="true" size={18} />
              </button>
            </header>
            <p className="subscriber-delete-warning">
              This will also delete this subscriber’s payment records and unassign their devices.
            </p>
            {deleteError && <p className="subscriber-form-error" role="alert">{deleteError}</p>}
            <footer className="subscriber-dialog-actions">
              <button
                className="subscriber-secondary-button"
                disabled={deleting}
                onClick={() => setDeleteSubscriber(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="subscriber-danger-button"
                disabled={deleting}
                onClick={() => void confirmDeleteSubscriber()}
                type="button"
              >
                {deleting ? 'Deleting…' : 'Delete subscriber'}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
