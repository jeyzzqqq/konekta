import { useState } from 'react'
import type { FormEvent } from 'react'
import { X } from 'lucide-react'
import type { Subscriber } from '../../types/database.ts'

export type SubscriberFormValues = {
  name: string
  contact: string
  plan_speed_mbps: number | null
  monthly_fee: number
  due_day: number
  status: Subscriber['status']
}

type SubscriberFormDialogProps = {
  subscriber: Subscriber | null
  onClose: () => void
  onSave: (values: SubscriberFormValues) => Promise<string | null>
}

export default function SubscriberFormDialog({
  subscriber,
  onClose,
  onSave,
}: SubscriberFormDialogProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)

    try {
      const formData = new FormData(event.currentTarget)
      const result = await onSave({
        name: String(formData.get('name')).trim(),
        contact: String(formData.get('contact')).trim(),
        plan_speed_mbps: String(formData.get('plan_speed_mbps')).trim()
          ? Number(formData.get('plan_speed_mbps'))
          : null,
        monthly_fee: Number(formData.get('monthly_fee')),
        due_day: Number(formData.get('due_day')),
        status: String(formData.get('status')) as Subscriber['status'],
      })

      if (result) setError(result)
      else onClose()
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save subscriber.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="subscriber-modal-backdrop">
      <section
        aria-labelledby="subscriber-dialog-title"
        aria-modal="true"
        className="subscriber-dialog"
        role="dialog"
      >
        <header className="subscriber-dialog-header">
          <div>
            <h2 id="subscriber-dialog-title">{subscriber ? 'Edit subscriber' : 'Add subscriber'}</h2>
            <p>{subscriber ? 'Update subscriber details.' : 'Add a subscriber to your list.'}</p>
          </div>
          <button aria-label="Close dialog" className="subscriber-icon-button" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <form className="subscriber-form" onSubmit={(event) => void handleSubmit(event)}>
          <label>
            Name
            <input autoFocus maxLength={120} name="name" required defaultValue={subscriber?.name ?? ''} />
          </label>
          <label>
            Contact no.
            <input maxLength={40} name="contact" defaultValue={subscriber?.contact ?? ''} />
          </label>
          <div className="subscriber-form-row">
            <label>
              Plan speed (Mbps)
              <input
                min="0"
                name="plan_speed_mbps"
                placeholder="e.g. 20"
                step="1"
                type="number"
                defaultValue={subscriber?.plan_speed_mbps ?? ''}
              />
            </label>
            <label>
              Monthly rate (₱)
              <input
                min="0"
                name="monthly_fee"
                required
                step="0.01"
                type="number"
                defaultValue={subscriber?.monthly_fee ?? ''}
              />
            </label>
          </div>
          <div className="subscriber-form-row">
            <label>
              Due day
              <input
                max="31"
                min="1"
                name="due_day"
                required
                type="number"
                defaultValue={subscriber?.due_day ?? 1}
              />
            </label>
            <label>
              Status
              <select name="status" defaultValue={subscriber?.status ?? 'active'}>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="ended">Ended</option>
              </select>
            </label>
          </div>
          {error && <p className="subscriber-form-error" role="alert">{error}</p>}
          <footer className="subscriber-dialog-actions">
            <button className="subscriber-secondary-button" onClick={onClose} type="button">Cancel</button>
            <button className="subscriber-primary-button" disabled={saving} type="submit">
              {saving ? 'Saving…' : subscriber ? 'Save changes' : 'Add subscriber'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
