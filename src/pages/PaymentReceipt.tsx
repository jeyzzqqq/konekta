import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Download, Printer, Wifi } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.tsx'
import { formatPaymentMethod } from '../lib/billing.ts'
import { supabase } from '../lib/supabase.ts'
import type { Payment, Subscriber } from '../types/database.ts'
import '../components/subscribers/payment-receipt.css'

const BUSINESS_NAME = 'Konekta WiFi Services'
const paymentFields = 'id,user_id,receipt_no,subscriber_id,amount,paid_on,period_month,method,reference_no,notes,created_at'
const receiptMoney = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

type ReceiptData = {
  payment: Payment
  subscriber: Subscriber | null
}

function dateOnly(value: string): Date | null {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDate(value: string): string {
  return dateOnly(value)?.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }) ?? '—'
}

function formatMonth(value: string): string {
  return dateOnly(value)?.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) ?? '—'
}

function receiptNumber(payment: Payment): string {
  return `#${String(payment.receipt_no).padStart(6, '0')}`
}

function receivedByName(user: ReturnType<typeof useAuth>['user']): string {
  return (typeof user?.user_metadata.full_name === 'string' && user.user_metadata.full_name) ||
    (user?.email ? user.email.split('@')[0] : 'Admin')
}

export default function PaymentReceipt() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [receipt, setReceipt] = useState<ReceiptData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [downloading, setDownloading] = useState(false)

  const loadReceipt = useCallback(async () => {
    if (!userId || !id) {
      setReceipt(null)
      setLoading(false)
      return
    }

    setLoading(true)
    setLoadError('')
    try {
      const { data: payment, error: paymentError } = await supabase.from('payments')
        .select(paymentFields)
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle()
      if (paymentError) throw new Error(paymentError.message)
      if (!payment) {
        setReceipt(null)
        return
      }

      const { data: subscriber, error: subscriberError } = await supabase.from('subscribers')
        .select('id,user_id,name,contact,address,monthly_fee,start_date,status,notes,plan_speed_mbps,due_day,created_at')
        .eq('id', payment.subscriber_id)
        .eq('user_id', userId)
        .maybeSingle()
      if (subscriberError) throw new Error(subscriberError.message)
      setReceipt({ payment, subscriber })
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load the receipt.')
      setReceipt(null)
    } finally {
      setLoading(false)
    }
  }, [id, userId])

  useEffect(() => {
    void Promise.resolve().then(loadReceipt)
  }, [loadReceipt, retry])

  useEffect(() => {
    const savedTheme = localStorage.getItem('konekta-theme')
    if (savedTheme === 'dark' || savedTheme === 'light') {
      document.documentElement.dataset.theme = savedTheme
    }
  }, [])

  const payment = receipt?.payment
  const subscriber = receipt?.subscriber
  const subscriberName = subscriber?.name ?? 'Unknown subscriber'
  const receivedBy = receivedByName(user)
  const formattedReceiptNo = payment ? receiptNumber(payment) : ''

  async function downloadPdf() {
    if (!payment) return
    setDownloading(true)
    try {
      const { jsPDF } = await import('jspdf')
      const document = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a6' })
      const left = 12
      const right = 93
      let y = 16

      document.setFont('helvetica', 'bold')
      document.setFontSize(13)
      document.text(BUSINESS_NAME, left, y)
      y += 6
      document.setFont('helvetica', 'normal')
      document.setFontSize(9)
      document.text('Official receipt', left, y)
      document.setFont('helvetica', 'bold')
      document.text(`Receipt no. ${formattedReceiptNo}`, right, 16, { align: 'right' })
      y += 8
      document.setLineWidth(0.3)
      document.line(left, y, right, y)
      y += 8

      const rows: Array<[string, string]> = [
        ['Received from', subscriberName],
        ['Date paid', formatDate(payment.paid_on)],
        ['Month covered', formatMonth(payment.period_month)],
        ['Plan', subscriber?.plan_speed_mbps ? `${subscriber.plan_speed_mbps} Mbps` : '—'],
        ['Method', formatPaymentMethod(payment.method)],
        ['Reference no.', payment.reference_no || '—'],
      ]
      document.setFontSize(9)
      rows.forEach(([label, value]) => {
        document.setFont('helvetica', 'normal')
        document.text(label, left, y)
        document.setFont('helvetica', 'bold')
        document.text(value, right, y, { align: 'right', maxWidth: 52 })
        y += 7
      })
      y += 2
      document.line(left, y, right, y)
      y += 9
      document.setFont('helvetica', 'normal')
      document.text('Amount paid', left, y)
      document.setFont('helvetica', 'bold')
      document.setFontSize(16)
      const amount = new Intl.NumberFormat('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(payment.amount)
      document.text(`PHP ${amount}`, right, y, { align: 'right' })
      y += 12
      document.setFontSize(9)
      document.setFont('helvetica', 'bold')
      document.text('Thank you for your payment!', 52.5, y, { align: 'center' })
      y += 6
      document.setFont('helvetica', 'normal')
      document.text(`Received by: ${receivedBy}`, 52.5, y, { align: 'center' })
      document.save(`konekta-receipt-${formattedReceiptNo.slice(1)}.pdf`)
    } catch (error: unknown) {
      setLoadError(error instanceof Error ? error.message : 'Unable to generate the PDF.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <main className="min-h-screen bg-page px-4 py-8 text-ink sm:py-10">
      <div className="mx-auto w-full max-w-[340px]">
        <div className="receipt-page-actions mb-4 flex items-center justify-between gap-2">
          <Link className="inline-flex items-center gap-1.5 text-[10px] font-medium text-secondary hover:text-primary" to="/payments">
            <ArrowLeft aria-hidden="true" size={14} /> Payments
          </Link>
          <div className="flex items-center gap-1.5">
            <button className="inline-flex h-[32px] items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[10px] font-medium text-ink hover:border-primary hover:text-primary disabled:opacity-60" disabled={!payment || downloading} onClick={() => void downloadPdf()} type="button">
              <Download aria-hidden="true" size={13} /> {downloading ? 'Preparing…' : 'Download PDF'}
            </button>
            <button className="inline-flex h-[32px] items-center gap-1.5 rounded-md border border-primary bg-primary px-2.5 text-[10px] font-medium text-on-primary hover:bg-primary-hover disabled:opacity-60" disabled={!payment} onClick={() => window.print()} type="button">
              <Printer aria-hidden="true" size={13} /> Print
            </button>
          </div>
        </div>

        {loading ? (
          <section aria-label="Loading receipt" className="rounded-lg border border-line bg-surface p-7 shadow-sm">
            <div className="animate-pulse space-y-4">
              <div className="h-8 w-40 rounded bg-page" />
              <div className="h-px bg-line" />
              {Array.from({ length: 6 }, (_, index) => <div className="flex justify-between" key={index}><span className="h-3 w-20 rounded bg-page" /><span className="h-3 w-24 rounded bg-page" /></div>)}
              <div className="h-px bg-line" />
              <div className="h-7 w-32 rounded bg-page" />
            </div>
          </section>
        ) : loadError ? (
          <section className="rounded-lg border border-line bg-surface p-6 text-center shadow-sm">
            <h1 className="text-sm font-semibold text-ink">Could not load receipt</h1>
            <p className="mt-2 text-[10px] text-secondary">{loadError}</p>
            <button className="mt-4 rounded-md border border-line bg-surface px-3 py-2 text-[10px] font-medium text-ink hover:border-primary" onClick={() => { setLoading(true); setLoadError(''); setRetry((current) => current + 1) }} type="button">Try again</button>
          </section>
        ) : !payment ? (
          <section className="rounded-lg border border-line bg-surface p-6 text-center shadow-sm">
            <h1 className="text-sm font-semibold text-ink">Receipt not found</h1>
            <Link className="mt-3 inline-flex text-[10px] font-medium text-primary hover:text-primary-hover" to="/payments">Return to payments</Link>
          </section>
        ) : (
          <article className="payment-receipt-card rounded-lg border border-line bg-surface p-7 shadow-md">
            <header className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="receipt-logo grid size-8 shrink-0 place-items-center rounded-md bg-primary text-on-primary"><Wifi aria-hidden="true" size={17} /></span>
                <div className="min-w-0">
                  <h1 className="truncate text-[11px] font-semibold text-ink">{BUSINESS_NAME}</h1>
                  <p className="text-[9px] text-muted">Official receipt</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[8px] text-muted">Receipt no.</p>
                <p className="text-[10px] font-semibold text-ink">{formattedReceiptNo}</p>
              </div>
            </header>

            <div className="my-3 border-t border-dashed border-line" />

            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[10px]">
              {[
                ['Received from', subscriberName],
                ['Date paid', formatDate(payment.paid_on)],
                ['Month covered', formatMonth(payment.period_month)],
                ['Plan', subscriber?.plan_speed_mbps ? `${subscriber.plan_speed_mbps} Mbps` : '—'],
                ['Method', formatPaymentMethod(payment.method)],
                ['Reference no.', payment.reference_no || '—'],
              ].map(([label, value]) => (
                <div className="contents" key={label}>
                  <dt className="text-muted">{label}</dt>
                  <dd className="truncate text-right font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="my-3 border-t border-dashed border-line" />

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-medium text-secondary">Amount paid</span>
              <strong className="receipt-amount text-[20px] font-semibold tracking-tight text-primary">{receiptMoney.format(payment.amount)}</strong>
            </div>
            <footer className="mt-4 text-center">
              <p className="text-[10px] font-medium text-ink">Thank you for your payment!</p>
              <p className="mt-1 text-[9px] text-muted">Received by: {receivedBy}</p>
            </footer>
          </article>
        )}
      </div>
    </main>
  )
}
