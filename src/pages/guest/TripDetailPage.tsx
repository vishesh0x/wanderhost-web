import { useEffect, useMemo, useState } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { useTrip, type TripDetail } from '@/api/guest'
import { cn } from '@/lib/cn'
import { dateLong, date as fmtDate, dateTime, guestsLabel, inr, nightsBetween, place, plural } from '@/lib/format'
import { POLICY_NAMES, policyText, refundPreview } from '@/lib/pricing'
import { Banner, BookingStatusTag, Button, ButtonLink, DateBlock, Icon, ReceiptLines, Skeleton, TextLink } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { BackToTrips, CancelTripModal, ReportProblemModal } from '@/components/guest/TripModals'
import { addressOpen, addressOpensAt, canReview, checkInMoment, methodLabel, openDay, reviewCloseDay, reviewDaysLeft } from '@/components/guest/helpers'

interface Step {
  at: Date
  label: string
}

/** Past events from the booking, then what comes next. */
function buildTimeline(t: TripDetail): { when: string; label: string; state: 'done' | 'current' | 'next' }[] {
  const b = t.booking
  const steps: Step[] = b.timeline.map((e) => ({ at: new Date(e.at), label: e.label }))
  if (b.status === 'REQUESTED' && b.replyBy) steps.push({ at: new Date(b.replyBy), label: 'Host answers by' })
  if (b.status === 'CONFIRMED' || b.status === 'COMPLETED') {
    const ci = checkInMoment(b, t.rules)
    const co = new Date(`${b.checkOut}T${t.rules.checkOutBefore}:00`)
    if (b.status === 'CONFIRMED') {
      steps.push({ at: addressOpensAt(b, t.rules), label: 'Address and check-in steps' })
      steps.push({ at: ci, label: 'Check in' })
      steps.push({ at: co, label: 'Check out' })
    }
    if (b.reviewStatus === 'ELIGIBLE' || b.status === 'CONFIRMED') steps.push({ at: new Date(`${reviewCloseDay(b)}T23:59:00`), label: 'Review open until' })
  }
  steps.sort((a, c) => a.at.getTime() - c.at.getTime())
  const now = Date.now()
  let currentSet = false
  return steps.map((s) => {
    const done = s.at.getTime() <= now
    const state = done ? 'done' : !currentSet ? 'current' : 'next'
    if (!done) currentSet = true
    return { when: s.at.toDateString() === new Date().toDateString() ? 'Today' : fmtDate(s.at.toISOString().slice(0, 10)).replace(/ \d{4}$/, ''), label: s.label, state }
  })
}

function Timeline({ trip }: { trip: TripDetail }) {
  const items = useMemo(() => buildTimeline(trip), [trip])
  return (
    <ol aria-label="Trip progress" className="mt-8 flex flex-col gap-4 md:grid md:grid-flow-col md:auto-cols-fr md:gap-4">
      {items.map((it, i) => (
        <li
          key={i}
          aria-current={it.state === 'current' ? 'step' : undefined}
          className={cn(
            'border-l-[3px] pl-3 md:border-l-0 md:border-t-[3px] md:pl-0 md:pt-3',
            it.state === 'done' ? 'border-ink' : it.state === 'current' ? 'border-marigold' : 'border-line/70',
          )}
        >
          <p className="text-[13px] text-muted tabular">{it.when}</p>
          <p className={cn('text-[15px] leading-snug', it.state === 'next' ? 'text-ink-2' : 'font-semibold')}>
            {it.label}
            <span className="sr-only">{it.state === 'done' ? ', done' : it.state === 'current' ? ', next' : ', later'}</span>
          </p>
        </li>
      ))}
    </ol>
  )
}

export default function TripDetailPage() {
  const { bookingId = '' } = useParams()
  const [sp, setSp] = useSearchParams()
  const q = useTrip(bookingId)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const trip = q.data

  // The Cancel link on the trip list opens the modal here.
  useEffect(() => {
    if (sp.get('cancel') && trip) {
      setCancelOpen(true)
      setSp((p) => (p.delete('cancel'), p), { replace: true })
    }
  }, [sp, trip, setSp])

  if (q.error)
    return <QueryError error={q.error} retry={q.refetch} notFound={{ title: 'We cannot find this trip', text: 'The link may be old. Open your trips.' }} noAccess={{ text: 'This trip belongs to another account. We show no details.', backTo: '/trips', backLabel: 'Go to my trips' }} />
  if (!trip) return <DetailSkeleton />

  const { booking: b, stay, host, rules, policy } = trip
  // Payment did not finish: go to the payment status page.
  if (b.status === 'PENDING_PAYMENT') return <Navigate to={`/trips/${b.id}/confirmation`} replace />

  const hostName = host?.firstName ?? 'the host'
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const requested = b.status === 'REQUESTED'
  const confirmed = b.status === 'CONFIRMED'
  const completed = b.status === 'COMPLETED'
  const cancelled = ['CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST', 'DECLINED', 'EXPIRED'].includes(b.status)
  const preview = confirmed ? refundPreview(policy, b.quote) : null
  const open = addressOpen(b, rules)
  const reviewable = canReview(b)
  const daysLeft = reviewDaysLeft(b)
  const showReceiptLink = confirmed || completed || (cancelled && !!b.refund)
  const canReport = confirmed || completed || b.status === 'CANCELLED_BY_HOST'

  const refundStatusText =
    b.refund?.status === 'REFUNDED'
      ? `Refunded on ${fmtDate(b.refund.at.slice(0, 10))}`
      : b.refund?.status === 'FAILED'
        ? 'Refund in progress. We are fixing it. You do not need to do anything.'
        : 'On its way. It takes 5 to 10 working days.'

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-24 pt-4 sm:px-8">
      <BackToTrips />

      <header className="mt-6">
        <BookingStatusTag status={b.status} />
        <h1 className="text-title-1 mt-2">
          {stay.title}, {stay.area}
        </h1>
        <p className="mt-3 text-[17px] text-ink-2">
          Booking <span className="tabular">{b.id}</span>. {guestsLabel(b.guests)}. Hosted by {hostName}.
        </p>
      </header>

      <Timeline trip={trip} />

      {cancelled ? (
        <Banner tone={b.status === 'CANCELLED_BY_HOST' || b.status === 'DECLINED' ? 'error' : 'info'} className="mt-8" icon={false}>
          {b.status === 'CANCELLED_BY_GUEST' && 'You cancelled this trip.'}
          {b.status === 'CANCELLED_BY_HOST' && `${hostName} cancelled this trip. You get all your money back.`}
          {b.status === 'DECLINED' && `${hostName} declined your request. We removed the hold. You were not charged.${b.declineReason ? ` ${hostName} wrote: ${b.declineReason}` : ''}`}
          {b.status === 'EXPIRED' && `${hostName} did not answer in 24 hours. We removed the hold. You were not charged.`}
        </Banner>
      ) : null}

      <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <DateBlock label="Check in" date={b.checkIn} time={`after ${rules.checkInAfter}`} />
            <DateBlock label="Check out" date={b.checkOut} time={`before ${rules.checkOutBefore}`} />
            <div className="flex flex-col">
              <span className="text-[13px] text-muted">Stay</span>
              <span className="font-display text-[22px] font-bold leading-tight">{plural(nights, 'night')}</span>
              <span className="text-[14px] text-ink-2">{guestsLabel(b.guests)}</span>
            </div>
          </div>

          {confirmed || requested ? (
            <Section title="Address and check-in">
              {confirmed && open ? (
                <>
                  <p className="text-[17px] font-semibold">{trip.address}</p>
                  <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] text-ink-2">
                    <li>Arrive after {rules.checkInAfter} on {dateLong(b.checkIn)}.</li>
                    <li>Call {hostName}{host?.phone ? ` on ${host.phone}` : ''} when you are 30 minutes away.</li>
                    <li>{hostName} gives you the keys or the lockbox code.</li>
                    <li>Check out before {rules.checkOutBefore} on {dateLong(b.checkOut)}.</li>
                  </ol>
                </>
              ) : confirmed ? (
                <p className="max-w-prose text-[16px] text-ink-2">
                  You get the address and the lockbox code on {dateLong(openDay(b, rules))}, 48 hours before check-in. Until then, you see the area only: {place(stay)}.
                </p>
              ) : (
                <p className="max-w-prose text-[16px] text-ink-2">
                  You get the address after {hostName} accepts. Until then, you see the area only: {place(stay)}.
                </p>
              )}
            </Section>
          ) : null}

          {requested ? (
            <Section title="Waiting for your host">
              <p className="max-w-prose text-[16px] text-ink-2">
                {hostName} must reply by <strong className="text-ink">{b.replyBy ? dateTime(b.replyBy) : 'tomorrow'}</strong>. We hold <span className="tabular font-semibold text-ink">{inr(b.quote.total)}</span> on your {methodLabel(b.payment)}. We charge it only if {hostName} accepts.
              </p>
              {b.message ? <p className="mt-3 max-w-prose rounded-md bg-stone px-4 py-3 text-[15px] text-ink-2">You wrote: {b.message}</p> : null}
            </Section>
          ) : null}

          {confirmed || requested ? (
            <Section title={requested ? 'If you cancel the request' : 'If you cancel today'}>
              {requested ? (
                <>
                  <p className="text-number text-[40px] leading-none">{inr(0)}</p>
                  <p className="mt-1 text-[16px]">is charged to you. We remove the hold.</p>
                </>
              ) : preview?.allowed ? (
                <>
                  <p className="text-number text-[44px] leading-none text-success">{inr(preview.refund)}</p>
                  <p className="mt-1 text-[16px]">{preview.refund === preview.paid ? 'comes back to you, all of it.' : 'comes back to you.'}</p>
                </>
              ) : (
                <p className="text-[16px] font-semibold">Check-in has started. You cannot cancel.</p>
              )}
              <p className="mt-3 max-w-prose text-[15px] text-ink-2">
                <span className="font-semibold text-ink">{POLICY_NAMES[policy]}.</span> {policyText(policy, b.checkIn)}
              </p>
              {(requested || preview?.allowed) && (
                <Button variant="secondary" className="mt-4" onClick={() => setCancelOpen(true)}>
                  {requested ? 'Cancel request' : 'Cancel trip'}
                </Button>
              )}
            </Section>
          ) : null}

          {completed ? (
            <Section title="Your review">
              {trip.review ? (
                <>
                  <p className="text-[15px] text-ink-2">You wrote this on {fmtDate(trip.review.date)}.</p>
                  <p className="mt-2 flex items-center gap-1.5 font-semibold">
                    <Icon name="star" size={16} className="fill-marigold text-marigold" />
                    <span className="tabular">{trip.review.rating}</span> out of 5
                  </p>
                  <p className="mt-2 max-w-prose text-[16px]">{trip.review.text}</p>
                </>
              ) : reviewable ? (
                <>
                  <p className="text-[16px] text-ink-2">Reviews are open for 14 days after check-out. You have <strong className="text-ink">{plural(daysLeft, 'day')}</strong> left.</p>
                  <ButtonLink to={`/trips/${b.id}/review`} className="mt-4">
                    Write a review
                  </ButtonLink>
                </>
              ) : (
                <p className="max-w-prose text-[16px] text-ink-2">The review window closed on {fmtDate(reviewCloseDay(b))}. Reviews are open for 14 days after check-out.</p>
              )}
            </Section>
          ) : null}

          <Section title={`Your host, ${hostName}`}>
            {confirmed && host?.phone ? (
              <p className="text-[16px]">
                <a href={`tel:${host.phone.replace(/\s/g, '')}`} className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
                  <Icon name="phone" size={16} /> {host.phone}
                </a>
              </p>
            ) : (
              <p className="max-w-prose text-[15px] text-ink-2">
                {requested ? `You see ${hostName}'s phone number after ${hostName} accepts.` : `${hostName} hosted this stay.`}
              </p>
            )}
            {host ? (
              <p className="mt-1">
                <TextLink to={`/hosts/${host.id}`}>See {hostName}'s profile</TextLink>
              </p>
            ) : null}
          </Section>

          {canReport ? (
            <Section title="Something wrong?">
              <p className="max-w-prose text-[16px] text-ink-2">Tell us about a problem with the stay or the payment. We answer in 24 hours.</p>
              <Button variant="secondary" className="mt-4" onClick={() => setReportOpen(true)}>
                Report a problem
              </Button>
            </Section>
          ) : null}
        </div>

        <aside aria-label="Receipt" className="self-start rounded-md bg-stone p-6">
          <h2 className="text-title-3 mb-4">Receipt</h2>
          <ReceiptLines lines={b.quote.lines} total={b.quote.total} totalLabel={requested ? 'On hold' : cancelled && !b.refund ? 'Total' : 'Paid'} />
          {!(cancelled && !b.refund) ? (
            <p className="mt-3 text-[13px] text-ink-2">
              {requested ? `Held on your ${methodLabel(b.payment)}` : `Paid with ${methodLabel(b.payment)}`} on {fmtDate(b.createdAt.slice(0, 10))}.
            </p>
          ) : (
            <p className="mt-3 text-[13px] text-ink-2">You were not charged.</p>
          )}

          {b.refund ? (
            <div className="mt-5 border-t border-line/70 pt-4">
              <h3 className="text-[15px] font-semibold">Refund</h3>
              <dl className="mt-2 flex flex-col gap-2 text-[14px]">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-ink-2">To your {methodLabel(b.payment)}</dt>
                  <dd className="tabular font-semibold text-success">{inr(b.refund.amount)}</dd>
                </div>
                {b.quote.total - b.refund.amount > 0 ? (
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-ink-2">You do not get back</dt>
                    <dd className="tabular">{inr(b.quote.total - b.refund.amount)}</dd>
                  </div>
                ) : null}
              </dl>
              <p className="mt-2 text-[13px] text-ink-2">{refundStatusText}</p>
            </div>
          ) : null}

          {showReceiptLink ? (
            <ButtonLink to={`/trips/${b.id}/receipt`} variant="secondary" block icon="doc" className="mt-5">
              Download receipt
            </ButtonLink>
          ) : null}
        </aside>
      </div>

      <CancelTripModal trip={trip} open={cancelOpen} onClose={() => setCancelOpen(false)} />
      <ReportProblemModal trip={trip} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-9 border-t border-hairline pt-8">
      <h2 className="text-title-3 mb-3">{title}</h2>
      {children}
    </section>
  )
}

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-6 sm:px-8" aria-busy="true" aria-label="Loading trip">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="mt-8 h-4 w-20" />
      <Skeleton className="mt-3 h-16 w-3/4" />
      <Skeleton className="mt-8 h-14 w-full" />
      <div className="mt-10 grid gap-14 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
        <Skeleton className="h-[420px]" />
      </div>
    </div>
  )
}
