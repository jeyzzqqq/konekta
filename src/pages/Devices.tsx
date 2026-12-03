import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Gamepad2, Laptop, MoreHorizontal, Pencil, Plus, Search, Smartphone, Speaker, Tablet, Trash2, Tv, Wifi } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Toast from '../components/Toast.tsx'
import { useAuth } from '../context/AuthContext.tsx'
import { supabase } from '../lib/supabase.ts'
import type { Device, Subscriber } from '../types/database.ts'

type DeviceType = 'Phone' | 'Laptop' | 'Tablet' | 'TV' | 'Speaker' | 'Game console' | 'Other'
type DeviceTab = 'all' | 'personal' | 'subscriber' | 'unknown'
type DeviceWithOwner = Device & { ownerName: string }

const pageSize = 8
const deviceTypes: DeviceType[] = ['Phone', 'Laptop', 'Tablet', 'TV', 'Speaker', 'Game console', 'Other']
const deviceIcons: Record<DeviceType, LucideIcon> = {
  Phone: Smartphone,
  Laptop,
  Tablet,
  TV: Tv,
  Speaker,
  'Game console': Gamepad2,
  Other: Wifi,
}
const deviceFields = 'id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at'

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`
}

function localDateStamp(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function Devices() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const userId = user?.id ?? ''
  const [devices, setDevices] = useState<DeviceWithOwner[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<DeviceType | 'all'>('all')
  const [activeTab, setActiveTab] = useState<DeviceTab>('all')
  const [page, setPage] = useState(1)
  const [deleteDevice, setDeleteDevice] = useState<DeviceWithOwner | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(() => {
    const state: unknown = location.state
    if (typeof state === 'object' && state !== null && 'toastMessage' in state &&
      typeof state.toastMessage === 'string') {
      return { message: state.toastMessage, variant: 'success' }
    }
    return null
  })

  const loadDevices = useCallback(async () => {
    if (!userId) return [] as DeviceWithOwner[]
    const [deviceResult, subscriberResult] = await Promise.all([
      supabase.from('devices').select(deviceFields).eq('user_id', userId),
      supabase.from('subscribers').select('id,name').eq('user_id', userId),
    ])
    if (deviceResult.error || subscriberResult.error) {
      const failures = [deviceResult.error, subscriberResult.error]
        .filter((failure) => failure !== null)
      throw new Error(failures.map((failure) => failure.message).join(' · '))
    }
    const subscriberNames = new Map(
      (subscriberResult.data as Pick<Subscriber, 'id' | 'name'>[]).map((subscriber) => [
        subscriber.id,
        subscriber.name,
      ]),
    )
    return (deviceResult.data as Device[]).map((device) => ({
      ...device,
      ownerName: device.owner_type === 'subscriber'
        ? device.subscriber_id ? subscriberNames.get(device.subscriber_id) ?? '—' : '—'
        : device.owner_type === 'personal' ? 'Admin' : '—',
    }))
  }, [userId])

  useEffect(() => {
    let active = true
    void loadDevices().then((result) => {
      if (!active) return
      setDevices(result)
      setError('')
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load devices.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => {
      active = false
    }
  }, [loadDevices])

  useEffect(() => {
    if (!toast) return
    const timeoutId = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timeoutId)
  }, [toast])

  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  const counts = useMemo(() => ({
    all: devices.length,
    personal: devices.filter((device) => device.owner_type === 'personal').length,
    subscriber: devices.filter((device) => device.owner_type === 'subscriber').length,
    unknown: devices.filter((device) => device.owner_type === 'unknown').length,
  }), [devices])

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return devices.filter((device) => {
      const matchesTab = activeTab === 'all' || device.owner_type === activeTab
      const matchesType = typeFilter === 'all' || (device.device_type ?? 'Other') === typeFilter
      const matchesSearch = !query ||
        device.device_name.toLocaleLowerCase().includes(query) ||
        device.mac_address.toLocaleLowerCase().includes(query) ||
        (device.ip_address ?? '').toLocaleLowerCase().includes(query) ||
        device.ownerName.toLocaleLowerCase().includes(query)
      return matchesTab && matchesType && matchesSearch
    }).sort((left, right) => right.created_at.localeCompare(left.created_at))
  }, [activeTab, devices, search, typeFilter])

  const totalPages = Math.max(1, Math.ceil(filteredDevices.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const firstItem = filteredDevices.length ? (safePage - 1) * pageSize + 1 : 0
  const lastItem = Math.min(safePage * pageSize, filteredDevices.length)
  const visibleDevices = filteredDevices.slice((safePage - 1) * pageSize, safePage * pageSize)
  const tabs: { label: string; value: DeviceTab; count: number }[] = [
    { label: 'All', value: 'all', count: counts.all },
    { label: 'Home', value: 'personal', count: counts.personal },
    { label: 'Subscriber', value: 'subscriber', count: counts.subscriber },
    ...(counts.unknown > 0 ? [{ label: 'Unknown', value: 'unknown' as const, count: counts.unknown }] : []),
  ]

  function exportDevices() {
    const headings = ['device name', 'MAC address', 'IP address', 'type', 'owner', 'network', 'first seen']
    const rows = filteredDevices.map((device) => [
      device.device_name,
      device.mac_address,
      device.ip_address ?? '',
      device.device_type ?? 'Other',
      device.ownerName,
      device.owner_type === 'subscriber' ? 'Subscriber' :
        device.owner_type === 'personal' ? 'Home' : 'Unknown',
      device.first_seen ?? '',
    ])
    const csv = [headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `konekta-devices-${localDateStamp()}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function confirmDelete() {
    if (!deleteDevice || !userId) return
    setDeleting(true)
    setDeleteError('')
    try {
      const { error: deleteResult } = await supabase.from('devices')
        .delete()
        .eq('id', deleteDevice.id)
        .eq('user_id', userId)
      if (deleteResult) {
        setDeleteError(deleteResult.message)
        return
      }
      setDevices((current) => current.filter((device) => device.id !== deleteDevice.id))
      setDeleteDevice(null)
      setToast({ message: 'Device deleted', variant: 'success' })
    } catch (deleteFailure: unknown) {
      setDeleteError(deleteFailure instanceof Error ? deleteFailure.message : 'Unable to delete device.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[23px] font-semibold tracking-tight text-ink">Devices</h1>
          <p className="mt-1 text-xs text-secondary">
            {devices.length} devices · {counts.personal} home · {counts.subscriber} subscribers
            {counts.unknown > 0 ? ` · ${counts.unknown} unknown` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary hover:text-primary"
            onClick={exportDevices}
            type="button"
          >
            <Download aria-hidden="true" size={14} /> Export
          </button>
          <Link
            className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-md border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover"
            to="/devices/new"
          >
            <Plus aria-hidden="true" size={15} /> Add device
          </Link>
        </div>
      </header>

      {error && <div className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2.5 text-xs text-danger" role="alert">{error}</div>}

      <nav aria-label="Filter devices by network" className="flex flex-wrap items-center gap-1">
        {tabs.map((tab) => (
          <button
            aria-pressed={activeTab === tab.value}
            className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors ${
              activeTab === tab.value ? 'bg-primary-tint text-primary' : 'text-secondary hover:bg-surface'
            }`}
            key={tab.value}
            onClick={() => {
              setActiveTab(tab.value)
              setPage(1)
            }}
            type="button"
          >
            {tab.label} <span className="ml-1">{tab.count}</span>
          </button>
        ))}
      </nav>

      <section aria-label="Device list" className="overflow-hidden rounded-[10px] border border-line bg-surface">
        <div className="flex min-h-[56px] flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
          <label className="flex h-[34px] w-full max-w-[280px] items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-muted focus-within:border-primary">
            <Search aria-hidden="true" size={14} />
            <input
              aria-label="Search device name, MAC or IP"
              className="min-w-0 flex-1 bg-transparent text-[11px] text-ink outline-none placeholder:text-muted"
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search device name, MAC or IP"
              type="search"
              value={search}
            />
          </label>
          <label className="relative flex h-[34px] items-center rounded-md border border-line bg-surface text-ink">
            <span className="sr-only">Filter by device type</span>
            <select
              className="h-full appearance-none bg-transparent pl-2.5 pr-7 text-[11px] outline-none"
              onChange={(event) => {
                setTypeFilter(event.target.value as DeviceType | 'all')
                setPage(1)
              }}
              value={typeFilter}
            >
              <option value="all">Type: all</option>
              {deviceTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <span aria-hidden="true" className="pointer-events-none absolute right-2.5 text-[10px] text-muted">⌄</span>
          </label>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-[10px]">
            <thead className="bg-page text-[9px] font-medium text-muted">
              <tr>
                {['Device', 'MAC address', 'IP address', 'Type', 'Owner', 'Network', 'First seen'].map((heading) => (
                  <th className="h-[31px] px-2.5 font-medium first:pl-3" key={heading} scope="col">{heading}</th>
                ))}
                <th className="px-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {loading ? (
              <tbody>
                {Array.from({ length: pageSize }, (_, index) => (
                  <tr className="border-t border-line" key={index}>
                    {Array.from({ length: 8 }, (_, cell) => (
                      <td className="h-[42px] px-2.5 first:pl-3" key={cell}>
                        <span className="block h-3 w-16 animate-pulse rounded bg-line" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ) : visibleDevices.length ? (
              <tbody>
                {visibleDevices.map((device) => {
                  const type = (device.device_type && deviceTypes.includes(device.device_type as DeviceType)
                    ? device.device_type : 'Other') as DeviceType
                  const Icon = deviceIcons[type]
                  const network = device.owner_type === 'subscriber' ? 'Subscriber' :
                    device.owner_type === 'personal' ? 'Home' : 'Unknown'
                  const networkStyle = network === 'Subscriber' ? 'bg-info-bg text-info' :
                    network === 'Home' ? 'bg-primary-tint text-primary' : 'bg-warning-bg text-warning'
                  return (
                    <tr
                      className="cursor-pointer border-t border-line text-secondary hover:bg-page focus-visible:bg-page"
                      key={device.id}
                      onClick={(event) => {
                        if (event.target instanceof Element && event.target.closest('button, a, summary, details')) return
                        navigate(`/devices/${device.id}/edit`)
                      }}
                      onKeyDown={(event) => {
                        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
                          event.preventDefault()
                          navigate(`/devices/${device.id}/edit`)
                        }
                      }}
                      tabIndex={0}
                    >
                      <td className="h-[44px] px-2.5 first:pl-3">
                        <span className="inline-flex items-center gap-2">
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary-tint text-primary">
                            <Icon aria-hidden="true" size={13} />
                          </span>
                          <strong className="max-w-[150px] truncate font-medium text-ink">{device.device_name}</strong>
                        </span>
                      </td>
                      <td className="px-2.5">{device.mac_address}</td>
                      <td className="px-2.5">{device.ip_address || '—'}</td>
                      <td className="px-2.5">{device.device_type ?? 'Other'}</td>
                      <td className="px-2.5">{device.ownerName}</td>
                      <td className="px-2.5">
                        <span className={`inline-flex items-center rounded-full px-2 py-1 text-[9px] font-medium ${networkStyle}`}>
                          {network}
                        </span>
                      </td>
                      <td className="px-2.5">{formatDate(device.first_seen)}</td>
                      <td className="px-2.5">
                        <details className="relative">
                          <summary
                            aria-label={`Actions for ${device.device_name}`}
                            className="grid size-7 cursor-pointer list-none place-items-center rounded-md text-muted hover:bg-page hover:text-ink [&::-webkit-details-marker]:hidden"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <MoreHorizontal aria-hidden="true" size={16} />
                          </summary>
                          <div className="absolute right-0 top-full z-10 mt-1 min-w-28 rounded-md border border-line bg-surface p-1 shadow-lg">
                            <button
                              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-ink hover:bg-page"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open')
                                navigate(`/devices/${device.id}/edit`)
                              }}
                              type="button"
                            >
                              <Pencil aria-hidden="true" size={13} /> Edit
                            </button>
                            <button
                              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[11px] text-danger hover:bg-danger-bg"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open')
                                setDeleteError('')
                                setDeleteDevice(device)
                              }}
                              type="button"
                            >
                              <Trash2 aria-hidden="true" size={13} /> Delete
                            </button>
                          </div>
                        </details>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            ) : (
              <tbody>
                <tr>
                  <td className="h-36 px-4 text-center" colSpan={8}>
                    {devices.length === 0 ? (
                      <div className="flex flex-col items-center">
                        <strong className="text-xs font-semibold text-ink">Wala pang devices</strong>
                        <Link className="mt-3 inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover" to="/devices/new">
                          <Plus aria-hidden="true" size={14} /> Add device
                        </Link>
                      </div>
                    ) : (
                      <div>
                        <strong className="text-xs font-semibold text-ink">No devices match your search</strong>
                        <p className="mt-1 text-[11px] text-muted">Try adjusting your search or filters.</p>
                      </div>
                    )}
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>

        <footer className="flex min-h-[43px] flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-1.5 text-[9px] text-secondary">
          <span>Showing {firstItem}–{lastItem} of {filteredDevices.length}</span>
          <nav aria-label="Device list pages" className="flex items-center gap-1">
            <button
              aria-label="Previous page"
              className="grid size-[25px] place-items-center rounded-md border border-line bg-surface text-secondary hover:border-primary hover:text-primary disabled:cursor-default disabled:opacity-40"
              disabled={safePage <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            ><ChevronLeft aria-hidden="true" size={14} /></button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                aria-current={pageNumber === safePage ? 'page' : undefined}
                className={`grid size-[25px] place-items-center rounded-md border text-[9px] ${
                  pageNumber === safePage ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-secondary hover:border-primary'
                }`}
                key={pageNumber}
                onClick={() => setPage(pageNumber)}
                type="button"
              >{pageNumber}</button>
            ))}
            <button
              aria-label="Next page"
              className="grid size-[25px] place-items-center rounded-md border border-line bg-surface text-secondary hover:border-primary hover:text-primary disabled:cursor-default disabled:opacity-40"
              disabled={safePage >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              type="button"
            ><ChevronRight aria-hidden="true" size={14} /></button>
          </nav>
        </footer>
      </section>

      {toast && <div className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2.5rem))]"><Toast message={toast.message} variant={toast.variant} /></div>}

      {deleteDevice && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-5">
          <section
            aria-labelledby="delete-device-title"
            aria-modal="true"
            className="w-full max-w-[420px] rounded-xl border border-line bg-surface p-5 shadow-xl"
            role="alertdialog"
          >
            <h2 className="text-base font-semibold text-ink" id="delete-device-title">Delete {deleteDevice.device_name}?</h2>
            <p className="mt-2 text-xs leading-relaxed text-secondary">This action cannot be undone.</p>
            {deleteError && <p className="mt-3 text-xs text-danger" role="alert">{deleteError}</p>}
            <footer className="mt-5 flex justify-end gap-2">
              <button className="h-[34px] rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary" disabled={deleting} onClick={() => setDeleteDevice(null)} type="button">Cancel</button>
              <button className="h-[34px] rounded-md border border-danger bg-danger px-3 text-[11px] font-medium text-on-primary disabled:opacity-60" disabled={deleting} onClick={() => void confirmDelete()} type="button">{deleting ? 'Deleting…' : 'Delete device'}</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
