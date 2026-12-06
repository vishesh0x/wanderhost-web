import { useParams } from 'react-router'
import { useStay } from '@/api/public'
import { POLICY_OPTIONS } from '@/api/hostRules'
import { Banner, ButtonLink, Icon, KeyValue, ListingStatusTag, PhotoBox, Rating, Skeleton, amenityIcon } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { bedsLine, inr, place, plural } from '@/lib/format'
import { policyText } from '@/lib/pricing'

/** What a guest sees, read-only. Host only (see router). */
export default function ListingPreviewPage() {
  const { id = '' } = useParams()
  const q = useStay(id)

  if (q.error)
    return (
      <QueryError
        error={q.error}
        retry={q.refetch}
        notFound={{ title: 'We cannot find this listing', text: 'It may be deleted. Go to your listings to pick another.' }}
      />
    )

  const s = q.data?.stay
  return (
    <div>
      <div className="border-b border-hairline bg-info-tint">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <p className="flex items-center gap-2 text-[15px]">
            <Icon name="eye" size={18} />
            <strong className="font-semibold">This is how guests see your listing.</strong>
            {s ? <ListingStatusTag status={s.status} className="ml-1 text-[13px]" /> : null}
          </p>
          <ButtonLink to={`/host/listings/${id}/edit/8`} variant="secondary" size="sm" icon="chevL">
            Back to editor
          </ButtonLink>
        </div>
      </div>

      {!s ? (
        <div aria-busy="true" aria-label="Loading the preview" className="mx-auto max-w-[1160px] px-4 py-8 sm:px-8">
          <Skeleton className="mb-6 h-10 w-2/3" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <article className="mx-auto max-w-[1160px] px-4 py-8 sm:px-8 sm:py-10">
          {s.status !== 'PUBLISHED' ? (
            <Banner tone="warning" className="mb-6">
              Guests cannot find this listing yet. Only you see this page.
            </Banner>
          ) : null}
          <h1 className="text-title-2 text-balance">{s.title || 'Untitled listing'}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[15px] text-ink-2">
            <Rating rating={s.rating} count={s.reviewCount} />
            <span>{s.area ? place(s) : 'Area not set'}</span>
          </p>

          <div className="mt-6 grid gap-2 sm:grid-cols-4 sm:grid-rows-2">
            <PhotoBox photo={s.photos[0]} ratio="aspect-[4/3] sm:aspect-auto sm:h-full" className="sm:col-span-2 sm:row-span-2" showCaption={!!s.photos[0]} />
            {[1, 2, 3, 4].map((i) => (
              <PhotoBox key={i} photo={s.photos[i]} className="hidden sm:block" showCaption={false} />
            ))}
          </div>
          {s.photos.length ? <p className="mt-2 text-[13px] text-muted">{plural(s.photos.length, 'photo')}. The first photo is the cover.</p> : <p className="mt-2 text-[13px] text-muted">No photos yet.</p>}

          <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="flex flex-col gap-10">
              <section>
                <h2 className="text-title-3">{s.typeLabel}{s.area ? `, ${s.area}` : ''}</h2>
                <p className="mt-1 text-[15px] text-ink-2">
                  Up to {plural(s.guests, 'guest')}. {bedsLine(s)}.
                </p>
                <p className="mt-5 max-w-[68ch] whitespace-pre-line text-[16px] leading-relaxed">{s.description || 'No description yet.'}</p>
              </section>
              <section>
                <h2 className="text-title-3 mb-3">What this place has</h2>
                {s.amenities.length ? (
                  <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                    {s.amenities.map((a) => (
                      <li key={a} className="flex items-center gap-3 text-[15px]">
                        <Icon name={amenityIcon(a)} size={20} className="text-ink-2" />
                        {a}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[15px] text-ink-2">No amenities picked yet.</p>
                )}
              </section>
              <section>
                <h2 className="text-title-3 mb-2">House rules</h2>
                <KeyValue
                  cols={2}
                  rows={[
                    { k: 'Check-in', v: `After ${s.rules.checkInAfter}` },
                    { k: 'Check-out', v: `Before ${s.rules.checkOutBefore}` },
                    { k: 'Guests at most', v: s.rules.maxGuests },
                    { k: 'Pets', v: s.rules.petsAllowed ? `Up to ${plural(s.rules.petsAllowed, 'pet')}` : 'Not allowed' },
                    { k: 'Parties', v: s.rules.partiesAllowed ? 'Allowed' : 'Not allowed' },
                    { k: 'Smoking', v: s.rules.smokingAllowed ? 'Allowed' : 'Not allowed' },
                    ...(s.rules.quietHours ? [{ k: 'Quiet hours', v: s.rules.quietHours }] : []),
                  ]}
                />
                {s.rules.extra ? <p className="mt-3 text-[15px] text-ink-2">{s.rules.extra}</p> : null}
              </section>
              <section>
                <h2 className="text-title-3 mb-2">{POLICY_OPTIONS.find((p) => p.value === s.cancellation)?.title} cancellation</h2>
                <p className="max-w-[68ch] text-[15px] text-ink-2">{policyText(s.cancellation)}</p>
              </section>
            </div>

            <aside aria-label="Booking box, preview" className="h-fit rounded-md bg-stone p-6 lg:sticky lg:top-8">
              <p className="text-number text-[32px] leading-none">{s.pricing.baseRate ? inr(s.pricing.baseRate) : 'No rate yet'}</p>
              <p className="mt-1 text-[13px] text-ink-2">a night before fees. Guests add dates to see the total.</p>
              <dl className="mt-5 flex flex-col gap-2 text-[14px]">
                <div className="flex justify-between"><dt className="text-ink-2">Booking</dt><dd className="font-semibold">{s.availability.instantBook ? 'Instant book' : 'Request to book'}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-2">Stay length</dt><dd className="font-semibold">{s.availability.minNights} to {s.availability.maxNights} nights</dd></div>
                {s.pricing.cleaningFee ? <div className="flex justify-between"><dt className="text-ink-2">Cleaning fee</dt><dd className="tabular font-semibold">{inr(s.pricing.cleaningFee)}</dd></div> : null}
              </dl>
              <p className="mt-5 rounded-md border border-line bg-white px-4 py-3 text-center text-[15px] font-semibold text-muted" aria-disabled="true">
                {s.availability.instantBook ? 'Book now' : 'Send request'} (preview only)
              </p>
            </aside>
          </div>
        </article>
      )}
    </div>
  )
}
