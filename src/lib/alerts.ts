import { getBillingSummary } from './billing.ts'
import { supabase } from './supabase.ts'
import type {
  Alert,
  AlertSettings,
  AppNotification,
  Device,
  Payment,
  Subscriber,
} from '../types/database.ts'

export const defaultAlertSettings: Omit<AlertSettings, 'user_id' | 'updated_at'> = {
  overdue_months: 2,
  device_limit: 4,
  no_payment_enabled: true,
  too_many_devices_enabled: true,
  duplicate_payment_enabled: true,
  unknown_device_enabled: true,
}

type AlertCondition = Pick<
  Alert,
  'dedupe_key' | 'type' | 'severity' | 'title' | 'message' | 'subscriber_id' | 'device_id'
> & {
  notification: Pick<AppNotification, 'type' | 'title' | 'message' | 'link_path' | 'link_label'>
}

type AlertNotification = AlertCondition['notification']

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function parseDateOnly(value: string): Date | null {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  if (![year, month, day].every(Number.isFinite)) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

function formatDate(value: string): string {
  return parseDateOnly(value)?.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) ?? value
}

function monthLabel(value: string): string {
  return parseDateOnly(`${value.slice(0, 7)}-01`)?.toLocaleDateString('en-PH', {
    month: 'long',
    year: 'numeric',
  }) ?? value
}

function paymentDates(values: Payment[]): string {
  const dates = [...values]
    .sort((left, right) => left.paid_on.localeCompare(right.paid_on))
    .map((payment) => parseDateOnly(payment.paid_on)?.toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
    }) ?? payment.paid_on)
  if (dates.length === 2) return `${dates[0]} and ${dates[1]}`
  return `${dates.slice(0, -1).join(', ')}, and ${dates.at(-1)}`
}

function computeConditions(
  subscribers: Subscriber[],
  payments: Payment[],
  devices: Device[],
  settings: Omit<AlertSettings, 'user_id' | 'updated_at'>,
  now: Date,
): AlertCondition[] {
  const conditions: AlertCondition[] = []
  const subscriberById = new Map(subscribers.map((subscriber) => [subscriber.id, subscriber]))

  if (settings.no_payment_enabled) {
    for (const subscriber of subscribers) {
      if (subscriber.status === 'ended') continue
      const summary = getBillingSummary(subscriber, payments, now)
      if (summary.unpaidCount < settings.overdue_months) continue
      const subscriberPayments = payments.filter((payment) => payment.subscriber_id === subscriber.id)
      const paymentLine = subscriberPayments.length
        ? `has not paid since ${formatDate(subscriberPayments
          .map((payment) => payment.paid_on.slice(0, 10))
          .sort()
          .at(-1) ?? '')}`
        : 'has no payments recorded'
      const oldestMonth = summary.unpaidMonths[0]?.slice(0, 7)
      if (!oldestMonth) continue
      conditions.push({
        dedupe_key: `no_payment:${subscriber.id}:${oldestMonth}`,
        type: 'no_payment',
        severity: 'critical',
        title: `No payment for ${settings.overdue_months}+ months`,
        message: `${subscriber.name} ${paymentLine} (${summary.unpaidCount} months overdue, ${money.format(summary.balance)} balance).`,
        subscriber_id: subscriber.id,
        device_id: null,
        notification: {
          type: 'no_payment',
          title: 'Payment overdue',
          message: `${subscriber.name} has not paid for ${summary.unpaidCount} months. Outstanding balance: ${money.format(summary.balance)}.`,
          link_path: `/subscribers/${subscriber.id}`,
          link_label: 'View subscriber',
        },
      })
    }
  }

  if (settings.too_many_devices_enabled) {
    const devicesBySubscriber = new Map<string, Device[]>()
    for (const device of devices) {
      if (device.owner_type !== 'subscriber' || !device.subscriber_id) continue
      const subscriberDevices = devicesBySubscriber.get(device.subscriber_id) ?? []
      subscriberDevices.push(device)
      devicesBySubscriber.set(device.subscriber_id, subscriberDevices)
    }
    for (const [subscriberId, subscriberDevices] of devicesBySubscriber) {
      if (subscriberDevices.length <= settings.device_limit) continue
      const subscriber = subscriberById.get(subscriberId)
      if (!subscriber) continue
      conditions.push({
        dedupe_key: `too_many_devices:${subscriberId}`,
        type: 'too_many_devices',
        severity: 'warning',
        title: 'Too many devices',
        message: `${subscriber.name} has ${subscriberDevices.length} devices registered. The limit is ${settings.device_limit} per subscriber.`,
        subscriber_id: subscriberId,
        device_id: null,
        notification: {
          type: 'too_many_devices',
          title: 'Device limit exceeded',
          message: `${subscriber.name} has ${subscriberDevices.length} registered devices. The subscriber limit is ${settings.device_limit}.`,
          link_path: `/subscribers/${subscriberId}`,
          link_label: 'View subscriber',
        },
      })
    }
  }

  if (settings.duplicate_payment_enabled) {
    const paymentsByMonth = new Map<string, Payment[]>()
    for (const payment of payments) {
      const month = payment.period_month.slice(0, 7)
      const key = `${payment.subscriber_id}:${month}`
      const group = paymentsByMonth.get(key) ?? []
      group.push(payment)
      paymentsByMonth.set(key, group)
    }
    for (const duplicatePayments of paymentsByMonth.values()) {
      if (duplicatePayments.length < 2) continue
      const subscriber = subscriberById.get(duplicatePayments[0].subscriber_id)
      if (!subscriber) continue
      const month = duplicatePayments[0].period_month.slice(0, 7)
      const count = duplicatePayments.length
      conditions.push({
        dedupe_key: `duplicate_payment:${subscriber.id}:${month}`,
        type: 'duplicate_payment',
        severity: 'warning',
        title: 'Duplicate payment',
        message: `${subscriber.name} has ${count === 2 ? 'two' : `${count}`} payments recorded for ${monthLabel(month)} (${paymentDates(duplicatePayments)}).`,
        subscriber_id: subscriber.id,
        device_id: null,
        notification: {
          type: 'duplicate_payment',
          title: 'Possible duplicate payment',
          message: `${subscriber.name} has ${count === 2 ? 'two' : `${count}`} payments recorded for ${monthLabel(month)}.`,
          link_path: `/payments?subscriber=${subscriber.id}`,
          link_label: 'Review payments',
        },
      })
    }
  }

  if (settings.unknown_device_enabled) {
    for (const device of devices) {
      if (device.owner_type !== 'unknown') continue
      conditions.push({
        dedupe_key: `unknown_device:${device.id}`,
        type: 'unknown_device',
        severity: 'warning',
        title: 'Unknown device',
        message: `${device.device_name || device.mac_address} (${device.mac_address}) is marked as unknown.`,
        subscriber_id: null,
        device_id: device.id,
        notification: {
          type: 'unknown_device',
          title: 'Unknown device detected',
          message: `${device.device_name || device.mac_address} (${device.mac_address}) is marked as unknown.`,
          link_path: `/devices/${device.id}/edit`,
          link_label: 'View device',
        },
      })
    }
  }

  return conditions
}

export async function syncAlerts(userId: string): Promise<void> {
  const [settingsResult, subscribersResult, paymentsResult, devicesResult, openAlertsResult] =
    await Promise.all([
      supabase.from('alert_settings').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('subscribers')
        .select('id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at')
        .eq('user_id', userId),
      supabase.from('payments')
        .select('id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at')
        .eq('user_id', userId),
      supabase.from('devices')
        .select('id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at')
        .eq('user_id', userId),
      supabase.from('alerts').select('*').eq('user_id', userId).is('cleared_at', null),
    ])

  const failures = [
    settingsResult.error,
    subscribersResult.error,
    paymentsResult.error,
    devicesResult.error,
    openAlertsResult.error,
  ].filter((error): error is NonNullable<typeof error> => error !== null)
  if (failures.length) throw new Error(failures.map((error) => error.message).join(' · '))

  const settings = settingsResult.data
    ? {
      overdue_months: settingsResult.data.overdue_months,
      device_limit: settingsResult.data.device_limit,
      no_payment_enabled: settingsResult.data.no_payment_enabled,
      too_many_devices_enabled: settingsResult.data.too_many_devices_enabled,
      duplicate_payment_enabled: settingsResult.data.duplicate_payment_enabled,
      unknown_device_enabled: settingsResult.data.unknown_device_enabled,
    }
    : defaultAlertSettings
  const conditions = computeConditions(
    subscribersResult.data ?? [],
    paymentsResult.data ?? [],
    devicesResult.data ?? [],
    settings,
    new Date(),
  )
  const currentByKey = new Map(conditions.map((condition) => [condition.dedupe_key, condition]))
  const openAlerts = openAlertsResult.data ?? []
  const openByKey = new Map(openAlerts.map((alert) => [alert.dedupe_key, alert]))
  const now = new Date().toISOString()

  for (const alert of openAlerts) {
    const condition = currentByKey.get(alert.dedupe_key)
    if (condition) continue
    const update = alert.status === 'active'
      ? { cleared_at: now, status: 'resolved' as const, resolved_by: 'system' as const, resolved_at: now }
      : { cleared_at: now }
    const { error } = await supabase.from('alerts')
      .update(update)
      .eq('id', alert.id)
      .eq('user_id', userId)
    if (error) throw error
    await markAlertNotificationRead(alert.id, userId)
  }

  for (const condition of conditions) {
    const existing = openByKey.get(condition.dedupe_key)
    if (existing) {
      if (existing.status !== 'active') continue
      const changed = existing.title !== condition.title ||
        existing.message !== condition.message || existing.severity !== condition.severity
      if (!changed) continue
      const { error } = await supabase.from('alerts')
        .update({
          title: condition.title,
          message: condition.message,
          severity: condition.severity,
        })
        .eq('id', existing.id)
        .eq('user_id', userId)
      if (error) throw error
      continue
    }
    const { notification, ...alertValues } = condition
    const { data, error } = await supabase.from('alerts').insert({
      ...alertValues,
      status: 'active',
    }).select('id').single()
    if (error && error.code !== '23505') throw error
    if (data) await insertAlertNotification(data.id, notification)
  }

  const activeAlerts = openAlerts.filter((alert) =>
    alert.status === 'active' && currentByKey.has(alert.dedupe_key),
  )
  if (!activeAlerts.length) return
  const { data: existingNotifications, error: existingError } = await supabase.from('notifications')
    .select('alert_id')
    .eq('user_id', userId)
    .in('alert_id', activeAlerts.map((alert) => alert.id))
  if (existingError) throw existingError
  const notifiedAlertIds = new Set((existingNotifications ?? [])
    .map((notification) => notification.alert_id)
    .filter((id): id is string => id !== null))
  const notificationByKey = new Map(conditions.map((condition) => [
    condition.dedupe_key,
    condition.notification,
  ]))
  for (const alert of activeAlerts) {
    if (notifiedAlertIds.has(alert.id)) continue
    const notification = notificationByKey.get(alert.dedupe_key) ?? fallbackAlertNotification(alert)
    await insertAlertNotification(alert.id, notification)
  }
}

async function insertAlertNotification(alertId: string, notification: AlertNotification): Promise<void> {
  const { error } = await supabase.from('notifications').insert({
    ...notification,
    alert_id: alertId,
    read_at: null,
  })
  if (error && error.code !== '23505') throw error
}

async function markAlertNotificationRead(alertId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('alert_id', alertId)
    .eq('user_id', userId)
    .is('read_at', null)
  if (error) throw error
}

function fallbackAlertNotification(alert: Alert): AlertNotification {
  const titleByType = {
    no_payment: 'Payment overdue',
    too_many_devices: 'Device limit exceeded',
    duplicate_payment: 'Possible duplicate payment',
    unknown_device: 'Unknown device detected',
  } as const
  const linkPath = alert.device_id
    ? `/devices/${alert.device_id}/edit`
    : alert.type === 'duplicate_payment' && alert.subscriber_id
      ? `/payments?subscriber=${alert.subscriber_id}`
      : alert.subscriber_id
        ? `/subscribers/${alert.subscriber_id}`
        : null
  return {
    type: alert.type,
    title: titleByType[alert.type],
    message: alert.message,
    link_path: linkPath,
    link_label: alert.device_id ? 'View device' :
      alert.type === 'duplicate_payment' ? 'Review payments' : alert.subscriber_id ? 'View subscriber' : null,
  }
}
