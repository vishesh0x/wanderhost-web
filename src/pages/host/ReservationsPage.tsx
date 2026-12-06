import { Link, useSearchParams } from 'react-router'
import { useReservations, type ReservationRow, type ReservationTab } from '@/api/host'
import { HostStatus, ReplyBy, RequestButtons, VerifiedDot, guestName, guestTotal } from '@/components/host/bits'
import { ButtonLink, EmptyState, PageTitle, SelectField, Skeleton, Tabs } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { dateRange, inr, plural } from '@/lib/format'

const TABS: { value: ReservationTab; label: string }[] = [
  { value: 'requests', label: 'Requests' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'cancelled', label: 'Cancelled' },
]

const EMPTY: Record<ReservationTab, string> = {
  requests: 'No guest waits for a reply. New requests show here.',
  upcoming: 'No guest has a confirmed booking that starts soon. New bookings show here.',
  past: 'No stay is finished yet. Completed stays show here.',
  cancelled: 'No booking is cancelled or declined.',
}

export default function ReservationsPage() {
  const [sp, setSp] = useSearchParams()
  const tab = (TABS.find((t) => t.value === sp.get('tab'))?.value ?? 'requests') as ReservationTab
  const listing = sp.get('listing') ?? ''
  const q = useReservations(tab, listing)

  function update(k: string, v: string) {
    const n = new URLSearchParams(sp)
    if (v) n.set(k, v)
    else n.delete(k)
    setSp(n, { replace: true })
  }

  if (q.error) return <QueryError error={q.error} retry={q.refetch} />
  const counts = q.data?.counts

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Reservations" />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <Tabs label="Reservation status" value={tab} onChange={(v) => update('tab', v)} tabs={TABS.map((t) => ({ ...t, count: counts?.[t.value] }))} className="flex-1" />
        <SelectField label="Listing" value={listing} onChange={(e) => update('listing', e.target.value)} className="h-11" wrapperClassName="lg:w-72">
          <option value="">All listings</option>
          {q.data?.listings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </SelectField>
      </div>

      {q.isLoading || !q.data ? (
        <div aria-busy="true" aria-label="Loading reservations" className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : q.data.items.length === 0 ? (
        <EmptyState
          title={tab === 'requests' ? 'You are up to date.' : 'Nothing here.'}
          action={
            tab === 'requests' ? (
              <ButtonLink to="/host/calendar" variant="secondary">
                Open calendar
              </ButtonLink>
            ) : undefined
          }
        >
          {EMPTY[tab]}
        </EmptyState>
      ) : (
        <div>
          <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_100px_minmax(0,1fr)] gap-4 border-b border-ink px-3 pb-2 text-[14px] font-medium text-muted lg:grid">
            <span>Guest</span>
            <span>Listing</span>
            <span>Dates</span>
            <span className="text-right">You earn</span>
            <span>Status</span>
          </div>
          <ul>
            {q.data.items.map((r) => (
              <Row key={r.booking.id} r={r} />
            ))}
          </ul>
          {tab === 'requests' ? <p className="mt-5 text-[14px] text-muted">A request ends after 24 hours with no reply. Then the guest gets the money back.</p> : null}
        </div>
      )}
    </div>
  )
}

function Row({ r }: { r: ReservationRow }) {
  const isReq = r.booking.status === 'REQUESTED'
  return (
    <li className="border-b border-hairline px-3 py-4">
      <div className="grid gap-x-4 gap-y-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_100px_minmax(0,1fr)] lg:items-start">
        <div>
          <Link to={`/host/reservations/${r.booking.id}`} className="font-semibold text-ink underline underline-offset-4 decoration-1 hover:decoration-2">
            {guestName(r)}
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-[14px] text-ink-2">
            {plural(guestTotal(r), 'guest')}
            <VerifiedDot verified={!!r.guest?.idVerified} />
          </p>
        </div>
        <p className="text-[15px]">{r.stay.title.split(',')[0]}</p>
        <p className="text-[15px]">{dateRange(r.booking.checkIn, r.booking.checkOut, { year: false })}</p>
        <p className="tabular text-[15px] font-semibold lg:text-right">{inr(r.payout)}</p>
        <div className="flex flex-col gap-0.5">
          <HostStatus status={r.booking.status} />
          {isReq ? <ReplyBy iso={r.booking.replyBy} /> : null}
        </div>
      </div>
      {isReq ? <RequestButtons row={r} size="sm" className="mt-3" /> : null}
    </li>
  )
}
