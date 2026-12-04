import type { Payment, Subscriber } from '../types/database.ts'

export type SubscriberPaymentStatus = 'paid' | 'overdue' | 'due soon' | 'upcoming' | 'ended'
export type BillingStatus = 'overdue' | 'due_soon' | 'upcoming' | 'paid'

export type BillingSummary = {
  unpaidMonths: string[]
  unpaidCount: number
  balance: number
  oldestUnpaidDueDate: Date | null
  daysOverdue: number
  billingStatus: BillingStatus
}

const millisecondsPerDay = 86400000

export function getCalendarDayDifference(from: Date, to: Date): number {
  const fromDay = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const toDay = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((toDay - fromDay) / millisecondsPerDay)
}

export function getDueDay(subscriber: Subscriber): number {
  if (subscriber.due_day !== null) return subscriber.due_day
  return new Date(`${subscriber.start_date}T00:00:00`).getDate()
}

export function getDueDate(subscriber: Subscriber, month: string): Date {
  const [year, monthNumber] = month.split('-').map(Number)
  const requestedDay = getDueDay(subscriber)
  const lastDay = new Date(year, monthNumber, 0).getDate()
  return new Date(year, monthNumber - 1, Math.min(Math.max(requestedDay, 1), lastDay))
}

export function hasPaymentForMonth(
  subscriberId: string,
  payments: Payment[],
  month: string,
): boolean {
  return payments.some(
    (payment) => payment.subscriber_id === subscriberId && payment.period_month.slice(0, 7) === month,
  )
}

export function getBalance(subscriber: Subscriber, payments: Payment[], month: string): number {
  const paid = payments
    .filter((payment) => payment.subscriber_id === subscriber.id && payment.period_month.slice(0, 7) === month)
    .reduce((sum, payment) => sum + payment.amount, 0)
  return subscriber.monthly_fee - paid
}

export function getUnpaidMonthsCount(subscriber: Subscriber, payments: Payment[], now: Date): number {
  const start = new Date(`${subscriber.start_date.slice(0, 10)}T00:00:00`)
  if (Number.isNaN(start.getTime())) return 0

  const month = new Date(start.getFullYear(), start.getMonth(), 1)
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  let count = 0
  while (month <= currentMonth) {
    const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
    if (getBalance(subscriber, payments, key) > 0) count += 1
    month.setMonth(month.getMonth() + 1)
  }
  return count
}

export function formatPaymentMethod(method: Payment['method']): string {
  if (method === 'gcash') return 'GCash'
  if (method === 'maya') return 'Maya'
  if (method === 'bank') return 'Bank transfer'
  if (method === 'cash') return 'Cash'
  return method === 'other' ? 'Other' : '—'
}

export function isOverdue(subscriber: Subscriber, balance: number, month: string, now: Date): boolean {
  if (balance <= 0) return false
  const due = getDueDate(subscriber, month)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return due < today
}

export function isDueSoon(subscriber: Subscriber, balance: number, month: string, now: Date): boolean {
  if (balance <= 0) return false
  const due = getDueDate(subscriber, month)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const daysUntilDue = Math.floor((due.getTime() - today.getTime()) / 86400000)
  return daysUntilDue >= 0 && daysUntilDue <= 7
}

export function getSubscriberPaymentStatus(
  subscriber: Subscriber,
  payments: Payment[],
  now: Date,
): SubscriberPaymentStatus {
  if (subscriber.status === 'ended') return 'ended'

  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  if (hasPaymentForMonth(subscriber.id, payments, month)) return 'paid'

  const balance = getBalance(subscriber, payments, month)
  if (isOverdue(subscriber, balance, month, now)) return 'overdue'
  if (isDueSoon(subscriber, balance, month, now)) return 'due soon'
  return 'upcoming'
}

export function getBillingSummary(
  subscriber: Subscriber,
  payments: Payment[],
  now: Date,
): BillingSummary {
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = new Date(`${subscriber.start_date.slice(0, 10)}T00:00:00`)
  const unpaidMonths: string[] = []
  let oldestUnpaidDueDate: Date | null = null

  if (!Number.isNaN(start.getTime())) {
    const month = new Date(start.getFullYear(), start.getMonth(), 1)
    while (month <= currentMonth) {
      const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
      const dueDate = getDueDate(subscriber, monthKey)
      if (dueDate < today && !hasPaymentForMonth(subscriber.id, payments, monthKey)) {
        unpaidMonths.push(`${monthKey}-01`)
        if (!oldestUnpaidDueDate) oldestUnpaidDueDate = dueDate
      }
      month.setMonth(month.getMonth() + 1)
    }
  }

  const unpaidCount = unpaidMonths.length
  const balance = unpaidCount * subscriber.monthly_fee
  const daysOverdue = oldestUnpaidDueDate
    ? getCalendarDayDifference(oldestUnpaidDueDate, today)
    : 0
  const currentMonthKey = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}`
  const currentMonthPaid = hasPaymentForMonth(subscriber.id, payments, currentMonthKey)
  const currentMonthIsEligible = !Number.isNaN(start.getTime()) &&
    new Date(start.getFullYear(), start.getMonth(), 1) <= currentMonth
  const currentMonthUnpaid = currentMonthIsEligible && !currentMonthPaid
  const currentMonthDueDate = getDueDate(subscriber, currentMonthKey)
  const daysUntilCurrentDue = getCalendarDayDifference(today, currentMonthDueDate)

  let billingStatus: BillingStatus
  if (balance > 0) {
    billingStatus = 'overdue'
  } else if (currentMonthUnpaid && daysUntilCurrentDue >= 0 && daysUntilCurrentDue <= 7) {
    billingStatus = 'due_soon'
  } else if (currentMonthUnpaid) {
    billingStatus = 'upcoming'
  } else if (currentMonthPaid) {
    billingStatus = 'paid'
  } else {
    billingStatus = 'upcoming'
  }

  return {
    unpaidMonths,
    unpaidCount,
    balance,
    oldestUnpaidDueDate,
    daysOverdue,
    billingStatus,
  }
}
