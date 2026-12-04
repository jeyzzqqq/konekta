import type { Payment, Subscriber } from '../types/database.ts'

export type BillingStatus = 'overdue' | 'due_soon' | 'upcoming' | 'paid'

export type BillingSummary = {
  unpaidMonths: string[]
  unpaidCount: number
  balance: number
  oldestUnpaidDueDate: Date | null
  daysOverdue: number
  currentMonthRemaining: number
  currentMonthDueDate: Date | null
  daysUntilCurrentDue: number | null
  billingStatus: BillingStatus | null
}

const millisecondsPerDay = 86400000

function parseDateOnly(value: string): Date | null {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  if (![year, month, day].every(Number.isFinite)) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getCalendarDayDifference(from: Date, to: Date): number {
  const fromDay = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const toDay = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((toDay - fromDay) / millisecondsPerDay)
}

export function getDueDay(subscriber: Subscriber): number {
  if (subscriber.due_day !== null) return subscriber.due_day
  return parseDateOnly(subscriber.start_date)?.getDate() ?? 1
}

export function getDueDate(subscriber: Subscriber, month: string): Date | null {
  if (subscriber.due_day === null) return null
  const [year, monthNumber] = month.split('-').map(Number)
  if (!Number.isFinite(year) || !Number.isFinite(monthNumber)) return null
  const lastDay = new Date(year, monthNumber, 0).getDate()
  if (monthNumber < 1 || monthNumber > 12 || lastDay === 0) return null
  return new Date(year, monthNumber - 1, Math.min(Math.max(subscriber.due_day, 1), lastDay))
}

export function getMonthRemaining(
  subscriber: Subscriber,
  payments: Payment[],
  month: string,
): number {
  const start = parseDateOnly(subscriber.start_date)
  const [year, monthNumber] = month.split('-').map(Number)
  if (!start || !Number.isFinite(year) || !Number.isFinite(monthNumber) ||
    monthNumber < 1 || monthNumber > 12) return 0
  const monthStart = new Date(year, monthNumber - 1, 1)
  const subscriberStart = new Date(start.getFullYear(), start.getMonth(), 1)
  if (monthStart < subscriberStart) return 0

  const paid = payments
    .filter((payment) =>
      payment.subscriber_id === subscriber.id && payment.period_month.slice(0, 7) === month,
    )
    .reduce((sum, payment) => sum + payment.amount, 0)
  return Math.max(0, subscriber.monthly_fee - paid)
}

export function getBillingSummary(
  subscriber: Subscriber,
  payments: Payment[],
  now: Date,
  periodMonth = getMonthKey(now),
): BillingSummary {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = parseDateOnly(subscriber.start_date)
  const periodStart = parseDateOnly(`${periodMonth}-01`)
  const unpaidMonths: string[] = []
  let balance = 0
  let oldestUnpaidDueDate: Date | null = null

  if (start && periodStart) {
    const month = new Date(start.getFullYear(), start.getMonth(), 1)
    const lastMonth = new Date(periodStart.getFullYear(), periodStart.getMonth(), 1)
    while (month <= lastMonth) {
      const monthKey = getMonthKey(month)
      const dueDate = getDueDate(subscriber, monthKey)
      const remaining = getMonthRemaining(subscriber, payments, monthKey)
      if (dueDate && dueDate < today && remaining > 0) {
        unpaidMonths.push(`${monthKey}-01`)
        balance += remaining
        if (!oldestUnpaidDueDate) oldestUnpaidDueDate = dueDate
      }
      month.setMonth(month.getMonth() + 1)
    }
  }

  const currentMonthRemaining = getMonthRemaining(subscriber, payments, periodMonth)
  const currentMonthDueDate = getDueDate(subscriber, periodMonth)
  const daysUntilCurrentDue = currentMonthDueDate
    ? getCalendarDayDifference(today, currentMonthDueDate)
    : null
  const unpaidCount = unpaidMonths.length
  const daysOverdue = oldestUnpaidDueDate
    ? getCalendarDayDifference(oldestUnpaidDueDate, today)
    : 0

  let billingStatus: BillingStatus | null
  if (subscriber.status === 'ended') {
    billingStatus = null
  } else if (balance > 0) {
    billingStatus = 'overdue'
  } else if (currentMonthRemaining > 0 && daysUntilCurrentDue !== null &&
    daysUntilCurrentDue >= 0 && daysUntilCurrentDue <= 7) {
    billingStatus = 'due_soon'
  } else if (currentMonthRemaining > 0) {
    billingStatus = 'upcoming'
  } else {
    billingStatus = 'paid'
  }

  return {
    unpaidMonths,
    unpaidCount,
    balance,
    oldestUnpaidDueDate,
    daysOverdue,
    currentMonthRemaining,
    currentMonthDueDate,
    daysUntilCurrentDue,
    billingStatus,
  }
}

export function getEarliestUnpaidMonth(
  subscriber: Subscriber | null,
  payments: Payment[],
  now: Date,
): string {
  if (!subscriber) return getMonthKey(now)
  return getBillingSummary(subscriber, payments, now).unpaidMonths[0]?.slice(0, 7) ?? getMonthKey(now)
}

export function formatPaymentMethod(method: Payment['method']): string {
  if (method === 'gcash') return 'GCash'
  if (method === 'maya') return 'Maya'
  if (method === 'bank') return 'Bank transfer'
  if (method === 'cash') return 'Cash'
  return method === 'other' ? 'Other' : '—'
}
