import { Seo } from '@/seo/Seo'

import { useParams } from 'react-router'
import { date, plural } from '@/lib/format'
import { useHostProfile } from '@/api/public'
import { Avatar, EmptyState, Skeleton, Stat, Status } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { StayCard, StayCardSkeleton } from '@/components/public/StayCard'
import { ReviewItem } from '@/components/public/StayModals'

export default function HostProfilePage() {
  const { hostId = '' } = useParams()
  const q = useHostProfile(hostId)
  const h = q.data?.host

  if (q.error) return <QueryError error={q.error} retry={() => q.refetch()} notFound={{ title: 'We cannot find this host', text: 'Check the link, or search for stays.' }} />
  if (!q.data || !h) {
    return (
      <div className="mx-auto grid max-w-[1160px] gap-12 px-4 py-12 sm:px-8 lg:grid-cols-[300px_1fr]" aria-busy="true" aria-label="Loading the host">
        <div className="flex flex-col gap-4"><Skeleton className="size-28 rounded-full" /><Skeleton className="h-12 w-48" /><Skeleton className="h-20 w-full" /></div>
        <div className="grid gap-6 sm:grid-cols-2"><StayCardSkeleton /><StayCardSkeleton /></div>
      </div>
    )
  }
  const { listings, reviews, reviewCount } = q.data
  const since = new Date(h.joinedAt).getFullYear()

  return (
    <div className="mx-auto grid max-w-[1160px] gap-x-16 gap-y-12 px-4 pb-20 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Seo path={`/hosts/${h.id}`} title={`${h.firstName}, host`} description={`${h.firstName} hosts ${listings.length} sample stays on WanderHost. ${h.about}`} />
      <aside className="flex flex-col">
        <Avatar first={h.firstName} last={h.lastName} size={112} tint={h.avatarTint} />
        <h1 className="font-display mt-6 text-[clamp(2.25rem,4vw,3.25rem)] font-extrabold leading-[1.02]">{h.firstName} {h.lastName}</h1>
        <p className="mt-3 text-[16px] text-ink-2">Speaks {h.languages.length > 1 ? `${h.languages.slice(0, -1).join(', ')} and ${h.languages[h.languages.length - 1]}` : h.languages[0]}. Joined {date(h.joinedAt)}.</p>
        <ul className="mt-5 flex flex-col gap-2" aria-label="Verified">
          {h.verified.map((v) => <li key={v}><Status tone="success">{v} verified</Status></li>)}
        </ul>
        <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
          <div className="border-t border-hairline pt-3"><Stat label="Reply rate" value={<span className="tabular">{h.responseRate}%</span>} /></div>
          <div className="border-t border-hairline pt-3"><Stat label="Usual reply time" value={<span className="text-[26px]">{h.responseTime}</span>} /></div>
          <div className="border-t border-hairline pt-3"><Stat label="Reviews" value={<span className="tabular">{reviewCount}</span>} /></div>
          <div className="border-t border-hairline pt-3"><Stat label="Hosting since" value={<span className="tabular">{since}</span>} /></div>
        </div>
      </aside>

      <div className="min-w-0">
        <section aria-labelledby="about-h">
          <h2 id="about-h" className="text-title-2">About {h.firstName}</h2>
          <p className="mt-4 max-w-prose text-[17px] leading-relaxed">{h.about}</p>
        </section>

        <section aria-labelledby="places-h" className="mt-14">
          <h2 id="places-h" className="text-title-2">{h.firstName}’s places</h2>
          {listings.length ? (
            <div className="mt-6 grid gap-x-6 gap-y-10 sm:grid-cols-2">
              {listings.map((s) => <StayCard key={s.id} stay={s} />)}
            </div>
          ) : (
            <EmptyState className="mt-6" title="No places to book right now.">{h.firstName} has no live listings. Check again later.</EmptyState>
          )}
        </section>

        <section aria-labelledby="say-h" className="mt-14">
          <h2 id="say-h" className="text-title-2">What guests say</h2>
          {reviews.length ? (
            <div className="mt-5 divide-y divide-hairline border-y border-hairline">
              {reviews.map((r) => <ReviewItem key={r.id} r={r} className="py-5" />)}
            </div>
          ) : (
            <p className="mt-4 text-[15px] text-ink-2">No reviews yet. Guests can review after they stay.</p>
          )}
          {reviewCount > reviews.length ? <p className="mt-4 text-[14px] text-muted">Showing {reviews.length} of {plural(reviewCount, 'review')}.</p> : null}
        </section>
      </div>
    </div>
  )
}
