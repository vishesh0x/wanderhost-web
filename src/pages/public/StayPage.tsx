import { Seo } from '@/seo/Seo'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { cn } from '@/lib/cn'
import { date, dateRange, nightsBetween, place, plural } from '@/lib/format'
import { POLICY_NAMES, policyText } from '@/lib/pricing'
import { useTripQuery } from '@/lib/searchState'
import type { RatingBreakdown } from '@/lib/types'
import { useStay } from '@/api/public'
import { Avatar, Button, Icon, KeyValue, Rating, RangeCalendar, Skeleton, Status, amenityIcon, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { BookingWidget, DatesModal, MobileBookBar, useBooking } from '@/components/public/BookingWidget'
import { AreaMap } from '@/components/public/SearchMap'
import { AmenitiesModal, GalleryModal, HostLink, PhotoGrid, ReportModal, ReviewItem, ReviewsModal } from '@/components/public/StayModals'
import type { Host, Review, Stay } from '@/lib/types'

const SCORES: [keyof RatingBreakdown, string][] = [
  ['cleanliness', 'Cleanliness'],
  ['accuracy', 'Accuracy'],
  ['checkIn', 'Check-in'],
  ['communication', 'Communication'],
  ['location', 'Location'],
  ['value', 'Value'],
]

function Section({ id, title, children, className }: { id?: string; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id ?? title}-h`} className={cn('scroll-mt-24 border-t border-hairline py-9', className)}>
      <h2 id={`${id ?? title}-h`} className="text-title-2 mb-5">{title}</h2>
      {children}
    </section>
  )
}

function StaySkeleton() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 py-8 sm:px-8" aria-busy="true" aria-label="Loading the stay">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-4 h-12 w-3/4" />
      <Skeleton className="mt-4 h-4 w-1/2" />
      <Skeleton className="mt-6 aspect-[16/7] w-full" />
      <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-4"><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-5/6" /><Skeleton className="h-32 w-full" /></div>
        <Skeleton className="h-96" />
      </div>
    </div>
  )
}

export default function StayPage() {
  const { stayId = '' } = useParams()
  const q = useStay(stayId)
  if (q.isPending) return <StaySkeleton />
  if (q.error) return <QueryError error={q.error} retry={() => q.refetch()} notFound={{ title: 'We cannot find this stay', text: 'The host may have paused it. Search for other stays.' }} />
  return <StayView stay={q.data.stay} host={q.data.host} reviews={q.data.reviews} />
}

function StayView({ stay, host, reviews }: { stay: Stay; host: Host; reviews: Review[] }) {
  const { trip, update } = useTripQuery()
  const toast = useToast()
  const b = useBooking(stay, trip)
  const [gallery, setGallery] = useState<number | null>(null)
  const [amenitiesOpen, setAmenitiesOpen] = useState(false)
  const [reviewsOpen, setReviewsOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [datesOpen, setDatesOpen] = useState(false)


  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Link copied.')
    } catch {
      toast.error('We could not copy the link. Copy it from the address bar.')
    }
  }
  function goToWidget() {
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (!b.hasDates) setDatesOpen(true)
  }

  const instant = stay.availability.instantBook
  const nights = trip.checkIn && trip.checkOut ? nightsBetween(trip.checkIn, trip.checkOut) : null
  const r = stay.rules
  const paras = stay.description.split(/\n\s*\n/)
  const shownAmenities = stay.amenities.slice(0, 6)

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-28 pt-6 sm:px-8 lg:pb-16">
      <Seo path={`/stays/${stay.id}`} title={`${stay.title}, ${stay.area}, ${stay.region}`} description={`${stay.typeLabel} for ${stay.guests} guests in ${stay.area}, ${stay.region}. ${stay.description.split('\n')[0]}`} />
      <nav aria-label="Breadcrumb" className="text-[14px] text-ink-2">
        <Link to={`/search?location=${encodeURIComponent(stay.region)}`} className="underline underline-offset-4">{stay.region}</Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{stay.area}</span>
      </nav>

      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2rem,4.6vw,3.5rem)] font-extrabold leading-[1.05] text-balance">{stay.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px] text-ink-2">
            <Rating rating={stay.rating} count={stay.reviewCount} />
            <span>{stay.typeLabel} for {plural(stay.guests, 'guest')}, hosted by <HostLink id={host.id}>{host.firstName}</HostLink></span>
            {instant ? <Status tone="ink" className="text-[14px]">Instant book</Status> : <Status tone="neutral" className="text-[14px]">Host approves requests</Status>}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" icon="share" onClick={share}>Share</Button>
          <Button variant="ghost" icon="flag" onClick={() => setReportOpen(true)}>Report</Button>
        </div>
      </div>

      <div className="mt-6">
        <PhotoGrid photos={stay.photos} onOpen={setGallery} />
        {stay.photos.length > 1 ? (
          <div className="mt-3 flex justify-end">
            <Button variant="secondary" icon="grid" onClick={() => setGallery(0)}>{`Show all ${stay.photos.length} photos`}</Button>
          </div>
        ) : null}
      </div>

      <div className="mt-10 grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="max-w-prose">
            {paras.map((p, i) => <p key={i} className={cn('text-[17px] leading-relaxed', i > 0 && 'mt-4 text-[16px] text-ink-2')}>{p}</p>)}
          </div>
          <p className="mt-5 text-[14px] text-ink-2">
            {plural(stay.guests, 'guest')}, {stay.bedrooms === 0 ? 'studio' : plural(stay.bedrooms, 'bedroom')}, {plural(stay.beds, 'bed')}, {plural(stay.baths, 'bath')}
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {stay.highlights.slice(0, 3).map((h) => (
              <div key={h.title}>
                <h3 className="text-[15px] font-semibold">{h.title}</h3>
                <p className="mt-1 text-[14px] text-ink-2">{h.text}</p>
              </div>
            ))}
          </div>

          <Section id="amenities" title="What this place has" className="mt-9">
            <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {shownAmenities.map((a) => (
                <li key={a} className="flex items-center gap-3 text-[15px]"><Icon name={amenityIcon(a)} size={20} className="text-ink-2" />{a}</li>
              ))}
            </ul>
            {stay.amenities.length > 6 ? <Button variant="secondary" className="mt-6" onClick={() => setAmenitiesOpen(true)}>Show all {stay.amenities.length} amenities</Button> : null}
          </Section>

          <Section id="dates" title="Pick your dates">
            <p className="mb-6 text-[14px] text-ink-2">
              Minimum stay is {plural(stay.availability.minNights, 'night')}. Dates with a line through them are booked.
            </p>
            <RangeCalendar value={{ checkIn: trip.checkIn, checkOut: trip.checkOut }} onChange={(v) => update({ checkIn: v.checkIn, checkOut: v.checkOut })} blocked={stay.blocked} minNights={stay.availability.minNights} maxNights={stay.availability.maxNights} className="pt-8 md:pt-0" />
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[14px] text-ink-2" aria-live="polite">
                {trip.checkIn && trip.checkOut ? `${plural(nights!, 'night')}, ${dateRange(trip.checkIn, trip.checkOut)}` : trip.checkIn ? 'Now pick your check-out day.' : 'Pick your check-in day.'}
              </p>
              <Button variant="link" disabled={!trip.checkIn} onClick={() => update({ checkIn: undefined, checkOut: undefined })}>Clear dates</Button>
            </div>
          </Section>

          <Section id="rules" title="House rules">
            <KeyValue
              cols={2}
              rows={[
                { k: 'Check-in', v: `After ${r.checkInAfter}` },
                { k: 'Check-out', v: `Before ${r.checkOutBefore}` },
                { k: 'Guests', v: `${r.maxGuests} at most` },
                { k: 'Pets', v: r.petsAllowed ? `${plural(r.petsAllowed, 'pet')} allowed` : 'Not allowed' },
                { k: 'Parties', v: r.partiesAllowed ? 'Allowed' : 'Not allowed' },
                { k: 'Smoking', v: r.smokingAllowed ? 'Allowed' : 'Not allowed' },
                { k: 'Stay length', v: `${stay.availability.minNights} to ${stay.availability.maxNights} nights` },
                ...(r.quietHours ? [{ k: 'Quiet hours', v: r.quietHours }] : []),
              ]}
            />
            {r.extra ? <p className="mt-4 text-[14px] text-ink-2">{r.extra}</p> : null}
          </Section>

          <Section id="cancel" title="If you cancel">
            <p className="mb-2 text-[15px] font-semibold">{POLICY_NAMES[stay.cancellation]}</p>
            <p className="max-w-prose text-[16px] leading-relaxed text-ink-2">{policyText(stay.cancellation, trip.checkIn)}</p>
            {!trip.checkIn ? <p className="mt-2 text-[14px] text-muted">Pick dates to see the exact date and time.</p> : null}
          </Section>

          <Section id="reviews" title={stay.rating !== null ? `${stay.rating.toFixed(2)} from ${plural(stay.reviewCount, 'guest')}` : 'New. No rating yet'}>
            {stay.rating !== null && stay.ratings ? (
              <dl className="grid grid-cols-3 gap-y-6 sm:grid-cols-6">
                {SCORES.map(([k, label]) => (
                  <div key={k} className="flex flex-col-reverse justify-end border-t border-hairline pr-2 pt-3">
                    <dt className="mt-1 text-[13px] text-muted">{label}</dt>
                    <dd className="text-number text-[24px] leading-none">{stay.ratings![k].toFixed(1)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="max-w-prose text-[15px] text-ink-2">This stay has fewer than 3 reviews. We show a score after the third review.</p>
            )}
            {reviews.length ? (
              <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">
                {reviews.map((rv) => <ReviewItem key={rv.id} r={rv} />)}
              </div>
            ) : null}
            {stay.reviewCount > reviews.length ? <Button variant="secondary" className="mt-8" onClick={() => setReviewsOpen(true)}>Read all {stay.reviewCount} reviews</Button> : null}
          </Section>

          <Section id="host" title="Your host">
            <Link to={`/hosts/${host.id}`} className="group flex items-center gap-4 rounded-md border border-hairline p-4 transition-colors duration-150 hover:border-ink sm:p-5">
              <Avatar first={host.firstName} last={host.lastName} size={64} tint={host.avatarTint} />
              <div className="min-w-0 flex-1">
                <p className="text-[17px] font-semibold decoration-1 underline-offset-4 group-hover:underline">{host.firstName} {host.lastName}</p>
                <p className="text-[14px] text-ink-2">Hosting since {date(host.joinedAt).split(' ').slice(1).join(' ')}. Replies to <span className="tabular">{host.responseRate}%</span> of messages, usually in {host.responseTime}.</p>
              </div>
              <Icon name="chevR" size={20} />
            </Link>
          </Section>

          <Section id="where" title="Where you will stay">
            <AreaMap area={place(stay)} />
            <p className="mt-3 text-[14px] text-ink-2">{place(stay)}. You get the full address when the booking is confirmed.</p>
          </Section>
        </div>

        <div className="mt-2 lg:mt-0">
          <div className="lg:sticky lg:top-24">
            <BookingWidget stay={stay} trip={trip} update={update} b={b} />
            <p className="mt-3 hidden text-center text-[13px] text-muted lg:block">Prices include the service fee and GST.</p>
          </div>
        </div>
      </div>

      <MobileBookBar stay={stay} b={b} onPickDates={goToWidget} />
      <DatesModal open={datesOpen} onClose={() => setDatesOpen(false)} stay={stay} trip={trip} update={update} />
      <GalleryModal photos={stay.photos} index={gallery ?? 0} open={gallery !== null} onClose={() => setGallery(null)} onIndex={setGallery} />
      <AmenitiesModal amenities={stay.amenities} open={amenitiesOpen} onClose={() => setAmenitiesOpen(false)} />
      <ReviewsModal stay={stay} open={reviewsOpen} onClose={() => setReviewsOpen(false)} />
      <ReportModal stayId={stay.id} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  )
}
