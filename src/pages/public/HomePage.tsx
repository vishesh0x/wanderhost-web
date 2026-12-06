import { Seo } from '@/seo/Seo'
import { siteJsonLd } from '@/seo/site'

import { Link, useNavigate } from 'react-router'
import { useAuth } from '@/auth/AuthContext'
import { addDays, dateRange, monthName, parseDay, place, today } from '@/lib/format'
import { tripSearch, useTripQuery } from '@/lib/searchState'
import { useDestinations, useFeatured } from '@/api/public'
import { AllInPrice, Button, PhotoBox, Skeleton, TextLink } from '@/components/ui'
import { SearchBar } from '@/components/search/SearchBar'
import { QueryError } from '@/pages/system/QueryState'
import { StayCard, StayCardSkeleton, stayHref } from '@/components/public/StayCard'

/** Next Friday to Monday (3 nights). If today is Friday, it is next week. */
function nextWeekend() {
  const t = today()
  const dow = parseDay(t).getDay()
  const toFri = ((5 - dow + 7) % 7) || 7
  const checkIn = addDays(t, toFri)
  return { checkIn, checkOut: addDays(checkIn, 3) }
}

/** Same image as the hero stay's cover. Preloaded by scripts/prerender.mjs. */
const HERO_PHOTO = { id: 'hero', caption: 'Pool and garden, late afternoon', tint: '#B8C2CF', url: '/images/stays/casa-azul/1.svg' }

export default function HomePage() {
  const { trip } = useTripQuery()
  const { user, requireAuth } = useAuth()
  const nav = useNavigate()
  const hasDates = !!(trip.checkIn && trip.checkOut)
  const dates = hasDates ? { checkIn: trip.checkIn!, checkOut: trip.checkOut! } : nextWeekend()
  const guests = trip.guests.adults + trip.guests.children
  const feat = useFeatured({ ...dates, guests })
  const dest = useDestinations('')
  const month = monthName(new Date().getMonth())
  const carry = { checkIn: dates.checkIn, checkOut: dates.checkOut, guests: trip.guests }
  const searchTo = (location?: string) => `/search${tripSearch({ location: location ?? trip.location, ...carry })}`

  if (feat.error && !feat.data) return <QueryError error={feat.error} retry={() => feat.refetch()} />
  const hero = feat.data?.hero

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
      <Seo path="/" description="WanderHost is a demo short-stay rental app for India: homes, cottages and rooms with all-in prices. Built with React and Spring Boot." jsonLd={siteJsonLd()} />
      {/* Hero */}
      <section className="grid items-end gap-10 pb-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16 lg:pb-14 lg:pt-16">
        <div className="animate-fade-up">
          <h1 className="font-display text-[clamp(2.75rem,7.2vw,6.25rem)] font-extrabold leading-[0.98] text-balance">
            The price you see is the price you pay.
          </h1>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ink-2">Search homes, cottages and rooms across India. Every total already has the cleaning fee, service fee and GST in it.</p>
        </div>
        <div className="max-w-sm lg:max-w-none">
          {hero ? (
            <Link to={stayHref(hero.id, carry)} className="group block rounded-sm">
              <div className="overflow-hidden rounded-sm">
                <div className="transition-transform duration-200 ease-out group-hover:scale-[1.02]">
                  <PhotoBox photo={hero.photo} ratio="aspect-[4/5]" priority />
                </div>
              </div>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold decoration-1 underline-offset-4 group-hover:underline">{hero.title.split(',')[0]}</p>
                  <p className="text-[14px] text-ink-2">{place(hero)}</p>
                </div>
                <AllInPrice total={hero.total} nights={hero.nights} nightly={hero.nightly} size="md" align="right" />
              </div>
            </Link>
          ) : (
            // Show the hero image at once (it is the largest thing on the
            // first screen); only the text waits for the API.
            <div aria-hidden="true">
              <PhotoBox photo={HERO_PHOTO} ratio="aspect-[4/5]" priority />
              <Skeleton className="mt-3 h-10 w-full" />
            </div>
          )}
        </div>
      </section>

      <SearchBar initial={trip} className="shadow-[0_12px_32px_-16px_rgba(28,37,65,0.35)]" />

      {/* Destinations */}
      <section aria-labelledby="dest-h" className="mt-14 grid gap-6 border-t border-hairline pt-8 md:grid-cols-[260px_1fr] md:gap-10">
        <div>
          <h2 id="dest-h" className="text-title-2 text-balance">Where people go in {month}</h2>
          <p className="mt-2 text-[14px] text-ink-2">Pick a place. Your dates carry over.</p>
        </div>
        <ul className="flex flex-wrap items-baseline gap-x-8 gap-y-3">
          {dest.isPending
            ? Array.from({ length: 6 }, (_, i) => <li key={i}><Skeleton className="h-8 w-24" /></li>)
            : (dest.data ?? []).map((d) => (
                <li key={d.name}>
                  <Link to={searchTo(d.name)} className="font-display text-[clamp(1.4rem,2.2vw,1.9rem)] font-bold decoration-marigold decoration-[3px] underline-offset-[6px] transition-colors hover:underline">
                    {d.name}
                  </Link>
                </li>
              ))}
        </ul>
      </section>

      {/* Featured */}
      <section aria-labelledby="free-h" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="free-h" className="text-title-1">
            Free for <span className="tabular">{dateRange(dates.checkIn, dates.checkOut, { year: false })}</span>
          </h2>
          <TextLink to={searchTo()}>See all stays{trip.location ? ` in ${trip.location}` : ''}</TextLink>
        </div>
        {!hasDates ? <p className="mt-1 text-[14px] text-ink-2">Dates for the next weekend. Totals include all fees and GST. Pick your own dates above.</p> : <p className="mt-1 text-[14px] text-ink-2">Totals include all fees and GST.</p>}
        <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {feat.isPending
            ? Array.from({ length: 6 }, (_, i) => <StayCardSkeleton key={i} />)
            : feat.data!.featured.map((s) => <StayCard key={s.id} stay={s} trip={carry} />)}
        </div>
      </section>

      {user && feat.data?.recentlyViewed.length ? (
        <section aria-labelledby="recent-h" className="mt-16">
          <h2 id="recent-h" className="text-title-2">Recently viewed</h2>
          <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {feat.data.recentlyViewed.map((s) => <StayCard key={s.id} stay={s} trip={carry} />)}
          </div>
        </section>
      ) : null}

      {/* Become a host */}
      <section aria-labelledby="host-h" className="mb-16 mt-20 grid items-center gap-8 rounded-md bg-stone px-6 py-10 sm:px-12 sm:py-12 md:grid-cols-[1fr_auto]">
        <div>
          <h2 id="host-h" className="text-title-1 max-w-xl text-balance">Rent out a room, a cottage or a whole house</h2>
          <p className="mt-4 max-w-lg text-[16px] text-ink-2">Set your own rates and rules. We check each listing before guests see it, and we pay you 24 hours after check-in.</p>
        </div>
        <Button size="lg" onClick={() => requireAuth(() => nav('/become-a-host'), 'Log in to start your listing. After log-in, you go on to the host steps.')}>
          Start your listing
        </Button>
      </section>
    </div>
  )
}
