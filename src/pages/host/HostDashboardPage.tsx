import { Link } from 'react-router'
import { useHostDashboard, type DashboardData, type ListingRow } from '@/api/host'
import { useAuth } from '@/auth/AuthContext'
import { QueryError } from '@/pages/system/QueryState'
import { RequestButtons, ReplyBy, SectionTitle, VerifiedDot, guestName, stayLine } from '@/components/host/bits'
import { Banner, ButtonLink, EmptyState, ListingStatusTag, PageTitle, PhotoBox, Skeleton, Stat } from '@/components/ui'
import { ago, date, greeting, inr, plural, todayLong } from '@/lib/format'

export default function HostDashboardPage() {
  const q = useHostDashboard()
  const { user } = useAuth()
  const first = q.data?.firstName ?? user?.firstName ?? ''

  if (q.error) return <QueryError error={q.error} retry={q.refetch} />

  return (
    <div className="flex flex-col gap-8">
      <PageTitle
        eyebrow={todayLong()}
        title={`${greeting()}, ${first}`}
        action={
          <ButtonLink to="/host/listings/new" icon="plus">
            New listing
          </ButtonLink>
        }
      />
      {q.isLoading || !q.data ? <DashboardSkeleton /> : <DashboardBody d={q.data} />}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your dashboard" className="flex flex-col gap-8">
      <div className="grid grid-cols-2 gap-6 border-y border-hairline py-6 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-12 w-24" />
            <Skeleton className="h-4 w-36" />
          </div>
        ))}
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}

function DashboardBody({ d }: { d: DashboardData }) {
  const oldest = d.requests.length ? d.requests.reduce((a, b) => (a.booking.createdAt < b.booking.createdAt ? a : b)) : null
  const oldestMs = oldest ? Date.now() - new Date(oldest.booking.createdAt).getTime() : 0
  const arrival = d.today.arrivals[0]
  const events = [
    ...d.today.arrivals.map((a) => ({ ...a, kind: 'arrives' as const })),
    ...d.today.departures.map((a) => ({ ...a, kind: 'leaves' as const })),
  ].sort((a, b) => a.time.localeCompare(b.time))

  return (
    <>
      {d.notes.map((n) => (
        <Banner
          key={n.listingId}
          tone="warning"
          title={`${n.title} needs ${plural(n.count, 'change')}.`}
          action={
            <ButtonLink to={`/host/listings/${n.listingId}/edit/${n.step}`} variant="secondary" size="sm">
              Fix the listing
            </ButtonLink>
          }
        >
          {n.count === 1 ? 'An admin left a note.' : `An admin left ${n.count} notes.`} Guests cannot see the listing until you fix {n.count === 1 ? 'it' : 'them'}.
        </Banner>
      ))}

      <section aria-label="Summary" className="grid grid-cols-2 gap-x-6 gap-y-8 border-y border-hairline py-7 lg:grid-cols-4">
        <Stat
          label="Requests to answer"
          value={d.requests.length}
          note={oldest ? `Oldest came ${oldestMs < 60_000 ? 'just now' : `${ago(oldest.booking.createdAt)} ago`}` : 'Nothing waits for you'}
        />
        <Stat
          label="Arrivals today"
          value={d.today.arrivals.length}
          note={arrival ? `${arrival.guest} at ${arrival.time}${d.today.arrivals.length > 1 ? `, and ${d.today.arrivals.length - 1} more` : ''}` : 'No one arrives today'}
        />
        <Stat label="Booked nights, next 7 days" value={d.nights.next7} note={`Last week: ${d.nights.lastWeek}`} />
        <Stat
          label={`${d.month.label} payout`}
          value={inr(d.month.paid + d.month.pending)}
          note={d.month.pending > 0 ? `${inr(d.month.pending)} still on its way` : 'Nothing on its way'}
        />
      </section>

      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="req-h">
          <div id="req-h">
            <SectionTitle note="A request ends after 24 hours with no reply. Then the guest gets the money back.">Booking requests</SectionTitle>
          </div>
          {d.requests.length === 0 ? (
            <EmptyState
              className="mt-5"
              title="You are up to date."
              action={
                <ButtonLink to="/host/calendar" variant="secondary">
                  Open calendar
                </ButtonLink>
              }
            >
              No guest waits for a reply. New requests show here.
            </EmptyState>
          ) : (
            <ul>
              {d.requests.map((r) => (
                <li key={r.booking.id} className="border-b border-hairline py-6">
                  <div className="grid gap-4 md:grid-cols-2 md:gap-8">
                    <div className="flex flex-col gap-1">
                      <Link to={`/host/reservations/${r.booking.id}`} className="text-[20px] font-bold text-ink underline-offset-4 hover:underline">
                        {guestName(r)}
                      </Link>
                      <span className="text-[15px] text-ink-2">{r.stay.title.split(',')[0]}</span>
                      <span className="text-[15px] text-ink-2">{stayLine(r)}</span>
                      <span className="mt-1">
                        <VerifiedDot verified={!!r.guest?.idVerified} />
                      </span>
                    </div>
                    {r.booking.message ? (
                      <blockquote className="text-[16px] leading-relaxed text-ink">
                        <span aria-hidden="true">“</span>
                        {r.booking.message}
                        <span aria-hidden="true">”</span>
                      </blockquote>
                    ) : (
                      <p className="text-[15px] text-muted">No message.</p>
                    )}
                  </div>
                  <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                    <div>
                      <p className="text-[14px] text-ink-2">You earn</p>
                      <p className="text-number text-[34px] leading-tight">{inr(r.payout)}</p>
                      <ReplyBy iso={r.booking.replyBy} />
                    </div>
                    <RequestButtons row={r} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-12">
          <section aria-labelledby="today-h">
            <div id="today-h">
              <SectionTitle>Today</SectionTitle>
            </div>
            {events.length === 0 ? (
              <p className="py-5 text-[15px] text-ink-2">No one arrives or leaves today.</p>
            ) : (
              <ul>
                {events.map((e) => (
                  <li key={e.id + e.kind} className="flex items-baseline gap-4 border-b border-hairline py-4">
                    <span className="text-number w-16 shrink-0 text-[22px]">{e.time}</span>
                    <Link to={`/host/reservations/${e.id}`} className="min-w-0 no-underline hover:underline">
                      <span className="block font-semibold text-ink">
                        {e.guest} {e.kind}
                      </span>
                      <span className="block text-[14px] text-ink-2">
                        {e.stay}, {plural(e.guests, 'guest')}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="listings-h">
            <div id="listings-h">
              <SectionTitle>Your listings</SectionTitle>
            </div>
            {d.listings.length === 0 ? (
              <EmptyState
                className="mt-5"
                title="Create your first listing"
                action={
                  <ButtonLink to="/host/listings/new" icon="plus">
                    New listing
                  </ButtonLink>
                }
              >
                It takes about 20 minutes. You can stop and come back. We save every step.
              </EmptyState>
            ) : (
              <ul>
                {d.listings.map((l) => (
                  <li key={l.id} className="flex items-center gap-3.5 border-b border-hairline py-4">
                    <PhotoBox photo={l.photo} ratio="aspect-[4/3]" className="w-[72px] shrink-0" showCaption={false} />
                    <div className="min-w-0 flex-1">
                      <Link to={listingTarget(l)} className="block font-semibold leading-snug text-ink no-underline hover:underline">
                        {l.title}
                      </Link>
                      <span className="block text-[14px] text-ink-2">{listingNote(l)}</span>
                    </div>
                    <ListingStatusTag status={l.status} className="shrink-0 text-[13px]" />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}

function listingTarget(l: ListingRow) {
  return l.status === 'DRAFT' || l.status === 'CHANGES_REQUESTED' ? `/host/listings/${l.id}/edit/${l.firstProblemStep}` : `/host/listings/${l.id}/calendar`
}

function listingNote(l: ListingRow) {
  if (l.status === 'CHANGES_REQUESTED') return `${plural(l.adminNotes.length || l.missing, 'item')} to fix`
  if (l.status === 'DRAFT') return `Step ${l.step} of 8`
  if (l.status === 'PENDING_REVIEW') return 'An admin is checking it'
  if (l.openRequests) return `${plural(l.openRequests, 'request')} waiting`
  if (l.nextBooking) return `Next guest ${date(l.nextBooking.checkIn, { year: false })}`
  return 'No bookings yet'
}
