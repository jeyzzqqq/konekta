import { Gamepad2, Laptop, Smartphone, Speaker, Tablet, Tv, Wifi } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Device } from '../../types/database.ts'

const deviceIcons: Record<string, LucideIcon> = {
  phone: Smartphone,
  tablet: Tablet,
  laptop: Laptop,
  tv: Tv,
  speaker: Speaker,
  'game console': Gamepad2,
  other: Wifi,
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

type SubscriberDeviceListProps = {
  devices: Device[]
  subscriberId: string
}

export default function SubscriberDeviceList({ devices, subscriberId }: SubscriberDeviceListProps) {
  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-line px-3.5 py-3">
        <h2 className="text-xs font-semibold text-ink">Devices</h2>
        <Link
          className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:text-primary-hover"
          to={`/devices/new?subscriber=${encodeURIComponent(subscriberId)}`}
        >
          + Add device
        </Link>
      </header>
      {devices.length ? (
        <ul className="divide-y divide-line px-3.5">
          {devices.map((device) => {
            const Icon = deviceIcons[(device.device_type ?? 'other').toLocaleLowerCase()] ?? Wifi
            return (
              <li className="flex min-w-0 items-center gap-2.5 py-2.5" key={device.id}>
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary-tint text-primary">
                  <Icon aria-hidden="true" size={15} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <strong className="truncate text-[10px] font-medium text-ink">{device.device_name}</strong>
                  <small className="truncate text-[9px] text-muted">
                    {device.mac_address} · {device.ip_address || '—'}
                  </small>
                </span>
                <small className="shrink-0 text-[9px] text-muted">
                  Added {formatDate(device.first_seen ?? device.created_at)}
                </small>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="px-3.5 py-5 text-[10px] text-muted">No devices yet</p>
      )}
    </section>
  )
}
