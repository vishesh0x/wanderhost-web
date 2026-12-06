import { Link } from 'react-router'
import type { TripView } from '@/api/guest'
import { cn } from '@/lib/cn'
import { dateRange, dateTime, guestsLabel, inr, parseDay, place, plural, weekday, monthName, nightsBetween } from '@/lib/format'
import { refundPreview } from '@/lib/pricing'
import { BookingStatusTag, ButtonLink, PhotoBox } from '@/components/ui'
import { addressOpen, openDay, reviewDaysLeft, canReview } from './helpers'
import { dateLong } from '@/lib/format'

/** One trip in the list. Big start date at the left, photo at the right. */
export function TripCard({ trip }: { trip: TripView }) {
  const { booking: b, stay, host, rules, policy } = trip
  const d = parseDay(b.checkIn)
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const hostName = host?.firstName ?? 'the host'
  const requested = b.status === 'REQUESTED'
  const confirmed = b.status === 'CONFIRMED'
  const cancelled = ['CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST', 'DECLINED', 'EXPIRED'].includes(b.status)
  const canCancel = (confirmed || requested) && refundPreview(policy, b.quote).allowed
  const reviewDue = canReview(b)
  const daysLeft = reviewDaysLeft(b)

  let money: React.ReactNode
  if (requested) money = <><strong>{inr(b.quote.total)}</strong> on hold. We charge it only if {hostName} accepts.</>
  else if (cancelled) {
    const refund = b.refund?.amount ?? 0
    money = refund > 0 ? <><strong>{inr(refund)}</strong> {b.refund?.status === 'REFUNDED' ? 'refunded' : 'on its way back'}</> : <>You were not charged.</>
  } else money = <><strong>{inr(b.quote.total)}</strong> paid</>

  return (
    <li className="grid grid-cols-[1fr] gap-x-6 gap-y-4 border-t border-hairline py-7 sm:grid-cols-[88px_minmax(0,1fr)_220px] sm:gap-x-8">
      <div className="hidden sm:block">
        <p className="text-number text-[44px] leading-none">{d.getDate()}</p>
        <p className="mt-1 font-display text-[17px] font-bold">{monthName(d.getMonth())}</p>
        <p className="text-[13px] text-muted">{weekday(b.checkIn)}</p>
      </div>

      <PhotoBox photo={stay.photo} ratio="aspect-[16/9] sm:aspect-[3/2]" className="sm:order-last" />

      <div className="min-w-0">
        <BookingStatusTag status={b.status} />
        <h2 className="mt-1.5 text-[24px] font-bold leading-tight sm:text-[28px]">
          <Link to={`/trips/${b.id}`} className="hover:underline">
            {stay.title}
          </Link>
        </h2>
        <p className="mt-1 text-[15px] text-ink-2">
          <span className="sm:hidden">{dateRange(b.checkIn, b.checkOut)}. </span>
          {place(stay)}. {plural(nights, 'night')}, {guestsLabel(b.guests)}, hosted by {hostName}.
        </p>
        <p className="mt-2 text-[16px]">{money}</p>

        {requested && b.replyBy ? <p className="mt-1 text-[14px] font-semibold text-warning">{hostName} must reply by {dateTime(b.replyBy)}.</p> : null}
        {confirmed && !addressOpen(b, rules) ? <p className="mt-1 text-[14px] text-muted">The address and check-in steps come on {dateLong(openDay(b, rules))}.</p> : null}
        {b.status === 'COMPLETED' && reviewDue ? (
          <p className="mt-1 text-[14px] font-semibold text-warning">Review due, {plural(daysLeft, 'day')} left</p>
        ) : null}
        {b.status === 'DECLINED' && b.declineReason ? <p className="mt-1 text-[14px] text-ink-2">{hostName} wrote: {b.declineReason}</p> : null}

        <div className={cn('mt-4 flex flex-wrap items-center gap-x-5 gap-y-2')}>
          <ButtonLink to={`/trips/${b.id}`} variant="secondary" size="md">
            {requested ? 'View request' : 'View trip'}
          </ButtonLink>
          {reviewDue ? (
            <ButtonLink to={`/trips/${b.id}/review`} variant="primary" size="md">
              Write a review
            </ButtonLink>
          ) : null}
          {canCancel ? (
            <Link to={`/trips/${b.id}?cancel=1`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-[5px] decoration-1 hover:decoration-2">
              {requested ? 'Withdraw request' : 'Cancel trip'}
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  )
}
