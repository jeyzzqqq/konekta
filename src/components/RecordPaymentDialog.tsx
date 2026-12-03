import { useState } from 'react'
import type { FormEvent } from 'react'
import { X } from 'lucide-react'
import './subscribers/subscribers.css'
import type { PaymentMethod, Subscriber } from '../types/database.ts'

export type RecordPaymentValues = {
  subscriber_id: string
  amount: number
  paid_on: string
  period_month: string
  method: PaymentMethod
  reference_no: string
  notes: string
}

type RecordPaymentDialogProps = {
  subscribers: Subscriber[]
  selectedSubscriber: Subscriber | null
  onClose: () => void
  onSave: (values: RecordPaymentValues) => Promise<string | null>
}

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function RecordPaymentDialog({
  subscribers,
  selectedSubscriber,
  onClose,
  onSave,
}: RecordPaymentDialogProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const today = new Date()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSaving(true)

    try {
      const formData = new FormData(event.currentTarget)
      const result = await onSave({
        subscriber_id: String(formData.get('subscriber_id')),
        amount: Number(formData.get('amount')),
        paid_on: String(formData.get('paid_on')),
        period_month: `${String(formData.get('period_month'))}-01`,
        method: String(formData.get('method')) as PaymentMethod,
        reference_no: String(formData.get('reference_no')).trim(),
        notes: String(formData.get('notes')).trim(),
      })
      if (result) setError(result)
      else onClose()
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to record payment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="subscriber-modal-backdrop">
      <section
        aria-labelledby="record-payment-dialog-title"
        aria-modal="true"
        className="subscriber-dialog"
        role="dialog"
      >
        <header className="subscriber-dialog-header">
          <div>
            <h2 id="record-payment-dialog-title">Record payment</h2>
            <p>Save a payment and the month it covers.</p>
          </div>
          <button aria-label="Close dialog" className="subscriber-icon-button" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <form className="subscriber-form" onSubmit={(event) => void handleSubmit(event)}>
          <label>
            Subscriber
            <select
              autoFocus
              name="subscriber_id"
              required
              defaultValue={selectedSubscriber?.id ?? ''}
              key={selectedSubscriber?.id ?? 'unselected'}
            >
              <option disabled value="">Select a subscriber</option>
              {subscribers.map((subscriber) => (
                <option key={subscriber.id} value={subscriber.id}>{subscriber.name}</option>
              ))}
            </select>
          </label>
          <div className="subscriber-form-row">
            <label>
              Amount (₱)
              <input min="0.01" name="amount" required step="0.01" type="number" defaultValue={selectedSubscriber?.monthly_fee ?? ''} />
            </label>
            <label>
              Paid on
              <input name="paid_on" required type="date" defaultValue={dateInputValue(today)} />
            </label>
          </div>
          <label>
            Month covered
            <input name="period_month" required type="month" defaultValue={dateInputValue(today).slice(0, 7)} />
          </label>
          <div className="subscriber-form-row">
            <label>
              Method
              <select name="method" defaultValue="cash">
                <option value="cash">Cash</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="bank">Bank transfer</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label>
              Reference no. (optional)
              <input maxLength={120} name="reference_no" />
            </label>
          </div>
          <label>
            Notes
            <input maxLength={500} name="notes" />
          </label>
          {error && <p className="subscriber-form-error" role="alert">{error}</p>}
          <footer className="subscriber-dialog-actions">
            <button className="subscriber-secondary-button" onClick={onClose} type="button">Cancel</button>
            <button className="subscriber-primary-button" disabled={saving} type="submit">
              {saving ? 'Saving…' : 'Record payment'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}
