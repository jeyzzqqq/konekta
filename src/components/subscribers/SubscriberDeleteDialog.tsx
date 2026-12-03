import { useState } from 'react'
import { X } from 'lucide-react'
import type { Subscriber } from '../../types/database.ts'

type SubscriberDeleteDialogProps = {
  subscriber: Subscriber
  onClose: () => void
  onDelete: () => Promise<string | null>
}

export default function SubscriberDeleteDialog({
  subscriber,
  onClose,
  onDelete,
}: SubscriberDeleteDialogProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      const result = await onDelete()
      if (result) setError(result)
      else onClose()
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete subscriber.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="subscriber-modal-backdrop">
      <section
        aria-labelledby="delete-subscriber-dialog-title"
        aria-modal="true"
        className="subscriber-dialog"
        role="alertdialog"
      >
        <header className="subscriber-dialog-header">
          <div>
            <h2 id="delete-subscriber-dialog-title">Delete {subscriber.name}?</h2>
            <p>This action cannot be undone.</p>
          </div>
          <button
            aria-label="Close dialog"
            className="subscriber-icon-button"
            disabled={deleting}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <p className="subscriber-delete-warning">
          This will also delete this subscriber’s payment records and unassign their devices.
        </p>
        {error && <p className="subscriber-form-error" role="alert">{error}</p>}
        <footer className="subscriber-dialog-actions">
          <button className="subscriber-secondary-button" disabled={deleting} onClick={onClose} type="button">
            Cancel
          </button>
          <button
            className="subscriber-danger-button"
            disabled={deleting}
            onClick={() => void handleDelete()}
            type="button"
          >
            {deleting ? 'Deleting…' : 'Delete subscriber'}
          </button>
        </footer>
      </section>
    </div>
  )
}
