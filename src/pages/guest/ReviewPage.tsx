import { useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSubmitReview, useTrip, type TripDetail } from '@/api/guest'
import { isApiError } from '@/api/client'
import type { RatingBreakdown } from '@/lib/types'
import { date as fmtDate, dateRange, plural } from '@/lib/format'
import { Banner, Button, Icon, Skeleton, TextArea, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { RatingInput, RATING_WORDS } from '@/components/guest/RatingInput'
import { canReview, reviewCloseDay, reviewDaysLeft } from '@/components/guest/helpers'

const MIN = 50
const MAX = 1000

const CATEGORIES: { key: keyof RatingBreakdown; label: string }[] = [
  { key: 'cleanliness', label: 'Cleanliness' },
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'checkIn', label: 'Check-in' },
  { key: 'communication', label: 'Communication' },
  { key: 'location', label: 'Location' },
  { key: 'value', label: 'Value' },
]

function BackLink({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4">
      <Icon name="chevL" size={16} />
      {children}
    </Link>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[800px] px-4 pb-24 pt-4 sm:px-8">{children}</div>
}

export default function ReviewPage() {
  const { bookingId = '' } = useParams()
  const q = useTrip(bookingId)
  const trip = q.data

  if (q.error)
    return <QueryError error={q.error} retry={q.refetch} notFound={{ title: 'We cannot find this trip', text: 'The link may be old. Open your trips.' }} noAccess={{ text: 'This trip belongs to another account.', backTo: '/trips', backLabel: 'Go to my trips' }} />
  if (!trip)
    return (
      <Shell>
        <div aria-busy="true" aria-label="Loading">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-8 h-20 w-3/4" />
          <Skeleton className="mt-6 h-5 w-1/2" />
          <Skeleton className="mt-10 h-20 w-full" />
        </div>
      </Shell>
    )

  const b = trip.booking
  const back = `/trips/${b.id}`

  // Not eligible: read-only text with the reason.
  if (!canReview(b) || trip.review) {
    let title = 'You can no longer review this stay'
    let text = `Reviews are open for 14 days after check-out. This stay closed on ${fmtDate(reviewCloseDay(b))}.`
    if (trip.review || b.reviewStatus === 'PUBLISHED') {
      title = 'You already reviewed this stay'
      text = trip.review ? `You sent your review on ${fmtDate(trip.review.date)}. A stay has one review, and you cannot change it.` : 'A stay has one review, and you cannot change it.'
    } else if (b.status !== 'COMPLETED') {
      title = 'You cannot review this stay yet'
      text = b.status === 'CONFIRMED' ? `You can review it after your stay ends on ${fmtDate(b.checkOut)}.` : 'You can review a stay only after you finish the trip.'
    } else if (b.reviewStatus === 'HIDDEN') {
      title = 'Your review is not shown'
      text = 'An admin removed it after a report. You cannot send a new one.'
    }
    return (
      <Shell>
        <BackLink to={back}>Back to the trip</BackLink>
        <h1 className="text-title-1 mt-8">{title}</h1>
        <p className="mt-5 max-w-xl text-[18px] text-ink-2">{text}</p>
        <Link to={back} className="mt-8 inline-flex min-h-11 items-center rounded-md bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-hover">
          Back to the trip
        </Link>
      </Shell>
    )
  }

  return <ReviewForm trip={trip} />
}

function ReviewForm({ trip }: { trip: TripDetail }) {
  const b = trip.booking
  const nav = useNavigate()
  const toast = useToast()
  const submit = useSubmitReview()
  const hostName = trip.host?.firstName ?? 'the host'
  const days = reviewDaysLeft(b)
  const uid = useId()

  const [overall, setOverall] = useState(0)
  const [cats, setCats] = useState<Partial<RatingBreakdown>>({})
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ overall?: string; text?: string }>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const overallRef = useRef<HTMLDivElement>(null)
  const textId = `${uid}-text`
  const overallId = `${uid}-overall`
  const count = text.trim().length

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submit.isPending) return
    const errs: typeof errors = {}
    if (!overall) errs.overall = 'Pick a rating from 1 to 5.'
    if (count < MIN) errs.text = `Write at least ${MIN} characters. You have ${count}.`
    else if (count > MAX) errs.text = `Use ${MAX} characters or fewer. You have ${count}.`
    setErrors(errs)
    if (errs.overall) return void overallRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
    if (errs.text) return void document.getElementById(textId)?.focus()
    setServerError(null)
    try {
      await submit.mutateAsync({ bookingId: b.id, rating: overall, ratings: cats, text: text.trim(), privateNote: note.trim() || undefined })
      toast.success('Thank you. Your review is live.')
      nav(`/trips/${b.id}`, { replace: true })
    } catch (err) {
      if (isApiError(err) && err.fieldErrors.text) {
        setErrors({ text: err.fieldErrors.text })
        document.getElementById(textId)?.focus()
      } else if (isApiError(err, 'REVIEW_NOT_ALLOWED')) {
        setServerError('You cannot review this stay now. Open the trip to see why.')
      } else setServerError(isApiError(err) ? err.message : 'We could not send your review. Check your connection and try again. Your text stays here.')
    }
  }

  return (
    <Shell>
      <BackLink to="/trips">Back to trips</BackLink>
      <h1 className="text-title-1 mt-8">How was {trip.stay.title}?</h1>
      <p className="mt-4 text-[17px] text-ink-2">
        You stayed {dateRange(b.checkIn, b.checkOut)} with {hostName}. You have <strong className="text-ink">{plural(days, 'day')}</strong> left to write a review.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-10">
        <div ref={overallRef}>
          <h2 id={overallId} className="text-title-3">
            Overall rating
          </h2>
          <div className="mt-4">
            <RatingInput variant="tiles" value={overall} onChange={(v) => (setOverall(v), setErrors((x) => ({ ...x, overall: undefined })))} labelledBy={overallId} invalid={!!errors.overall} />
          </div>
          <p className="mt-2 min-h-5 text-[14px]" aria-live="polite">
            {errors.overall ? <span className="font-medium text-error">{errors.overall}</span> : overall ? <span className="text-ink-2">{overall} of 5, {RATING_WORDS[overall - 1]}</span> : null}
          </p>
        </div>

        <fieldset className="mt-8">
          <legend className="text-title-3">Details, if you want to add them</legend>
          <div className="mt-3 border-t border-hairline">
            {CATEGORIES.map((c) => {
              const lid = `${uid}-${c.key}`
              return (
                <div key={c.key} className="flex flex-wrap items-center justify-between gap-x-6 border-b border-hairline py-1.5 sm:flex-nowrap">
                  <span id={lid} className="text-[16px] font-medium">
                    {c.label}
                  </span>
                  <RatingInput value={cats[c.key] ?? 0} onChange={(v) => setCats((x) => ({ ...x, [c.key]: v }))} labelledBy={lid} />
                </div>
              )
            })}
          </div>
        </fieldset>

        <div className="mt-10">
          <TextArea
            id={textId}
            label={<span className="text-title-3">Your review</span>}
            rows={6}
            value={text}
            onChange={(e) => (setText(e.target.value), setErrors((x) => ({ ...x, text: undefined })))}
            error={errors.text}
            aside={`${count} of ${MAX}`}
            hint={`Other guests see your first name, the month of your stay and this text. Write ${MIN} to ${MAX} characters.`}
          />
        </div>

        <div className="mt-8">
          <TextArea label={`Private note to ${hostName}`} optional rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} hint={`Only ${hostName} reads this note. It is not public.`} />
        </div>

        {serverError ? (
          <Banner tone="error" live className="mt-6">
            {serverError}
          </Banner>
        ) : null}

        <div className="mt-10 flex flex-col gap-4 border-t border-hairline pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-sm text-[14px] text-ink-2">You cannot change a review after you send it. {hostName} can reply one time.</p>
          <div className="flex items-center gap-5">
            <Link to={`/trips/${b.id}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-[5px]">
              Cancel
            </Link>
            <Button type="submit" loading={submit.isPending} loadingText="Sending">
              Send review
            </Button>
          </div>
        </div>
      </form>
    </Shell>
  )
}
