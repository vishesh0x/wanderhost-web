import { Link, useParams } from 'react-router'
import { useTrip } from '@/api/guest'
import { useAuth } from '@/auth/AuthContext'
import { date as fmtDate, dateRange, dateTime, guestsLabel, inr, nightsBetween, place, plural } from '@/lib/format'
import { Button, ButtonLink, EmptyState, Icon, Logo, ReceiptLines, Skeleton } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { methodLabelCap } from '@/components/guest/helpers'

/** Printable receipt. The layout header hides in print. */
export default function ReceiptPage() {
  const { bookingId = '' } = useParams()
  const { user } = useAuth()
  const q = useTrip(bookingId)
  const t = q.data

  if (q.error)
    return <QueryError error={q.error} retry={q.refetch} notFound={{ title: 'We cannot find this receipt', text: 'The link may be old. Open your trips.' }} noAccess={{ text: 'This receipt belongs to another account.', backTo: '/trips', backLabel: 'Go to my trips' }} />
  if (!t)
    return (
      <div className="mx-auto max-w-[880px] px-4 pt-10 sm:px-8" aria-busy="true" aria-label="Loading receipt">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-8 h-24 w-1/2" />
        <Skeleton className="mt-10 h-64" />
      </div>
    )

  const b = t.booking
  const noReceipt = b.status === 'PENDING_PAYMENT' || b.status === 'DECLINED' || b.status === 'EXPIRED' || (b.status === 'REQUESTED' && b.payment.status !== 'CAPTURED')
  if (noReceipt)
    return (
      <div className="mx-auto max-w-[880px] px-4 py-12 sm:px-8">
        <EmptyState title="No receipt yet" action={<ButtonLink to={`/trips/${b.id}`}>Back to the trip</ButtonLink>}>
          We charge your payment only after the host accepts or the bank approves. The receipt shows after that.
        </EmptyState>
      </div>
    )

  const guestName = t.guest ? `${t.guest.firstName} ${t.guest.lastName}` : user ? `${user.firstName} ${user.lastName}` : ''
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const gst = b.quote.lines.find((l) => l.label.startsWith('GST'))
  const hostName = t.host ? `${t.host.firstName} ${t.host.lastName}` : ''
  const refund = b.refund

  return (
    <div className="mx-auto max-w-[880px] px-4 pb-20 pt-6 sm:px-8 print:max-w-none print:p-0">
      {/* Print: hide the app chrome, and give the page real margins so the
          receipt does not touch the paper edges. */}
      <style>{`@page { size: A4; margin: 18mm 16mm 20mm; }
@media print {
  body > div header:not(article header), footer, nav { display: none !important }
  html, body { background: #fff; font-size: 13px; }
  #main { padding: 0 !important; }
}`}</style>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={`/trips/${b.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4">
          <Icon name="chevL" size={16} />
          Back to the trip
        </Link>
        <Button icon="doc" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </div>

      <article aria-labelledby="receipt-title">
        <div className="flex items-start justify-between gap-6">
          <Logo />
          <div className="text-right">
            <p className="text-[15px] font-semibold tabular">Receipt {b.id}</p>
            <p className="text-[14px] text-ink-2">Issued {fmtDate(b.createdAt.slice(0, 10))}</p>
          </div>
        </div>

        <h1 id="receipt-title" className="text-title-1 mt-8">
          Receipt
        </h1>
        <hr className="mt-6 border-0 border-t-2 border-ink" />

        <dl className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-3 print:grid-cols-3">
          <Fact label="Guest">
            {guestName}
            <br />
            <span className="font-normal">{user?.email}</span>
          </Fact>
          <Fact label="Stay">
            {t.stay.title}, {place(t.stay)}
            <br />
            <span className="font-normal">Host: {hostName}</span>
          </Fact>
          <Fact label="Dates">
            <span className="tabular">{dateRange(b.checkIn, b.checkOut)}</span>
            <br />
            <span className="font-normal">
              {plural(nights, 'night')}, {guestsLabel(b.guests)}
            </span>
          </Fact>
          <Fact label="Payment">
            {methodLabelCap(b.payment).replace(/ending (\d+)/, '•••• $1')}
            <br />
            <span className="font-normal tabular">{dateTime(b.createdAt)}</span>
          </Fact>
          <Fact label="Booking">
            <span className="tabular">{b.id}</span>
            <br />
            <span className="font-normal">{b.status === 'REQUESTED' ? 'Request, charged when accepted' : 'Paid in full'}</span>
          </Fact>
        </dl>

        <hr className="mt-8 border-0 border-t border-hairline" />

        <div className="mt-8 max-w-[560px] print:max-w-none">
          <ReceiptLines lines={b.quote.lines} total={b.quote.total} totalLabel="Total paid" />
          {gst ? <p className="mt-4 text-[13px] text-ink-2">GST of {gst.label.replace(/\D+/g, '') || '12'}% is {inr(gst.amount)}. It applies to the stay price, the cleaning fee and extra guest fees.</p> : null}
        </div>

        {refund ? (
          <div className="mt-8 max-w-[560px] border-t border-hairline pt-6 print:max-w-none">
            <h2 className="text-title-3">Refund</h2>
            <dl className="mt-3 flex flex-col gap-2 text-[15px]">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">
                  Refunded to {methodLabelCap(b.payment).toLowerCase().replace(/ending (\d+)/, '•••• $1')}
                  <span className="text-muted"> ({refund.status === 'REFUNDED' ? `paid on ${fmtDate(refund.at.slice(0, 10))}` : 'in progress, 5 to 10 working days'})</span>
                </dt>
                <dd className="tabular font-semibold text-success">{inr(refund.amount)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-2">Kept after cancellation</dt>
                <dd className="tabular">{inr(b.quote.total - refund.amount)}</dd>
              </div>
            </dl>
          </div>
        ) : null}

        <p className="mt-10 border-t border-hairline pt-4 text-[13px] text-muted print:mt-8">WanderHost is a portfolio project. This receipt is sample data, not a tax invoice. Every price includes fees and GST.</p>
      </article>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold leading-snug">{children}</dd>
    </div>
  )
}
