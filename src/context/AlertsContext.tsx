import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from './AuthContext.tsx'
import { syncAlerts } from '../lib/alerts.ts'
import { supabase } from '../lib/supabase.ts'
import type { Alert } from '../types/database.ts'

type AlertsContextValue = {
  activeCount: number
  alerts: Alert[]
  loading: boolean
  error: string
  refresh: () => Promise<void>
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
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const lastRefreshAt = useRef(0)

  const refresh = useCallback(async () => {
    if (!userId) {
      setAlerts([])
      setLoading(false)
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
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load alerts.')
    } finally {
      setLoading(false)
    }
  }, [userId])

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

  const value: AlertsContextValue = {
    activeCount: alerts.filter((alert) => alert.status === 'active').length,
    alerts,
    loading,
    error,
    refresh,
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
