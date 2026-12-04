import { createElement, useEffect, useRef, useState } from 'react'
import {
  Bell,
  CreditCard,
  ShieldAlert,
  Smartphone,
  TriangleAlert,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAlerts } from '../../context/AlertsContext.tsx'
import { formatRelativeTime } from '../../lib/relativeTime.ts'
import type { AppNotification, NotificationType } from '../../types/database.ts'

type NotificationTab = 'all' | 'unread'

function notificationIcon(type: NotificationType): LucideIcon {
  if (type === 'no_payment') return TriangleAlert
  if (type === 'too_many_devices') return Smartphone
  if (type === 'duplicate_payment' || type === 'payment_recorded') return CreditCard
  return ShieldAlert
}

function NotificationItem({
  notification,
  onClick,
}: {
  notification: AppNotification
  onClick: (notification: AppNotification) => void
}) {
  const isPayment = notification.type === 'payment_recorded'
  const isCritical = notification.type === 'no_payment'

  return (
    <button
      aria-label={`${notification.title}. ${notification.message}${notification.link_label ? `. ${notification.link_label}` : ''}`}
      className={`relative flex w-full items-start gap-2.5 border-b border-line px-3.5 py-3 text-left last:border-b-0 hover:bg-primary-tint/60 ${
        notification.read_at === null ? 'bg-primary-tint/60' : 'bg-surface'
      }`}
      onClick={() => onClick(notification)}
      type="button"
    >
      <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${
        isCritical ? 'bg-danger-bg text-danger' :
          isPayment ? 'bg-success-bg text-success' : 'bg-warning-bg text-warning'
      }`}>
        {createElement(notificationIcon(notification.type), { 'aria-hidden': true, size: 15 })}
      </span>
      <span className="min-w-0 flex-1 pr-3">
        <span className="block text-[11px] font-semibold text-ink">{notification.title}</span>
        <span className="mt-0.5 block whitespace-normal break-words text-[10px] leading-[1.45] text-secondary">
          {notification.message}
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[9px] text-muted">{formatRelativeTime(notification.created_at)}</span>
          {notification.link_label && (
            <span className="text-[9px] font-semibold text-primary">{notification.link_label}</span>
          )}
        </span>
      </span>
      {notification.read_at === null && (
        <span aria-hidden="true" className="absolute right-3.5 top-3.5 size-1.5 rounded-full bg-primary" />
      )}
    </button>
  )
}

export default function NotificationsPanel() {
  const {
    notifications,
    unreadCount,
    notificationsLoading,
    notificationsError,
    refreshNotifications,
    markRead,
    markAllRead,
  } = useAlerts()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<NotificationTab>('all')
  const [actionError, setActionError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const previousLocationKey = useRef(location.key)
  const navigate = useNavigate()

  useEffect(() => {
    if (previousLocationKey.current === location.key) return
    previousLocationKey.current = location.key
    const timeoutId = window.setTimeout(() => setOpen(false), 0)
    return () => window.clearTimeout(timeoutId)
  }, [location.key])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const visibleNotifications = notifications.filter((notification) =>
    tab === 'all' || notification.read_at === null,
  )

  function toggle() {
    const nextOpen = !open
    setOpen(nextOpen)
    setActionError('')
    if (nextOpen) void refreshNotifications()
  }

  async function openNotification(notification: AppNotification) {
    if (notification.read_at === null) {
      try {
        await markRead(notification.id)
      } catch {
        setActionError('Could not mark notification as read.')
        setOpen(true)
        return
      }
    }
    setOpen(false)
    if (notification.link_path) navigate(notification.link_path)
  }

  async function readAll() {
    setActionError('')
    try {
      await markAllRead()
    } catch (error: unknown) {
      setActionError(error instanceof Error ? error.message : 'Could not mark notifications as read.')
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Notifications"
        className={`notification-button border bg-surface border-line text-secondary ${
          open ? 'border-primary bg-primary-tint text-primary' : ''
        }`}
        onClick={toggle}
        type="button"
      >
        <Bell aria-hidden="true" size={17} />
        {unreadCount > 0 && <span className="notification-dot" />}
      </button>

      {open && (
        <section
          aria-label="Notifications"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-40 flex max-h-[70vh] w-[340px] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-[66px] max-sm:max-h-[calc(100dvh-78px)] max-sm:w-auto"
          role="dialog"
        >
          <header className="shrink-0 border-b border-line px-3.5 pb-2.5 pt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-xs font-semibold text-ink">Notifications</h2>
              {unreadCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-tint px-2 py-1 text-[9px] font-medium text-primary">
                  <span className="size-1.5 rounded-full bg-primary" />
                  {unreadCount} unread
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div aria-label="Notification filter" className="flex items-center gap-1" role="tablist">
                {([
                  ['all', 'All'],
                  ['unread', `Unread (${unreadCount})`],
                ] as const).map(([value, label]) => (
                  <button
                    aria-selected={tab === value}
                    className={`rounded-full px-2.5 py-1 text-[9px] font-medium ${
                      tab === value ? 'bg-primary-tint text-primary' : 'text-secondary hover:bg-page'
                    }`}
                    key={value}
                    onClick={() => setTab(value)}
                    role="tab"
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {unreadCount > 0 && (
                <button
                  className="shrink-0 text-[9px] font-semibold text-primary hover:text-primary-hover"
                  onClick={() => void readAll()}
                  type="button"
                >
                  Mark all as read
                </button>
              )}
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {notificationsLoading ? (
              <div aria-label="Loading notifications" className="space-y-3 p-3.5">
                {Array.from({ length: 3 }, (_, index) => (
                  <div className="flex gap-2.5" key={index}>
                    <span className="size-8 animate-pulse rounded-lg bg-page" />
                    <span className="flex-1 space-y-1.5">
                      <span className="block h-2.5 w-32 animate-pulse rounded bg-page" />
                      <span className="block h-2 w-full animate-pulse rounded bg-page" />
                      <span className="block h-2 w-3/4 animate-pulse rounded bg-page" />
                    </span>
                  </div>
                ))}
              </div>
            ) : notificationsError ? (
              <div className="flex flex-col items-center gap-1.5 px-4 py-6 text-center">
                <p className="m-0 text-[10px] text-danger" role="alert">{notificationsError}</p>
                <button
                  className="text-[10px] font-semibold text-primary hover:text-primary-hover"
                  onClick={() => void refreshNotifications()}
                  type="button"
                >
                  Try again
                </button>
              </div>
            ) : actionError ? (
              <p className="m-0 px-3.5 py-2 text-[10px] text-danger" role="alert">{actionError}</p>
            ) : visibleNotifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="m-0 text-[11px] font-medium text-ink">
                  {tab === 'all' ? 'No notifications yet' : 'No unread notifications'}
                </p>
                {tab === 'all' && <p className="mb-0 mt-1 text-[10px] text-secondary">You're all caught up.</p>}
              </div>
            ) : (
              <ul className="m-0 list-none p-0">
                {visibleNotifications.map((notification) => (
                  <li key={notification.id}>
                    <NotificationItem notification={notification} onClick={(item) => void openNotification(item)} />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <footer className="shrink-0 border-t border-line px-3 py-2.5 text-center">
            <button
              className="text-[10px] font-semibold text-primary hover:text-primary-hover"
              onClick={() => {
                setOpen(false)
                navigate('/alerts')
              }}
              type="button"
            >
              View all alerts
            </button>
          </footer>
        </section>
      )}
    </div>
  )
}
