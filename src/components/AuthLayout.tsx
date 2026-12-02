import type { ReactNode } from 'react'
import { Check, Wifi } from 'lucide-react'

const features = [
  'Subscriber and device records',
  'Payments, due dates, and receipts',
  'Alerts for overdue accounts and unknown devices',
]

type AuthLayoutProps = {
  children: ReactNode
  contentWidth?: 'default' | 'wide'
}

export default function AuthLayout({ children, contentWidth = 'default' }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen bg-surface">
      <aside className="relative hidden min-h-screen w-[43%] flex-col overflow-hidden bg-primary px-12 py-11 text-on-primary lg:flex">
        <div className="relative z-10 flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-surface text-primary">
            <Wifi aria-hidden="true" size={22} strokeWidth={2.25} />
          </span>
          <span className="text-base font-semibold">Konekta</span>
        </div>

        <div className="relative z-10 flex flex-1 items-center">
          <div className="max-w-[430px]">
            <h1 className="text-3xl leading-[1.12] font-bold tracking-tight xl:text-4xl">
              Manage your WiFi business, simply.
            </h1>
            <p className="mt-4 text-sm text-on-primary/85">
              Subscribers, devices, and payments in one place.
            </p>
            <ul className="mt-5 space-y-2.5">
              {features.map((feature) => (
                <li className="flex items-center gap-2.5 text-sm" key={feature}>
                  <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-on-primary/20">
                    <Check aria-hidden="true" size={12} strokeWidth={3} />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="relative z-10 text-xs text-on-primary/80">© 2026 Konekta</p>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-[400px] w-[400px] max-w-none"
          fill="none"
          viewBox="0 0 400 400"
        >
          <circle
            cx="360"
            cy="400"
            r="85"
            stroke="var(--color-on-primary)"
            strokeOpacity="0.9"
            strokeWidth="1.5"
          />
          <circle
            cx="360"
            cy="400"
            r="140"
            stroke="var(--color-on-primary)"
            strokeOpacity="0.9"
            strokeWidth="1.5"
          />
          <circle
            cx="360"
            cy="400"
            r="195"
            stroke="var(--color-on-primary)"
            strokeOpacity="0.9"
            strokeWidth="1.5"
          />
        </svg>
      </aside>

      <section className="flex min-h-screen flex-1 items-center justify-center px-6 py-10 lg:px-12">
        <div className={`w-full ${contentWidth === 'wide' ? 'max-w-[400px]' : 'max-w-[360px]'}`}>
          <div className="mb-10 flex items-center justify-center gap-2.5 lg:hidden">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Wifi aria-hidden="true" size={22} strokeWidth={2.25} />
            </span>
            <span className="text-base font-semibold text-primary">Konekta</span>
          </div>
          {children}
        </div>
      </section>
    </main>
  )
}
