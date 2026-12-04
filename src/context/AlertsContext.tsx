import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from './AuthContext.tsx'
import { syncAlerts } from '../lib/alerts.ts'
import { supabase } from '../lib/supabase.ts'
import type { Alert, AppNotification } from '../types/database.ts'

type AlertsContextValue = {
  activeCount: number
  alerts: Alert[]
  notifications: AppNotification[]
  unreadCount: number
  loading: boolean
  error: string
  notificationsLoading: boolean
  notificationsError: string
  refresh: () => Promise<void>
  refreshNotifications: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  resolve: (id: string) => Promise<void>
  dismiss: (id: string) => Promise<void>
  restore: (id: string) => Promise<void>
}

const AlertsContext = createContext<AlertsContextValue | undefined>(undefined)

type AlertsProviderProps = {
  children: ReactNode
}

export function AlertsProvider({ children }: AlertsProviderProps) {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [notificationsError, setNotificationsError] = useState('')
  const lastRefreshAt = useRef(0)

  const refreshNotifications = useCallback(async () => {
    if (!userId) {
      setNotifications([])
      setUnreadCount(0)
      setNotificationsLoading(false)
      return
    }
    setNotificationsLoading(true)
    setNotificationsError('')
    try {
      const [listResult, countResult] = await Promise.all([
        supabase.from('notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase.from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .is('read_at', null),
      ])
      const failures = [listResult.error, countResult.error]
        .filter((failure): failure is NonNullable<typeof failure> => failure !== null)
      if (failures.length) throw new Error(failures.map((failure) => failure.message).join(' · '))
      setNotifications(listResult.data ?? [])
      setUnreadCount(countResult.count ?? 0)
    } catch (loadError: unknown) {
      setNotificationsError(loadError instanceof Error
        ? loadError.message
        : 'Unable to load notifications.')
    } finally {
      setNotificationsLoading(false)
    }
  }, [userId])

  const refresh = useCallback(async () => {
    if (!userId) {
      setAlerts([])
      setNotifications([])
      setUnreadCount(0)
      setLoading(false)
      setNotificationsLoading(false)
      return
    }
    setLoading(true)
    setError('')
    lastRefreshAt.current = Date.now()
    try {
      await syncAlerts(userId)
      const { data, error: loadError } = await supabase.from('alerts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
      if (loadError) throw loadError
      setAlerts(data ?? [])
      await refreshNotifications()
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load alerts.')
    } finally {
      setLoading(false)
    }
  }, [refreshNotifications, userId])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void refresh(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [refresh])

  useEffect(() => {
    let timeoutId: number | undefined
    function onFocus() {
      if (Date.now() - lastRefreshAt.current < 60000) return
      void refresh()
    }
    function onAlertsChanged() {
      window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(() => void refresh(), 100)
    }
    window.addEventListener('focus', onFocus)
    window.addEventListener('konekta:alerts-refresh', onAlertsChanged)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('konekta:alerts-refresh', onAlertsChanged)
      window.clearTimeout(timeoutId)
    }
  }, [refresh])

  const updateAlert = useCallback(async (
    id: string,
    update: { status: 'resolved' | 'dismissed' | 'active'; resolved_by?: 'user'; resolved_at?: string | null; dismissed_at?: string | null },
  ) => {
    if (!userId) throw new Error('You must be signed in to update alerts.')
    setError('')
    const { error: updateError } = await supabase.from('alerts')
      .update(update)
      .eq('id', id)
      .eq('user_id', userId)
    if (updateError) {
      setError(updateError.message)
      throw updateError
    }
    if (update.status === 'resolved' || update.status === 'dismissed') {
      const { error: notificationError } = await supabase.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('alert_id', id)
        .eq('user_id', userId)
        .is('read_at', null)
      if (notificationError) {
        setNotificationsError(notificationError.message)
        throw notificationError
      }
    }
    await refresh()
  }, [refresh, userId])

  const resolve = useCallback((id: string) => updateAlert(id, {
    status: 'resolved',
    resolved_by: 'user',
    resolved_at: new Date().toISOString(),
  }), [updateAlert])

  const dismiss = useCallback((id: string) => updateAlert(id, {
    status: 'dismissed',
    dismissed_at: new Date().toISOString(),
  }), [updateAlert])

  const restore = useCallback((id: string) => updateAlert(id, {
    status: 'active',
    dismissed_at: null,
  }), [updateAlert])

  const markRead = useCallback(async (id: string) => {
    if (!userId) throw new Error('You must be signed in to update notifications.')
    const { error: updateError } = await supabase.from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .is('read_at', null)
    if (updateError) {
      setNotificationsError(updateError.message)
      throw updateError
    }
    await refreshNotifications()
  }, [refreshNotifications, userId])

  const markAllRead = useCallback(async () => {
    if (!userId) throw new Error('You must be signed in to update notifications.')
    const { error: updateError } = await supabase.from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('read_at', null)
    if (updateError) {
      setNotificationsError(updateError.message)
      throw updateError
    }
    await refreshNotifications()
  }, [refreshNotifications, userId])

  const value: AlertsContextValue = {
    activeCount: alerts.filter((alert) => alert.status === 'active').length,
    alerts,
    notifications,
    unreadCount,
    loading,
    error,
    notificationsLoading,
    notificationsError,
    refresh,
    refreshNotifications,
    markRead,
    markAllRead,
    resolve,
    dismiss,
    restore,
  }

  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAlerts() {
  const context = useContext(AlertsContext)
  if (!context) throw new Error('useAlerts must be used within an AlertsProvider.')
  return context
}
