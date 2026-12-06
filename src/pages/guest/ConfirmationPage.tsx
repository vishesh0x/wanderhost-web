import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { useTrip, type TripDetail } from '@/api/guest'
import { useAuth } from '@/auth/AuthContext'
import { tripSearch } from '@/lib/searchState'
import { dateLong, dateTime, guestsLabel, inr, place } from '@/lib/format'
import { Banner, ButtonLink, DateBlock, Icon, ReceiptLines, Skeleton, Spinner, Status } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { isPaymentFailed, isPaymentPending, methodLabel, openDay } from '@/components/guest/helpers'

type View = 'processing' | 'confirmed' | 'requested' | 'failed' | 'other'

function viewOf(t: TripDetail): View {
  const b = t.booking
  if (isPaymentPending(b)) return 'processing'
  if (isPaymentFailed(b)) return 'failed'
  if (b.status === 'CONFIRMED' || b.status === 'COMPLETED') return 'confirmed'
  if (b.status === 'REQUESTED') return 'requested'
  return 'other'
}

export default function ConfirmationPage() {
  const { bookingId = '' } = useParams()
  const { user } = useAuth()
  const [poll, setPoll] = useState(true)
  const q = useTrip(bookingId, { poll })
  const trip = q.data
  const view = trip ? viewOf(trip) : null
  const started = useRef(Date.now())
  const [slow, setSlow] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Poll only while the payment has no final state.
  useEffect(() => {
    if (view && view !== 'processing') setPoll(false)
  }, [view])

  useEffect(() => {
    if (view !== 'processing') return
    const t = setTimeout(() => setSlow(true), Math.max(0, 30_000 - (Date.now() - started.current)))
    return () => clearTimeout(t)
  }, [view])

  // Move focus to the new heading when the state changes.
  useEffect(() => {
    if (view) headingRef.current?.focus({ preventScroll: true })
  }, [view])

  if (q.error)
    return <QueryError error={q.error} retry={q.refetch} notFound={{ title: 'We cannot find this booking', text: 'The link may be old. Open your trips.' }} noAccess={{ text: 'This booking belongs to another account.', backTo: '/trips', backLabel: 'Go to my trips' }} />
  if (!trip || !view) return <Loading />

  const { booking: b, stay, host, rules } = trip
  const hostName = host?.firstName ?? 'the host'
  const email = user?.email ?? ''

  const dates = (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      <DateBlock label="Check in" date={b.checkIn} time={`after ${rules.checkInAfter}`} />
      <DateBlock label="Check out" date={b.checkOut} time={`before ${rules.checkOutBefore}`} />
    </div>
  )
  const facts = (
    <dl className="mt-8 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-[16px] sm:grid-cols-[9rem_1fr]">
      <dt className="text-ink-2">Booking</dt>
      <dd className="tabular font-semibold">{b.id}</dd>
      <dt className="text-ink-2">Stay</dt>
      <dd className="font-semibold">{stay.title}</dd>
      <dt className="text-ink-2">Guests</dt>
      <dd className="font-semibold">{guestsLabel(b.guests)}</dd>
      <dt className="text-ink-2">Address</dt>
      <dd className="text-ink-2">
        We send it on {dateLong(openDay(b, rules))}, 48 hours before check-in, with the check-in steps. Until then: {place(stay)}.
      </dd>
    </dl>
  )

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
      {view === 'processing' && (
        <div role="status" aria-live="polite" className="max-w-2xl">
          <Status tone="warning">Payment in progress</Status>
          <h1 ref={headingRef} tabIndex={-1} className="text-title-1 mt-3 outline-none">
            We are confirming your payment
          </h1>
          <p className="mt-4 text-[17px] text-ink-2">This takes up to 30 seconds. Do not close this page or press Back.</p>
          <ol className="mt-8 flex flex-col gap-4 text-[16px]">
            <Step done>Dates held for you</Step>
            <Step active>Your bank approves the payment</Step>
            <Step>We confirm the booking with {hostName}</Step>
          </ol>
          <div className="mt-8 flex items-center gap-3 text-ink-2">
            <Spinner size={22} />
            <span className="text-[15px]">Checking the payment for booking <span className="tabular">{b.id}</span>.</span>
          </div>
          {slow ? (
            <Banner tone="info" className="mt-8" title="This takes longer than usual.">
              We will email you when the bank answers{email ? `, at ${email}` : ''}. You can close this page.
            </Banner>
          ) : null}
        </div>
      )}

      {view === 'confirmed' && (
        <>
          <Status tone="success">Booking confirmed</Status>
          <h1 ref={headingRef} tabIndex={-1} className="text-display mt-3 outline-none">
            Booked.
          </h1>
          <p className="mt-5 max-w-2xl text-[18px] text-ink-2">
            We sent the details to {email}. {hostName} knows you are coming.
          </p>
          <div className="mt-10 grid gap-x-14 gap-y-10 border-t border-hairline pt-10 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div>
              {dates}
              {facts}
              <Actions id={b.id} />
            </div>
            <PaidPanel trip={trip} label={`Charged to your ${methodLabel(b.payment)}`} title="You paid" />
          </div>
        </>
      )}

      {view === 'requested' && (
        <>
          <Status tone="warning">Waiting for host</Status>
          <h1 ref={headingRef} tabIndex={-1} className="text-title-1 mt-3 outline-none">
            Request sent
          </h1>
          <p className="mt-5 max-w-2xl text-[18px] text-ink-2">
            {hostName} has 24 hours to answer. We sent your request for {stay.title}. We email you when {hostName} answers.
          </p>
          <div className="mt-10 grid gap-x-14 gap-y-10 border-t border-hairline pt-10 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div>
              {dates}
              {facts}
              <div className="mt-8 max-w-prose rounded-md bg-stone px-5 py-4 text-[15px] text-ink-2">
                <p>
                  <strong className="tabular text-ink">{inr(b.quote.total)}</strong> is on hold on your {methodLabel(b.payment)}, not charged. We hold it now. We charge it only if {hostName} accepts.
                </p>
                {b.replyBy ? (
                  <p className="mt-2">
                    {hostName} can answer until <strong className="text-ink">{dateTime(b.replyBy)}</strong>. If {hostName} declines or does not answer, we remove the hold. The money stays with you.
                  </p>
                ) : null}
              </div>
              <Actions id={b.id} />
            </div>
            <PaidPanel trip={trip} label={`On hold on your ${methodLabel(b.payment)}`} title="On hold" totalLabel="On hold" />
          </div>
        </>
      )}

      {view === 'failed' && (
        <div className="max-w-2xl">
          <Status tone="error">Payment not complete</Status>
          <h1 ref={headingRef} tabIndex={-1} className="text-title-1 mt-3 outline-none">
            Payment failed
          </h1>
          <p className="mt-5 text-[18px] text-ink-2">The bank did not approve the payment. We did not charge you. Use another card or UPI.</p>
          <p className="mt-2 text-[16px] text-ink-2">
            Your trip: {stay.title}, {dateLong(b.checkIn)} to {dateLong(b.checkOut)}. If you try again in the next minutes, we keep the hold.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <ButtonLink to={`/book/${stay.id}${tripSearch({ checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests })}`} replace>
              Try again
            </ButtonLink>
            <ButtonLink to={`/stays/${stay.id}${tripSearch({ checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests })}`} variant="secondary">
              Back to the stay
            </ButtonLink>
          </div>
        </div>
      )}

      {view === 'other' && (
        <div className="max-w-2xl">
          <h1 ref={headingRef} tabIndex={-1} className="text-title-1 outline-none">
            This booking is {b.status === 'DECLINED' ? 'declined' : 'closed'}
          </h1>
          <p className="mt-4 text-[17px] text-ink-2">Open the trip to see what happened.</p>
          <ButtonLink to={`/trips/${b.id}`} className="mt-6">
            View trip
          </ButtonLink>
        </div>
      )}
    </div>
  )
}

function Actions({ id }: { id: string }) {
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <ButtonLink to={`/trips/${id}`}>View trip</ButtonLink>
      <ButtonLink to={`/trips/${id}/receipt`} variant="secondary" icon="doc">
        Receipt
      </ButtonLink>
    </div>
  )
}

function PaidPanel({ trip, title, label, totalLabel }: { trip: TripDetail; title: string; label: string; totalLabel?: string }) {
  const b = trip.booking
  return (
    <aside aria-label={title} className="self-start rounded-md bg-stone p-6">
      <h2 className="text-title-3 mb-4">{title}</h2>
      <ReceiptLines lines={b.quote.lines} total={b.quote.total} totalLabel={totalLabel ?? 'Total charged'} />
      <p className="mt-3 text-[13px] text-ink-2">{label}.</p>
    </aside>
  )
}

function Step({ children, done, active }: { children: ReactNode; done?: boolean; active?: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={
          'flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] ' +
          (done ? 'border-ink bg-ink text-white' : active ? 'border-marigold' : 'border-line')
        }
      >
        {done ? <Icon name="check" size={12} strokeWidth={3} /> : active ? <span className="size-2 animate-pulse rounded-full bg-marigold" /> : null}
      </span>
      <span className={done || active ? 'font-semibold' : 'text-ink-2'}>
        {children}
        <span className="sr-only">{done ? ', done' : active ? ', in progress' : ', waiting'}</span>
      </span>
    </li>
  )
}

function Loading() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-12 sm:px-8" aria-busy="true" aria-label="Loading booking">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-4 h-20 w-2/3" />
      <Skeleton className="mt-6 h-5 w-1/2" />
    </div>
  )
}
