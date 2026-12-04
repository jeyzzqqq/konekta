import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Settings } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import AlertRow from '../components/alerts/AlertRow.tsx'
import AlertSettingsDialog from '../components/alerts/AlertSettingsDialog.tsx'
import Toast from '../components/Toast.tsx'
import { useAlerts } from '../context/AlertsContext.tsx'
import type { AlertStatus } from '../types/database.ts'

type AlertTab = AlertStatus

const pageSize = 10
const tabLabels: Record<AlertTab, string> = {
  active: 'Active',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}

function isAlertTab(value: string | null): value is AlertTab {
  return value === 'active' || value === 'resolved' || value === 'dismissed'
}

function AlertSkeletonRows() {
  return (
    <ul aria-label="Loading alerts" className="divide-y divide-line">
      {Array.from({ length: 4 }, (_, index) => (
        <li className="flex items-center gap-3 px-4 py-4 sm:px-5" key={index}>
          <span className="size-9 shrink-0 animate-pulse rounded-lg bg-page" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-40 animate-pulse rounded bg-page" />
            <span className="block h-2.5 w-3/4 animate-pulse rounded bg-page" />
            <span className="block h-2 w-28 animate-pulse rounded bg-page" />
          </span>
          <span className="hidden h-8 w-28 animate-pulse rounded bg-page sm:block" />
        </li>
      ))}
    </ul>
  )
}

export default function Alerts() {
  const { activeCount, alerts, loading, error, refresh, resolve, dismiss, restore } = useAlerts()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const tab: AlertTab = isAlertTab(rawTab) ? rawTab : 'active'
  const [page, setPage] = useState(1)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null)

  useEffect(() => {
    if (!isAlertTab(rawTab)) setSearchParams({ tab: 'active' }, { replace: true })
  }, [rawTab, setSearchParams])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!toast) return
    const timeoutId = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  const counts = useMemo(() => ({
    active: alerts.filter((alert) => alert.status === 'active').length,
    resolved: alerts.filter((alert) => alert.status === 'resolved').length,
    dismissed: alerts.filter((alert) => alert.status === 'dismissed').length,
  }), [alerts])

  const tabAlerts = useMemo(() => alerts
    .filter((alert) => alert.status === tab)
    .sort((left, right) => {
      if (tab === 'active' && left.severity !== right.severity) {
        const priority = { critical: 0, warning: 1, info: 2 }
        return priority[left.severity] - priority[right.severity]
      }
      return right.created_at.localeCompare(left.created_at)
    }), [alerts, tab])

  const totalPages = Math.max(1, Math.ceil(tabAlerts.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const visibleAlerts = tabAlerts.slice((safePage - 1) * pageSize, safePage * pageSize)

  async function performAction(
    action: (id: string) => Promise<void>,
    id: string,
    successMessage: string,
  ) {
    try {
      await action(id)
      setToast({ message: successMessage, variant: 'success' })
    } catch (actionError: unknown) {
      setToast({
        message: actionError instanceof Error ? actionError.message : 'Unable to update this alert.',
        variant: 'error',
      })
    }
  }

  function changeTab(nextTab: AlertTab) {
    setPage(1)
    setSearchParams({ tab: nextTab })
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[23px] font-semibold tracking-tight text-ink">Alerts</h1>
          <p className="mt-1 text-xs text-secondary">
            {activeCount} active · {counts.resolved} resolved
          </p>
        </div>
        <button
          className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary"
          onClick={() => setSettingsOpen(true)}
          type="button"
        >
          <Settings aria-hidden="true" size={14} />
          Alert settings
        </button>
      </header>

      <section aria-label="Alerts" className="overflow-hidden rounded-[10px] border border-line bg-surface">
        <nav aria-label="Alert status" className="flex border-b border-line px-3 sm:px-4" role="tablist">
          {(['active', 'resolved', 'dismissed'] as const).map((value) => (
            <button
              aria-selected={tab === value}
              className={`relative -mb-px inline-flex h-10 items-center gap-1.5 border-b-2 px-2.5 text-[11px] font-medium sm:px-3 ${
                tab === value ? 'border-primary text-primary' : 'border-transparent text-secondary hover:text-ink'
              }`}
              key={value}
              onClick={() => changeTab(value)}
              role="tab"
              type="button"
            >
              {tabLabels[value]} ({counts[value]})
            </button>
          ))}
        </nav>

        {loading ? (
          <AlertSkeletonRows />
        ) : error ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <p className="m-0 text-xs text-danger" role="alert">{error}</p>
            <button
              className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink hover:border-primary hover:text-primary"
              onClick={() => void refresh()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : visibleAlerts.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <h2 className="m-0 text-sm font-semibold text-ink">
              {tab === 'active' ? 'No active alerts' : tab === 'resolved' ? 'No resolved alerts yet' : 'No dismissed alerts'}
            </h2>
            {tab === 'active' && <p className="mb-0 mt-1.5 text-xs text-secondary">You're all caught up.</p>}
          </div>
        ) : (
          <ul className="m-0 list-none p-0">
            {visibleAlerts.map((alert) => (
              <AlertRow
                alert={alert}
                key={alert.id}
                onDismiss={(id) => void performAction(dismiss, id, 'Alert dismissed')}
                onResolve={(id) => void performAction(resolve, id, 'Alert marked as resolved')}
                onRestore={(id) => void performAction(restore, id, 'Alert restored')}
                tab={tab}
              />
            ))}
          </ul>
        )}

        {!loading && !error && totalPages > 1 && (
          <footer className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[10px] text-muted">
            <span>
              Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, tabAlerts.length)} of {tabAlerts.length}
            </span>
            <nav aria-label="Alert list pages" className="flex items-center gap-1">
              <button
                aria-label="Previous page"
                className="grid size-7 place-items-center rounded border border-line text-secondary disabled:opacity-40"
                disabled={safePage <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                type="button"
              >
                <ChevronLeft aria-hidden="true" size={14} />
              </button>
              <span className="min-w-8 text-center">{safePage} / {totalPages}</span>
              <button
                aria-label="Next page"
                className="grid size-7 place-items-center rounded border border-line text-secondary disabled:opacity-40"
                disabled={safePage >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                type="button"
              >
                <ChevronRight aria-hidden="true" size={14} />
              </button>
            </nav>
          </footer>
        )}
      </section>

      <p className="m-0 text-[10px] text-muted">
        Alerts are detected while the app is open. They are not monitored in the background.
      </p>

      {settingsOpen && (
        <AlertSettingsDialog
          onClose={() => setSettingsOpen(false)}
          onSaved={async () => {
            await refresh()
            setToast({ message: 'Settings saved', variant: 'success' })
          }}
        />
      )}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] w-[min(360px,calc(100vw-2.5rem))]">
          <Toast message={toast.message} variant={toast.variant} />
        </div>
      )}
    </div>
  )
}
