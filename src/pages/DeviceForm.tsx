import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Info } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.tsx'
import { normalizeMacAddress } from '../lib/mac.ts'
import { supabase } from '../lib/supabase.ts'
import type { Device, Subscriber } from '../types/database.ts'

type DeviceType = 'Phone' | 'Laptop' | 'Tablet' | 'TV' | 'Speaker' | 'Game console' | 'Other'
type NetworkType = Device['owner_type']
type FormValues = {
  device_name: string
  device_type: DeviceType
  mac_address: string
  ip_address: string
  owner_type: NetworkType
  subscriber_id: string
  notes: string
}

const deviceTypes: DeviceType[] = ['Phone', 'Laptop', 'Tablet', 'TV', 'Speaker', 'Game console', 'Other']
const emptyValues: FormValues = {
  device_name: '',
  device_type: 'Phone',
  mac_address: '',
  ip_address: '',
  owner_type: 'subscriber',
  subscriber_id: '',
  notes: '',
}

function isValidIPv4(value: string): boolean {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) =>
    /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255,
  )
}

function getDuplicateMessage(device: Device, subscriberName: string | undefined): string {
  const ownerName = device.subscriber_id
    ? subscriberName ?? 'Subscriber'
    : device.owner_type === 'personal' ? 'Home' : 'Unknown'
  return `MAC address already exists (${device.device_name} · ${ownerName}).`
}

function inputClass(hasError: boolean): string {
  return `h-9 w-full rounded-md border bg-surface px-2.5 text-[11px] text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary-tint ${
    hasError ? 'border-danger focus:border-danger focus:ring-danger-bg' : 'border-line'
  }`
}

export default function DeviceForm() {
  const { user } = useAuth()
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const preselectedSubscriberId = searchParams.get('subscriber') ?? ''
  const navigate = useNavigate()
  const userId = user?.id ?? ''
  const editing = Boolean(id)
  const [values, setValues] = useState<FormValues>(emptyValues)
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [loading, setLoading] = useState(true)
  const [formReady, setFormReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [macError, setMacError] = useState('')
  const [macChecking, setMacChecking] = useState(false)

  useEffect(() => {
    let active = true
    async function loadForm() {
      setLoading(true)
      if (!userId) {
        setError('You must be signed in to manage devices.')
        setLoading(false)
        return
      }
      const [subscriberResult, deviceResult] = await Promise.all([
        supabase.from('subscribers')
          .select('id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at')
          .eq('user_id', userId)
          .order('name', { ascending: true }),
        id
          ? supabase.from('devices').select('id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at')
            .eq('id', id)
            .eq('user_id', userId)
            .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ])
      if (!active) return
      if (subscriberResult.error || deviceResult.error) {
        setError([subscriberResult.error, deviceResult.error]
          .filter((failure) => failure !== null)
          .map((failure) => failure.message)
          .join(' · '))
      } else {
        setSubscribers(subscriberResult.data ?? [])
        if (!id && preselectedSubscriberId && subscriberResult.data?.some(
          (subscriber) => subscriber.id === preselectedSubscriberId && subscriber.status !== 'ended',
        )) {
          setValues({
            ...emptyValues,
            owner_type: 'subscriber',
            subscriber_id: preselectedSubscriberId,
          })
        }
        if (id && !deviceResult.data) {
          setError('This device could not be found.')
        } else if (deviceResult.data) {
          const device = deviceResult.data
          setValues({
            device_name: device.device_name,
            device_type: device.device_type && deviceTypes.includes(device.device_type as DeviceType)
              ? device.device_type as DeviceType : 'Other',
            mac_address: device.mac_address,
            ip_address: device.ip_address ?? '',
            owner_type: device.owner_type,
            subscriber_id: device.owner_type === 'subscriber' ? device.subscriber_id ?? '' : '',
            notes: device.notes ?? '',
          })
        }
        if (!id || deviceResult.data) setFormReady(true)
      }
      setLoading(false)
    }
    void loadForm().catch((loadError: unknown) => {
      if (!active) return
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the device form.')
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [id, preselectedSubscriberId, userId])

  const selectableSubscribers = useMemo(
    () => subscribers.filter((subscriber) => subscriber.status !== 'ended'),
    [subscribers],
  )
  const subscriberNames = useMemo(
    () => new Map(subscribers.map((subscriber) => [subscriber.id, subscriber.name])),
    [subscribers],
  )

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  async function findDuplicate(normalizedMac: string): Promise<Device | null> {
    if (!userId) throw new Error('You must be signed in to save a device.')
    const { data, error: lookupError } = await supabase.from('devices')
      .select('id,user_id,subscriber_id,owner_type,device_name,mac_address,ip_address,device_type,notes,first_seen,created_at')
      .eq('user_id', userId)
      .ilike('mac_address', normalizedMac)
    if (lookupError) throw lookupError
    return (data as Device[]).find((device) => device.id !== id) ?? null
  }

  async function checkMac(value: string) {
    const normalized = normalizeMacAddress(value)
    if (!normalized) {
      setMacError(value.trim() ? 'Enter a valid MAC address, e.g. AA:BB:CC:DD:EE:FF' : '')
      return
    }
    setValues((current) => ({ ...current, mac_address: normalized }))
    setMacError('')
    setError('')
    setMacChecking(true)
    try {
      const duplicate = await findDuplicate(normalized)
      if (duplicate) setMacError(getDuplicateMessage(duplicate, duplicate.subscriber_id
        ? subscriberNames.get(duplicate.subscriber_id) : undefined))
    } catch (lookupError: unknown) {
      setError(lookupError instanceof Error ? `Could not check for duplicate MAC addresses: ${lookupError.message}` :
        'Could not check for duplicate MAC addresses.')
    } finally {
      setMacChecking(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!values.device_name.trim()) {
      setError('Enter a device name.')
      return
    }
    const normalizedMac = normalizeMacAddress(values.mac_address)
    if (!normalizedMac) {
      setMacError('Enter a valid MAC address, e.g. AA:BB:CC:DD:EE:FF')
      return
    }
    if (values.ip_address.trim() && !isValidIPv4(values.ip_address.trim())) {
      setError('Enter a valid IPv4 address.')
      return
    }
    if (values.owner_type === 'subscriber' && !values.subscriber_id) {
      setError('Choose a subscriber for this device.')
      return
    }

    setSaving(true)
    setValues((current) => ({ ...current, mac_address: normalizedMac }))
    setMacError('')
    try {
      const duplicate = await findDuplicate(normalizedMac)
      if (duplicate) {
        setMacError(getDuplicateMessage(duplicate, duplicate.subscriber_id
          ? subscriberNames.get(duplicate.subscriber_id) : undefined))
        return
      }

      const deviceValues = {
        device_name: values.device_name.trim(),
        device_type: values.device_type,
        mac_address: normalizedMac,
        ip_address: values.ip_address.trim() || null,
        owner_type: values.owner_type,
        subscriber_id: values.owner_type === 'subscriber' ? values.subscriber_id : null,
        notes: values.notes.trim() || null,
      }
      const result = editing && id
        ? await supabase.from('devices').update(deviceValues).eq('id', id).eq('user_id', userId)
        : await supabase.from('devices').insert(deviceValues)
      if (result.error) {
        if (result.error.code === '23505') {
          const racedDuplicate = await findDuplicate(normalizedMac)
          setMacError(racedDuplicate
            ? getDuplicateMessage(racedDuplicate, racedDuplicate.subscriber_id
              ? subscriberNames.get(racedDuplicate.subscriber_id) : undefined)
            : 'MAC address already exists.')
          return
        }
        setError(result.error.message)
        return
      }
      navigate('/devices', {
        state: { toastMessage: editing ? 'Changes saved' : 'Device added' },
      })
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save device.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link className="inline-flex items-center gap-1.5 text-[11px] font-medium text-secondary hover:text-primary" to="/devices">
          <ArrowLeft aria-hidden="true" size={14} /> Devices
        </Link>
        <h1 className="mt-3 text-[23px] font-semibold tracking-tight text-ink">{editing ? 'Edit device' : 'Add device'}</h1>
        <p className="mt-1 text-xs text-secondary">Add a device for a subscriber or your own network.</p>
      </div>

      {error && <div className="rounded-lg border border-danger/30 bg-danger-bg px-3 py-2.5 text-xs text-danger" role="alert">{error}</div>}

      {loading ? (
        <div aria-label="Loading device form" className="h-72 animate-pulse rounded-[10px] border border-line bg-surface" />
      ) : !formReady ? (
        <div className="rounded-[10px] border border-line bg-surface p-4 text-xs text-secondary">
          The device form could not be loaded. <Link className="font-medium text-primary hover:text-primary-hover" to="/devices">Back to Devices</Link>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(230px,0.8fr)]">
          <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
            <h2 className="border-b border-line px-3.5 py-3 text-xs font-semibold text-ink">Device details</h2>
            <form onSubmit={(event) => void handleSubmit(event)}>
              <div className="grid gap-x-3 gap-y-3.5 p-3.5 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  Device name
                  <input
                    autoComplete="off"
                    className={inputClass(false)}
                    maxLength={120}
                    onChange={(event) => update('device_name', event.target.value)}
                    placeholder="iPhone 13"
                    required
                    value={values.device_name}
                  />
                </label>
                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  Type
                  <select className={inputClass(false)} onChange={(event) => update('device_type', event.target.value as DeviceType)} value={values.device_type}>
                    {deviceTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>

                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  MAC address
                  <input
                    autoComplete="off"
                    aria-describedby={macError ? 'mac-error' : undefined}
                    aria-invalid={Boolean(macError)}
                    className={inputClass(Boolean(macError))}
                    onBlur={(event) => void checkMac(event.currentTarget.value)}
                    onChange={(event) => {
                      update('mac_address', event.target.value.toUpperCase())
                      setMacError('')
                      setError('')
                    }}
                    placeholder="AA:BB:CC:DD:EE:FF"
                    required
                    value={values.mac_address}
                  />
                  {macError && <span className="text-[10px] text-danger" id="mac-error" role="alert">{macError}</span>}
                  {!macError && macChecking && <span className="text-[10px] text-muted">Checking MAC address…</span>}
                </label>
                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  IP address
                  <input
                    autoComplete="off"
                    className={inputClass(false)}
                    inputMode="decimal"
                    onChange={(event) => {
                      update('ip_address', event.target.value)
                      setError('')
                    }}
                    placeholder="192.168.50.21"
                    value={values.ip_address}
                  />
                </label>

                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  Network
                  <select
                    className={inputClass(false)}
                    onChange={(event) => {
                      const ownerType = event.target.value as NetworkType
                      setValues((current) => ({
                        ...current,
                        owner_type: ownerType,
                        subscriber_id: ownerType === 'subscriber' ? current.subscriber_id : '',
                      }))
                      setError('')
                    }}
                    value={values.owner_type}
                  >
                    <option value="subscriber">Subscriber</option>
                    <option value="personal">Home</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary">
                  Subscriber
                  <select
                    className={inputClass(false)}
                    disabled={values.owner_type !== 'subscriber'}
                    onChange={(event) => {
                      update('subscriber_id', event.target.value)
                      setError('')
                    }}
                    required={values.owner_type === 'subscriber'}
                    value={values.subscriber_id}
                  >
                    <option value="">Select a subscriber</option>
                    {values.subscriber_id && !selectableSubscribers.some((subscriber) =>
                      subscriber.id === values.subscriber_id,
                    ) && (
                      <option disabled value={values.subscriber_id}>
                        {subscriberNames.get(values.subscriber_id) ?? 'Former subscriber'}
                      </option>
                    )}
                    {selectableSubscribers.map((subscriber) => (
                      <option key={subscriber.id} value={subscriber.id}>{subscriber.name}</option>
                    ))}
                  </select>
                  <span className="text-[9px] font-normal text-muted">Leave empty for Home devices</span>
                </label>

                <label className="flex min-w-0 flex-col gap-1.5 text-[10px] font-medium text-secondary sm:col-span-2">
                  Notes
                  <textarea
                    className="min-h-[82px] w-full resize-y rounded-md border border-line bg-surface px-2.5 py-2 text-[11px] text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary-tint"
                    maxLength={2000}
                    onChange={(event) => update('notes', event.target.value)}
                    placeholder="Optional notes"
                    value={values.notes}
                  />
                </label>
              </div>
              <footer className="flex justify-end gap-2 border-t border-line px-3.5 py-2.5">
                <Link className="inline-flex h-[34px] items-center rounded-md border border-line bg-surface px-3 text-[11px] font-medium text-ink hover:border-primary" to="/devices">Cancel</Link>
                <button className="h-[34px] rounded-md border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary hover:bg-primary-hover disabled:cursor-wait disabled:opacity-70" disabled={saving || macChecking || Boolean(macError)} type="submit">
                  {saving ? 'Saving…' : 'Save device'}
                </button>
              </footer>
            </form>
          </section>

          <aside className="overflow-hidden rounded-[10px] border border-line bg-surface">
            <h2 className="border-b border-line px-3.5 py-3 text-xs font-semibold text-ink">MAC address format</h2>
            <div className="space-y-3 p-3.5">
              <strong className="block text-[11px] font-semibold text-ink">AA:BB:CC:DD:EE:FF</strong>
              <p className="text-[10px] leading-relaxed text-secondary">
                Six pairs of letters or numbers, separated by colons. Find it in the device&apos;s WiFi settings.
              </p>
              <div className="flex items-start gap-2 rounded-md bg-primary-tint px-2.5 py-2 text-[9px] leading-relaxed text-secondary">
                <Info aria-hidden="true" className="mt-0.5 shrink-0 text-primary" size={13} />
                <span>Choose Home if this is your own device, and leave the subscriber field empty.</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
