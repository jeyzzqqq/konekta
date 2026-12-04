import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PostgrestError } from '@supabase/supabase-js'
import { useAuth } from '../context/AuthContext.tsx'
import { getBillingSummary, getMonthKey } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Device, Payment, Subscriber } from '../types/database.ts'

export type DashboardData = {
  subscribers: Subscriber[]
  devices: Device[]
  payments: Payment[]
}

const emptyData: DashboardData = { subscribers: [], devices: [], payments: [] }

function isMissingTable(error: PostgrestError): boolean {
  return error.code === '42P01' || error.code === 'PGRST205'
}

async function fetchDashboardData(userId: string): Promise<{ data: DashboardData; error: string }> {
  const [subscribers, devices, payments] = await Promise.all([
    supabase
      .from('subscribers')
      .select('id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at')
      .eq('user_id', userId),
    supabase
      .from('devices')
      .select('id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at')
      .eq('user_id', userId),
    supabase
      .from('payments')
      .select('id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at')
      .eq('user_id', userId),
  ])
  const results = [subscribers, devices, payments] as const
  const failures = results
    .map((result) => result.error)
    .filter((result): result is PostgrestError => result !== null && !isMissingTable(result))
  return {
    data: {
      subscribers: subscribers.data ?? [],
      devices: devices.data ?? [],
      payments: payments.data ?? [],
    },
    error: failures.map((failure) => failure.message).join(' · '),
  }
}

export function useDashboardData(periodMonth?: string) {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [now] = useState(() => new Date())
  const [data, setData] = useState<DashboardData>(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const result = await fetchDashboardData(userId)
      setError(result.error)
      setData(result.data)
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load dashboard data.')
    }
  }, [userId])

  useEffect(() => {
    let active = true

    async function load() {
      const result = await fetchDashboardData(userId)
      if (!active) return
      setError(result.error)
      setData(result.data)
      setLoading(false)
    }

    void load().catch((loadError: unknown) => {
      if (!active) return
      setError(loadError instanceof Error ? loadError.message : 'Unable to load dashboard data.')
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [userId])

  const billingSummaryById = useMemo(
    () => new Map(data.subscribers.map((subscriber) => [
      subscriber.id,
      getBillingSummary(subscriber, data.payments, now, periodMonth ?? getMonthKey(now)),
    ] as const)),
    [data.payments, data.subscribers, now, periodMonth],
  )

  return { data, loading, error, refresh, now, billingSummaryById }
}
