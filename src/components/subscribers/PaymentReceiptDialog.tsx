import { Printer, X } from 'lucide-react'
import { formatPaymentMethod } from '../../lib/billing.ts'
import type { Payment, Subscriber } from '../../types/database.ts'
import './payment-receipt.css'

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })
}

type PaymentReceiptDialogProps = {
  payment: Payment
  subscriber: Subscriber
  onClose: () => void
}

export default function PaymentReceiptDialog({
  payment,
  subscriber,
  onClose,
}: PaymentReceiptDialogProps) {
  const coveredMonth = new Date(`${payment.period_month.slice(0, 10)}T00:00:00`)
  const monthLabel = Number.isNaN(coveredMonth.getTime())
    ? '—'
    : coveredMonth.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })

  return (
    <div className="subscriber-modal-backdrop">
      <section
        aria-labelledby="receipt-dialog-title"
        aria-modal="true"
        className="subscriber-dialog receipt-dialog"
        role="dialog"
      >
        <header className="subscriber-dialog-header receipt-dialog-actions">
          <div>
            <h2 id="receipt-dialog-title">Receipt</h2>
            <p>Payment receipt for {subscriber.name}.</p>
          </div>
          <button aria-label="Close dialog" className="subscriber-icon-button" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <div className="receipt-print">
          <h1 className="text-lg font-bold text-ink">Konekta</h1>
          <p className="mt-1 text-[10px] text-muted">Payment receipt</p>
          <div className="my-4 border-t border-dashed border-line" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[11px]">
            <dt className="text-muted">Receipt no.</dt>
            <dd className="text-right font-medium text-ink">{payment.id.slice(0, 8).toUpperCase()}</dd>
            <dt className="text-muted">Subscriber</dt>
            <dd className="text-right font-medium text-ink">{subscriber.name}</dd>
            <dt className="text-muted">Amount</dt>
            <dd className="text-right font-semibold text-ink">{money.format(payment.amount)}</dd>
            <dt className="text-muted">Month covered</dt>
            <dd className="text-right text-ink">{monthLabel}</dd>
            <dt className="text-muted">Date paid</dt>
            <dd className="text-right text-ink">{formatDate(payment.paid_on)}</dd>
            <dt className="text-muted">Method</dt>
            <dd className="text-right text-ink">{formatPaymentMethod(payment.method)}</dd>
            <dt className="text-muted">Reference no.</dt>
            <dd className="text-right text-ink">{payment.reference_no || '—'}</dd>
          </dl>
        </div>
        <footer className="mt-5 flex justify-end gap-2 receipt-dialog-actions">
          <button className="subscriber-secondary-button" onClick={onClose} type="button">Close</button>
          <button className="subscriber-primary-button" onClick={() => window.print()} type="button">
            <Printer aria-hidden="true" size={14} /> Print
          </button>
        </footer>
      </section>
    </div>
  )
}
