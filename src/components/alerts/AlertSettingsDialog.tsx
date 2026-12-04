import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.tsx'
import { defaultAlertSettings } from '../../lib/alerts.ts'
import { supabase } from '../../lib/supabase.ts'
import type { AlertSettings } from '../../types/database.ts'

type SettingsValues = Omit<AlertSettings, 'user_id' | 'updated_at'>

type AlertSettingsDialogProps = {
  onClose: () => void
  onSaved: () => Promise<void>
}

function ToggleRow({
  checked,
  label,
  onChange,
}: {
  checked: boolean
  label: string
  onChange: (enabled: boolean) => void
}) {
  return (
    <button
      aria-checked={checked}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-line transition-colors aria-checked:bg-primary"
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
      <span className="sr-only">{label}</span>
      <span className={`size-4 rounded-full bg-surface shadow-sm transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  )
}

function NumberField({
  label,
  max,
  min,
  onChange,
  value,
}: {
  label: string
  max: number
  min: number
  onChange: (value: number) => void
  value: number
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs text-secondary">
      <span>{label}</span>
      <input
        className="h-8 w-20 rounded-md border border-line bg-page px-2 text-right text-xs text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary-tint"
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        required
        type="number"
        value={value}
      />
    </label>
  )
}

export default function AlertSettingsDialog({ onClose, onSaved }: AlertSettingsDialogProps) {
  const { user } = useAuth()
  const [values, setValues] = useState<SettingsValues>(defaultAlertSettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data, error: loadError } = await supabase.from('alert_settings')
          .select('*')
          .eq('user_id', user?.id ?? '')
          .maybeSingle()
        if (!active) return
        if (loadError) {
          setLoadFailed(true)
          setError(loadError.message)
          return
        }
        if (data) {
          setValues({
            overdue_months: data.overdue_months,
            device_limit: data.device_limit,
            no_payment_enabled: data.no_payment_enabled,
            too_many_devices_enabled: data.too_many_devices_enabled,
            duplicate_payment_enabled: data.duplicate_payment_enabled,
            unknown_device_enabled: data.unknown_device_enabled,
          })
        }
      } catch (loadError: unknown) {
        if (active) {
          setLoadFailed(true)
          setError(loadError instanceof Error ? loadError.message : 'Unable to load alert settings.')
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [user?.id])

  function update<K extends keyof SettingsValues>(key: K, value: SettingsValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { error: saveError } = await supabase.from('alert_settings').upsert({
        ...values,
        updated_at: new Date().toISOString(),
      })
      if (saveError) throw saveError
      await onSaved()
      onClose()
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save alert settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
      <section
        aria-labelledby="alert-settings-title"
        aria-modal="true"
        className="w-full max-w-[440px] rounded-xl border border-line bg-surface shadow-2xl"
        role="dialog"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold text-ink" id="alert-settings-title">Alert settings</h2>
          <button
            aria-label="Close dialog"
            className="grid size-8 place-items-center rounded-md text-muted hover:bg-page hover:text-ink"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={17} />
          </button>
        </header>
        <form onSubmit={(event) => void save(event)}>
          <div className="space-y-4 px-5 py-4">
            {loading ? (
              <div aria-label="Loading alert settings" className="h-44 animate-pulse rounded-lg bg-page" />
            ) : (
              <>
                <section className="space-y-3 rounded-lg border border-line p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-semibold text-ink">No payment</h3>
                    <ToggleRow checked={values.no_payment_enabled} label="Enable no payment alerts" onChange={(value) => update('no_payment_enabled', value)} />
                  </div>
                  <NumberField
                    label={`Alert after ${values.overdue_months} months overdue`}
                    max={12}
                    min={1}
                    onChange={(value) => update('overdue_months', value)}
                    value={values.overdue_months}
                  />
                </section>
                <section className="space-y-3 rounded-lg border border-line p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-semibold text-ink">Too many devices</h3>
                    <ToggleRow checked={values.too_many_devices_enabled} label="Enable too many devices alerts" onChange={(value) => update('too_many_devices_enabled', value)} />
                  </div>
                  <NumberField
                    label={`Limit per subscriber ${values.device_limit}`}
                    max={50}
                    min={1}
                    onChange={(value) => update('device_limit', value)}
                    value={values.device_limit}
                  />
                </section>
                {([
                  ['duplicate_payment_enabled', 'Duplicate payment'],
                  ['unknown_device_enabled', 'Unknown device'],
                ] as const).map(([key, label]) => (
                  <section className="flex items-center justify-between rounded-lg border border-line p-3.5" key={key}>
                    <h3 className="text-xs font-semibold text-ink">{label}</h3>
                    <ToggleRow checked={values[key]} label={`Enable ${label.toLowerCase()} alerts`} onChange={(value) => update(key, value)} />
                  </section>
                ))}
              </>
            )}
            {error && <p className="m-0 text-xs text-danger" role="alert">{error}</p>}
          </div>
          <footer className="flex justify-end gap-2 border-t border-line px-5 py-3.5">
            <button
              className="h-9 rounded-md border border-line bg-surface px-3 text-xs font-medium text-secondary hover:bg-page"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="h-9 rounded-md bg-primary px-3.5 text-xs font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50"
              disabled={loading || saving || loadFailed}
              type="submit"
            >
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
