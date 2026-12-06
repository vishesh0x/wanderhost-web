import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import type { StaySummary } from '@/lib/types'
import { bedsLine, place } from '@/lib/format'
import { tripSearch, type TripQuery } from '@/lib/searchState'
import { AllInPrice, PhotoBox, Rating, Skeleton, Status } from '@/components/ui'

export type TripCarry = Partial<Pick<TripQuery, 'checkIn' | 'checkOut' | 'guests'>>

/** Link to a stay that carries dates and guests forward. */
export function stayHref(id: string, trip?: TripCarry) {
  return `/stays/${id}${trip ? tripSearch({ checkIn: trip.checkIn, checkOut: trip.checkOut, guests: trip.guests }) : ''}`
}

/** Grid card: photo, title, area, rating, total all in. */
export function StayCard({ stay, trip, className, showBeds }: { stay: StaySummary; trip?: TripCarry; className?: string; showBeds?: boolean }) {
  return (
    <Link to={stayHref(stay.id, trip)} className={cn('group flex flex-col rounded-sm focus-visible:outline-offset-4', className)}>
      <div className="overflow-hidden rounded-sm">
        <div className="transition-transform duration-200 ease-out group-hover:scale-[1.02]">
          <PhotoBox photo={stay.photo} ratio="aspect-[4/3]" sizes="(min-width:1024px) 33vw, 100vw" />
        </div>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[16px] font-semibold leading-snug decoration-1 underline-offset-4 group-hover:underline">{stay.title}</h3>
        <Rating rating={stay.rating} count={stay.reviewCount} showCount={false} className="shrink-0 pt-0.5" />
      </div>
      <p className="mt-0.5 text-[14px] text-ink-2">{place(stay)}</p>
      {showBeds ? <p className="text-[14px] text-muted">{bedsLine(stay)}</p> : null}
      <AllInPrice className="mt-2.5" size="sm" total={stay.total} nights={stay.nights} nightly={stay.nightly} />
    </Link>
  )
}

export function StayCardSkeleton() {
  return (
    <div className="flex flex-col" aria-hidden="true">
      <Skeleton className="aspect-[4/3] rounded-sm" />
      <Skeleton className="mt-3 h-5 w-3/4" />
      <Skeleton className="mt-2 h-4 w-1/2" />
      <Skeleton className="mt-3 h-6 w-28" />
      <Skeleton className="mt-2 h-3 w-40" />
    </div>
  )
}

/** Search row: photo left, text middle, total right. */
export function StayRow({
  stay,
  trip,
  active,
  onHover,
}: {
  stay: StaySummary
  trip?: TripCarry
  active?: boolean
  onHover?: (id: string | null) => void
}) {
  return (
    <li
      onMouseEnter={() => onHover?.(stay.id)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={() => onHover?.(stay.id)}
      onBlur={() => onHover?.(null)}
      className={cn('border-b border-hairline transition-colors duration-150', active && 'bg-stone/50')}
    >
      <Link to={stayHref(stay.id, trip)} className="group grid grid-cols-[112px_1fr] gap-x-4 gap-y-3 px-0 py-5 sm:grid-cols-[220px_1fr_auto] sm:gap-x-6 sm:px-2">
        <div className="overflow-hidden rounded-sm sm:row-span-1">
          <div className="transition-transform duration-200 ease-out group-hover:scale-[1.02]">
            <PhotoBox photo={stay.photo} ratio="aspect-square sm:aspect-[4/3]" />
          </div>
        </div>
        <div className="flex min-w-0 flex-col">
          <p className="text-[14px] text-ink-2">
            {stay.typeLabel} in {place(stay)}
          </p>
          <h3 className="mt-0.5 font-display text-[19px] font-bold leading-snug decoration-1 underline-offset-4 group-hover:underline sm:text-[22px]">{stay.title}</h3>
          <p className="mt-1 text-[14px] text-ink-2">{bedsLine(stay)}</p>
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3">
            <Rating rating={stay.rating} count={stay.reviewCount} />
            {stay.instantBook ? <Status tone="ink" className="text-[13px]">Instant book</Status> : <Status tone="neutral" className="text-[13px]">Host approves requests</Status>}
            {stay.freeCancellation ? <span className="text-[13px] text-muted">Free cancellation</span> : null}
          </div>
        </div>
        <div className="col-span-2 flex items-end justify-between sm:col-span-1 sm:justify-end sm:self-end sm:text-right">
          <AllInPrice total={stay.total} nights={stay.nights} nightly={stay.nightly} size="lg" align="left" className="sm:min-w-[190px] sm:items-end sm:text-right" />
        </div>
      </Link>
    </li>
  )
}

export function StayRowSkeleton() {
  return (
    <li className="grid grid-cols-[112px_1fr] gap-x-4 border-b border-hairline py-5 sm:grid-cols-[220px_1fr_auto] sm:gap-x-6 sm:px-2" aria-hidden="true">
      <Skeleton className="aspect-square rounded-sm sm:aspect-[4/3]" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <div className="col-span-2 mt-3 flex flex-col items-end gap-2 sm:col-span-1 sm:mt-0 sm:self-end">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-3 w-36" />
      </div>
    </li>
  )
}
