import { useRef } from 'react'
import { useSearchParams } from 'react-router'
import { useTrips, type TripTab } from '@/api/guest'
import { ButtonLink, EmptyState, Skeleton, Tabs } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { TripCard } from '@/components/guest/TripCard'

const TABS: TripTab[] = ['upcoming', 'past', 'cancelled']

const EMPTY: Record<TripTab, { title: string; text: string }> = {
  upcoming: { title: 'No upcoming trips', text: 'When you book a stay, it shows here.' },
  past: { title: 'No past trips', text: 'Your finished stays show here. You can review each stay for 14 days.' },
  cancelled: { title: 'No cancelled trips', text: 'Trips that you or a host cancel show here.' },
}

export default function TripsPage() {
  const [sp, setSp] = useSearchParams()
  const raw = sp.get('tab')
  const tab: TripTab = TABS.includes(raw as TripTab) ? (raw as TripTab) : 'upcoming'
  const q = useTrips(tab)
  // Keep the last known counts, so the tabs do not blink when a tab loads.
  const counts = useRef<Record<TripTab, number> | null>(null)
  if (q.data) counts.current = q.data.counts

  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
      <h1 className="text-title-1">Trips</h1>

      <Tabs
        className="mt-8"
        label="Trips"
        value={tab}
        onChange={(v) => setSp({ tab: v }, { replace: true })}
        tabs={[
          { value: 'upcoming', label: 'Upcoming', count: counts.current?.upcoming },
          { value: 'past', label: 'Past', count: counts.current?.past },
          { value: 'cancelled', label: 'Cancelled', count: counts.current?.cancelled },
        ]}
      />

      <div role="tabpanel" aria-label={`${tab} trips`} className="mt-2">
        {q.error ? (
          <div className="mt-8">
            <QueryError error={q.error} retry={q.refetch} />
          </div>
        ) : q.isLoading ? (
          <ul aria-busy="true" aria-label="Loading trips">
            {[0, 1].map((i) => (
              <li key={i} className="grid gap-6 border-t border-hairline py-7 sm:grid-cols-[88px_minmax(0,1fr)_220px]">
                <Skeleton className="hidden h-14 w-16 sm:block" />
                <div className="space-y-3 sm:order-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-8 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-11 w-32" />
                </div>
                <Skeleton className="aspect-[3/2] sm:order-3" />
              </li>
            ))}
          </ul>
        ) : q.data && q.data.items.length === 0 ? (
          <EmptyState
            className="mt-8"
            title={EMPTY[tab].title}
            action={
              <ButtonLink to="/" variant={tab === 'upcoming' ? 'primary' : 'secondary'}>
                Find a stay
              </ButtonLink>
            }
          >
            {EMPTY[tab].text}
          </EmptyState>
        ) : (
          <ul className="border-b border-hairline">{q.data?.items.map((t) => <TripCard key={t.booking.id} trip={t} />)}</ul>
        )}
      </div>
    </div>
  )
}
