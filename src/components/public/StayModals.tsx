import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import type { Photo, Review, Stay } from '@/lib/types'
import { date, plural } from '@/lib/format'
import { useReportStay, useStayReviews } from '@/api/public'
import { Button, EmptyState, Icon, IconButton, Modal, PhotoBox, RadioCard, Skeleton, TextArea, amenityIcon, useToast } from '@/components/ui'

/* ---------------- Photo grid ---------------- */

/** Cover on the left, a proper 2 x 2 grid on the right. Fewer photos fall back to a row. */
export function PhotoGrid({ photos, onOpen }: { photos: Photo[]; onOpen: (i: number) => void }) {
  const others = photos.slice(1, 5)
  const tile = (i: number, cls?: string) => (
    <button
      key={photos[i].id}
      type="button"
      onClick={() => onOpen(i)}
      aria-label={`Open photo ${i + 1} of ${photos.length}: ${photos[i].caption}`}
      className={cn('group relative block overflow-hidden rounded-sm', cls)}
    >
      <span className="block size-full transition-transform duration-200 ease-out group-hover:scale-[1.02]">
        <PhotoBox photo={photos[i]} ratio="h-full" className="size-full" priority={i === 0} />
      </span>
    </button>
  )
  if (!photos.length) return null
  return (
    <div>
      {others.length === 4 ? (
        <div className="grid gap-2 sm:h-[min(46vw,460px)] sm:grid-cols-4 sm:grid-rows-2">
          {tile(0, 'aspect-[4/3] sm:aspect-auto sm:col-span-2 sm:row-span-2')}
          {others.map((_, k) => tile(k + 1, 'hidden sm:block'))}
        </div>
      ) : (
        <div className="grid gap-2">
          {tile(0, 'aspect-[16/9]')}
          {others.length ? <div className="hidden gap-2 sm:grid" style={{ gridTemplateColumns: `repeat(${others.length}, minmax(0, 1fr))` }}>{others.map((_, k) => tile(k + 1, 'aspect-[4/3]'))}</div> : null}
        </div>
      )}
    </div>
  )
}

/* ---------------- Gallery modal ---------------- */

export function GalleryModal({ photos, index, open, onClose, onIndex }: { photos: Photo[]; index: number; open: boolean; onClose: () => void; onIndex: (i: number) => void }) {
  const n = photos.length
  const go = (d: number) => onIndex((index + d + n) % n)
  const touch = useRef<number | null>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  const p = photos[index]
  if (!p) return null
  return (
    <Modal open={open} onClose={onClose} title={`Photo ${index + 1} of ${n}`} size="xl">
      <div
        onTouchStart={(e) => void (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return
          const dx = e.changedTouches[0].clientX - touch.current
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
          touch.current = null
        }}
      >
        <div className="relative">
          <PhotoBox photo={p} showCaption={false} ratio="aspect-[3/2] max-h-[62dvh] w-full" />
          <IconButton icon="chevL" label="Previous photo" size={48} onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 bg-white shadow-md hover:bg-stone" />
          <IconButton icon="chevR" label="Next photo" size={48} onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 bg-white shadow-md hover:bg-stone" />
        </div>
        <p className="mt-3 text-[15px] text-ink-2" aria-live="polite">{p.caption}</p>
        <ul className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8" aria-label="All photos">
          {photos.map((ph, i) => (
            <li key={ph.id}>
              <button type="button" onClick={() => onIndex(i)} aria-label={`Show photo ${i + 1}: ${ph.caption}`} aria-current={i === index} className={cn('block w-full overflow-hidden rounded-sm ring-offset-2 transition-opacity', i === index ? 'ring-2 ring-ink' : 'opacity-70 hover:opacity-100')}>
                <PhotoBox photo={ph} showCaption={false} ratio="aspect-[4/3]" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

/* ---------------- Amenities modal ---------------- */

export function AmenitiesModal({ amenities, open, onClose }: { amenities: string[]; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={`What this place has (${amenities.length})`} size="md">
      <ul className="divide-y divide-hairline">
        {amenities.map((a) => (
          <li key={a} className="flex items-center gap-4 py-3.5 text-[15px]">
            <Icon name={amenityIcon(a)} size={20} className="text-ink-2" />
            {a}
          </li>
        ))}
      </ul>
    </Modal>
  )
}

/* ---------------- Reviews ---------------- */

export function ReviewItem({ r, className }: { r: Review; className?: string }) {
  return (
    <article className={className}>
      <p className="text-[15px] leading-relaxed">{r.text}</p>
      <p className="mt-2 text-[14px] text-ink-2">
        <strong className="font-semibold text-ink">{r.authorName}</strong>, {date(r.date)}
      </p>
      {r.hostReply ? (
        <p className="mt-2 border-l-2 border-line pl-3 text-[14px] text-ink-2">
          <strong className="font-semibold text-ink">Host reply.</strong> {r.hostReply}
        </p>
      ) : null}
    </article>
  )
}

export function ReviewsModal({ stay, open, onClose }: { stay: Stay; open: boolean; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const q = useStayReviews(stay.id, page, open)
  const pages = q.data ? Math.max(1, Math.ceil(q.data.total / q.data.pageSize)) : 1
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={stay.rating !== null ? `${stay.rating.toFixed(2)} from ${plural(stay.reviewCount, 'guest')}` : 'Reviews'}
      footer={
        q.data && pages > 1 ? (
          <div className="flex w-full items-center justify-between gap-3">
            <Button variant="secondary" icon="chevL" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span className="tabular text-[14px] text-ink-2">Page {page} of {pages}</span>
            <Button variant="secondary" iconRight="chevR" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next page</Button>
          </div>
        ) : undefined
      }
    >
      {q.isPending ? (
        <div className="flex flex-col gap-6" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : q.error ? (
        <EmptyState title="We could not load the reviews." action={<Button onClick={() => void q.refetch()}>Try again</Button>}>Check your connection and try again.</EmptyState>
      ) : q.data.items.length === 0 ? (
        <EmptyState title="No reviews yet.">Guests can review this stay after they travel.</EmptyState>
      ) : (
        <div className={cn('divide-y divide-hairline transition-opacity duration-200', q.isFetching && 'opacity-50')}>
          {q.data.items.map((r) => <ReviewItem key={r.id} r={r} className="py-5 first:pt-0" />)}
        </div>
      )}
    </Modal>
  )
}

/* ---------------- Report ---------------- */

const REASONS = [
  'The photos or text are not true',
  'This place does not exist',
  'The host asked me to pay outside WanderHost',
  'The place is not safe',
  'Other',
]

export function ReportModal({ stayId, open, onClose }: { stayId: string; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const report = useReportStay(stayId)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (open) {
      setReason('')
      setNote('')
      setErr('')
    }
  }, [open])
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!reason) return setErr('Pick a reason. Then send the report.')
    report.mutate(
      { reason, note: note.trim() || undefined },
      {
        onSuccess: () => {
          toast.success('Thank you. We check every report in 24 hours.')
          onClose()
        },
        onError: () => toast.error('We could not send the report. Try again in a minute.'),
      },
    )
  }
  return (
    <Modal open={open} onClose={onClose} title="Report this listing" description="Tell us what is wrong. The host does not see your name." size="md" locked={report.isPending}>
      <form onSubmit={submit} id="report-form" className="flex flex-col gap-3">
        <fieldset className="flex flex-col gap-2" aria-describedby={err ? 'report-err' : undefined}>
          <legend className="sr-only">Reason</legend>
          {REASONS.map((r) => (
            <RadioCard key={r} name="reason" value={r} checked={reason === r} onChange={(v) => { setReason(v); setErr('') }} title={r} />
          ))}
        </fieldset>
        {err ? <p id="report-err" role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-error"><Icon name="alert" size={15} />{err}</p> : null}
        <TextArea label="More detail" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} wrapperClassName="mt-2" />
        <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={report.isPending}>Cancel</Button>
          <Button type="submit" loading={report.isPending} loadingText="Sending">Send report</Button>
        </div>
      </form>
    </Modal>
  )
}

export function HostLink({ id, children }: { id: string; children: React.ReactNode }) {
  return <Link to={`/hosts/${id}`} className="font-semibold underline underline-offset-4 decoration-1 hover:decoration-2">{children}</Link>
}
