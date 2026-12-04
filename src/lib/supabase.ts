import { createClient } from '@supabase/supabase-js'
import type { Database } from '../types/database.ts'

const alertRefreshTables = new Set(['subscribers', 'payments', 'devices', 'alert_settings', 'notifications'])

// Keep alert detection in sync with successful source-record writes from every page.
async function alertsAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const requestUrl = input instanceof Request ? input.url : String(input)
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const response = await fetch(input, init)
  const table = new URL(requestUrl, import.meta.env.VITE_SUPABASE_URL).pathname.split('/').at(-1)
  if (response.ok && method !== 'GET' && method !== 'HEAD' && alertRefreshTables.has(table ?? '') &&
    typeof window !== 'undefined') {
    window.dispatchEvent(new Event('konekta:alerts-refresh'))
  }
  return response
}

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { global: { fetch: alertsAwareFetch } },
)
