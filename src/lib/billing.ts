import type { Payment, Subscriber } from '../types/database.ts'

export type SubscriberPaymentStatus = 'paid' | 'overdue' | 'due soon' | 'upcoming' | 'ended'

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
