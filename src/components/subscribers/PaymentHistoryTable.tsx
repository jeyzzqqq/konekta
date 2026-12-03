import { Printer } from 'lucide-react'
import { formatPaymentMethod } from '../../lib/billing.ts'
import type { Payment } from '../../types/database.ts'

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
})

function parseDate(value: string): Date | null {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function paymentMethodClass(method: Payment['method']): string {
  if (method === 'gcash') return 'bg-info-bg text-info'
  if (method === 'cash') return 'bg-primary-tint text-primary'
  return 'bg-page text-secondary'
}

type PaymentHistoryTableProps = {
  payments: Payment[]
  onPrint: (payment: Payment) => void
}

export default function PaymentHistoryTable({ payments, onPrint }: PaymentHistoryTableProps) {
  const newestFirst = [...payments].sort((left, right) =>
    right.paid_on.localeCompare(left.paid_on) || right.created_at.localeCompare(left.created_at),
  )

  if (!newestFirst.length) {
    return <p className="px-3.5 py-6 text-[10px] text-muted">No payments recorded yet</p>
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[690px] border-collapse text-left text-[10px]">
        <thead className="bg-page text-[9px] font-medium text-muted">
          <tr>
            {['Date paid', 'Month covered', 'Amount', 'Method', 'Reference no.'].map((heading) => (
              <th className="h-[31px] px-2.5 font-medium first:pl-3" key={heading} scope="col">{heading}</th>
            ))}
            <th className="px-2.5"><span className="sr-only">Receipt</span></th>
          </tr>
        </thead>
        <tbody>
          {newestFirst.map((payment) => {
            const paidOn = parseDate(payment.paid_on)
            const period = parseDate(payment.period_month)
            return (
              <tr className="border-t border-line text-secondary" key={payment.id}>
                <td className="h-[40px] px-2.5 first:pl-3">
                  {paidOn?.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) ?? '—'}
                </td>
                <td className="px-2.5">
                  {period?.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) ?? '—'}
                </td>
                <td className="px-2.5 font-semibold text-ink">{money.format(payment.amount)}</td>
                <td className="px-2.5">
                  {payment.method ? (
                    <span className={`inline-flex items-center rounded-full px-2 py-1 text-[9px] font-medium ${paymentMethodClass(payment.method)}`}>
                      {formatPaymentMethod(payment.method)}
                    </span>
                  ) : '—'}
                </td>
                <td className="px-2.5">{payment.reference_no || '—'}</td>
                <td className="px-2.5">
                  <button
                    aria-label={`Print receipt for ${payment.id.slice(0, 8)}`}
                    className="grid size-7 place-items-center rounded-md text-muted hover:bg-page hover:text-ink"
                    onClick={() => onPrint(payment)}
                    type="button"
                  >
                    <Printer aria-hidden="true" size={14} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
