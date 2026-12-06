import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useCancelBooking, useReportProblem, type TripView } from '@/api/guest'
import { isApiError } from '@/api/client'
import { cn } from '@/lib/cn'
import { dateRange, guestsLabel, inr, plural } from '@/lib/format'
import { refundPreview } from '@/lib/pricing'
import { Banner, Button, Icon, Modal, RadioCard, SelectField, TextArea, useToast } from '@/components/ui'
import { methodLabel } from './helpers'

const CANCEL_REASONS = ['My plans changed', 'I found another place', 'I am sick or cannot travel', 'The price is too high', 'Something else']

/* ------------------------------------------------------------------ */
/* Cancel trip                                                         */
/* ------------------------------------------------------------------ */

export function CancelTripModal({ trip, open, onClose }: { trip: TripView; open: boolean; onClose: () => void }) {
  const b = trip.booking
  const toast = useToast()
  const cancel = useCancelBooking(b.id)
  const [reason, setReason] = useState(CANCEL_REASONS[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const request = b.status === 'REQUESTED'
  // Computed when the modal opens, so the numbers do not change while the guest reads.
  const preview = useMemo(() => (open ? refundPreview(trip.policy, b.quote) : null), [open, trip.policy, b.quote])

  useEffect(() => {
    if (open) {
      setError(null)
      setNote('')
      setReason(CANCEL_REASONS[0])
    }
  }, [open])

  const how = methodLabel(b.payment)
  const refund = request ? 0 : (preview?.refund ?? 0)
  const blocked = !request && preview && !preview.allowed

  async function submit() {
    setError(null)
    try {
      const res = await cancel.mutateAsync({ reason, note: note.trim() || undefined })
      onClose()
      if (request) toast.success('Request cancelled. We removed the hold. You were not charged.')
      else toast.success(`Trip cancelled. ${inr(res.refund)} is on its way back.`)
    } catch (e) {
      if (isApiError(e, 'ALREADY_STARTED')) setError('Check-in has started. You cannot cancel. Use Report a problem.')
      else if (isApiError(e, 'CANNOT_CANCEL')) setError('You cannot cancel this trip now. Reload the page to see its state.')
      else setError(isApiError(e) ? e.message : 'We could not cancel. Check your connection and try again.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={cancel.isPending}
      size="md"
      title={request ? `Cancel your request for ${trip.stay.title}?` : `Cancel your trip to ${trip.stay.title}?`}
      description={`${dateRange(b.checkIn, b.checkOut)}, ${guestsLabel(b.guests)}. Booking ${b.id}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            {request ? 'Keep request' : 'Keep trip'}
          </Button>
          {!blocked ? (
            <Button variant="danger" onClick={submit} loading={cancel.isPending} loadingText="Cancelling">
              {request ? 'Cancel request' : 'Cancel trip'}
            </Button>
          ) : null}
        </>
      }
    >
      {request ? (
        <div>
          <p className="text-number text-[44px] leading-none">{inr(0)}</p>
          <p className="mt-2 text-[16px] font-semibold">is charged to you.</p>
          <p className="mt-1 text-[14px] text-ink-2">
            We hold {inr(b.quote.total)} on your {how}. If you cancel, we remove the hold. The money stays on your {b.payment.method === 'UPI' ? 'account' : 'card'}.
          </p>
        </div>
      ) : preview ? (
        <div>
          <p className="text-number text-[48px] leading-none text-success">{inr(refund)}</p>
          <p className="mt-2 text-[16px] font-semibold">comes back to your {how}</p>
          <p className="mt-1 text-[14px] text-ink-2">
            In 5 to 10 working days. You paid <span className="tabular">{inr(preview.paid)}</span>.
          </p>

          <Banner tone={preview.refund === preview.paid ? 'info' : 'warning'} icon={false} className="mt-5">
            {preview.rule}
          </Banner>

          {preview.allowed ? (
            <dl className="mt-5 flex flex-col gap-2">
              {preview.lines.map((l, i) => (
                <div key={i} className="flex items-baseline gap-2 text-[14px]">
                  <dt className="text-ink-2">
                    {l.label}
                    {l.back < l.paid ? (
                      <span className="text-muted"> {l.back === 0 ? 'not back' : `back of ${inr(l.paid)}`}</span>
                    ) : null}
                  </dt>
                  <span aria-hidden="true" className="mb-1 min-w-4 flex-1 border-b border-dotted border-line" />
                  <dd className="tabular whitespace-nowrap">{inr(l.back)}</dd>
                </div>
              ))}
              <div className="flex items-baseline gap-2 border-t border-ink pt-3 text-[15px] font-semibold">
                <dt>You do not get back</dt>
                <span aria-hidden="true" className="mb-1 min-w-4 flex-1 border-b border-dotted border-line" />
                <dd className="tabular text-error">{inr(preview.kept)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      ) : null}

      {blocked ? (
        <Banner tone="error" live className="mt-5" title="You cannot cancel.">
          Check-in has started. Use Report a problem on the trip page.
        </Banner>
      ) : (
        <div className="mt-6 space-y-4">
          <SelectField label="Why are you cancelling?" value={reason} onChange={(e) => setReason(e.target.value)}>
            {CANCEL_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </SelectField>
          <TextArea label="Note to the host" optional rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </div>
      )}
      {error ? (
        <Banner tone="error" live className="mt-4">
          {error}
        </Banner>
      ) : null}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Report a problem                                                    */
/* ------------------------------------------------------------------ */

const CATEGORIES = [
  { value: 'NOT_AS_DESCRIBED', label: 'The place is not as described' },
  { value: 'SAFETY', label: 'Safety problem' },
  { value: 'REFUND', label: 'Refund problem' },
  { value: 'HOST_CANCELLED', label: 'The host cancelled' },
  { value: 'OTHER', label: 'Something else' },
] as const

const MAX_PHOTOS = 5
const MAX_BYTES = 10 * 1024 * 1024
const MIN_CHARS = 20

interface Pic {
  id: string
  file: File
  url: string
  error?: string
}

export function ReportProblemModal({ trip, open, onClose }: { trip: TripView; open: boolean; onClose: () => void }) {
  const b = trip.booking
  const report = useReportProblem()
  const [category, setCategory] = useState<string>('')
  const [text, setText] = useState('')
  const [pics, setPics] = useState<Pic[]>([])
  const [errors, setErrors] = useState<{ category?: string; text?: string; photos?: string }>({})
  const [done, setDone] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const picsRef = useRef<Pic[]>([])
  picsRef.current = pics
  const textId = useId()
  const fileId = useId()
  const hostName = trip.host?.firstName ?? 'the host'

  useEffect(() => {
    if (open) {
      setCategory('')
      setText('')
      setErrors({})
      setDone(null)
      setServerError(null)
      setPics([])
    }
  }, [open])
  useEffect(() => () => picsRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  function addFiles(files: FileList | null) {
    if (!files) return
    const next: Pic[] = [...pics]
    let msg: string | undefined
    for (const f of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) {
        msg = `You can add ${MAX_PHOTOS} photos. We kept the first ${MAX_PHOTOS}.`
        break
      }
      const bad = !/^image\/(jpeg|png|webp)$/.test(f.type) ? 'Use a JPG, PNG or WEBP file.' : f.size > MAX_BYTES ? 'Use a file under 10 MB.' : undefined
      next.push({ id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 6)}`, file: f, url: URL.createObjectURL(f), error: bad })
    }
    setPics(next)
    setErrors((e) => ({ ...e, photos: msg }))
  }

  function removePic(id: string) {
    setPics((p) => {
      const gone = p.find((x) => x.id === id)
      if (gone) URL.revokeObjectURL(gone.url)
      return p.filter((x) => x.id !== id)
    })
  }

  async function submit() {
    const errs: typeof errors = {}
    if (!category) errs.category = 'Pick what the problem is about.'
    if (text.trim().length < MIN_CHARS) errs.text = `Write at least ${MIN_CHARS} characters. You have ${text.trim().length}.`
    if (pics.some((p) => p.error)) errs.photos = 'Remove the photos that have an error.'
    setErrors(errs)
    if (errs.category) return document.getElementById(`${fileId}-cat`)?.querySelector<HTMLInputElement>('input')?.focus()
    if (errs.text) return document.getElementById(textId)?.focus()
    if (errs.photos) return
    setServerError(null)
    try {
      const res = await report.mutateAsync({ bookingId: b.id, category, description: text.trim(), photos: pics.length })
      setDone(res.id)
    } catch (e) {
      if (isApiError(e) && e.fieldErrors.description) setErrors({ text: e.fieldErrors.description })
      else setServerError(isApiError(e) ? e.message : 'We could not send your report. Check your connection and try again.')
    }
  }

  const count = text.trim().length

  if (done)
    return (
      <Modal open={open} onClose={onClose} title="We got your report" size="sm" footer={<Button onClick={onClose}>Close</Button>}>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-success-tint text-success">
            <Icon name="check" size={18} />
          </span>
          <div>
            <p className="text-[15px] text-ink-2">Your reference number is</p>
            <p className="text-number text-[32px] leading-tight">{done}</p>
          </div>
        </div>
        <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-[15px] text-ink-2">
          <li>We sent your report to {hostName}.</li>
          <li>{hostName} has 24 hours to answer.</li>
          <li>Then a person at WanderHost decides. We email you the decision.</li>
        </ol>
      </Modal>
    )

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={report.isPending}
      size="md"
      title="Report a problem"
      description={`Booking ${b.id}, ${trip.stay.title}, ${dateRange(b.checkIn, b.checkOut)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={report.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} loading={report.isPending} loadingText="Sending">
            Send report
          </Button>
        </>
      }
    >
      <fieldset id={`${fileId}-cat`}>
        <legend className="mb-2 text-[14px] font-semibold">What is the problem?</legend>
        <div className="grid gap-2">
          {CATEGORIES.map((c) => (
            <RadioCard key={c.value} name="problem" value={c.value} checked={category === c.value} onChange={(v) => (setCategory(v), setErrors((e) => ({ ...e, category: undefined })))} title={c.label} />
          ))}
        </div>
        {errors.category ? (
          <p className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-error" role="alert">
            <Icon name="alert" size={15} className="mt-0.5" />
            {errors.category}
          </p>
        ) : null}
      </fieldset>

      <TextArea
        id={textId}
        wrapperClassName="mt-6"
        label="Tell us what happened"
        rows={4}
        value={text}
        onChange={(e) => (setText(e.target.value), setErrors((x) => ({ ...x, text: undefined })))}
        error={errors.text}
        aside={`${count} of ${MIN_CHARS} minimum`}
        hint={count >= MIN_CHARS ? undefined : `Write ${MIN_CHARS} characters or more.`}
        maxLength={2000}
      />

      <div className="mt-6">
        <label htmlFor={fileId} className="text-[14px] font-semibold">
          Photos <span className="font-normal text-muted">(optional, up to {MAX_PHOTOS})</span>
        </label>
        <p className="text-[13px] text-muted">They help us decide faster. Use JPG, PNG or WEBP under 10 MB.</p>
        {pics.length ? (
          <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {pics.map((p) => (
              <li key={p.id} className="min-w-0">
                <div className={cn('relative aspect-square overflow-hidden rounded-sm bg-stone', p.error && 'ring-2 ring-error')}>
                  <img src={p.url} alt={p.file.name} className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePic(p.id)}
                    aria-label={`Remove ${p.file.name}`}
                    className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-white text-ink shadow-sm hover:bg-stone"
                  >
                    <Icon name="x" size={14} />
                  </button>
                </div>
                {p.error ? <p className="mt-1 text-[12px] font-medium text-error">{p.error}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
        {pics.length < MAX_PHOTOS ? (
          <input
            id={fileId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
            className="mt-3 block w-full cursor-pointer text-[14px] file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-md file:border file:border-line file:bg-white file:px-4 file:text-[14px] file:font-semibold file:text-ink hover:file:border-ink"
          />
        ) : (
          <p className="mt-3 text-[13px] text-muted">You added {plural(MAX_PHOTOS, 'photo')}. Remove one to add another.</p>
        )}
        {errors.photos ? <p className="mt-2 text-[13px] font-medium text-error">{errors.photos}</p> : null}
      </div>

      <div className="mt-6 rounded-md bg-stone px-4 py-4 text-[14px] text-ink-2">
        <p className="font-semibold text-ink">What happens next</p>
        <p className="mt-1">We send your report to {hostName}. {hostName} has 24 hours to answer. Then a person at WanderHost decides. We email you the decision.</p>
      </div>
      {serverError ? (
        <Banner tone="error" live className="mt-4">
          {serverError}
        </Banner>
      ) : null}
    </Modal>
  )
}

export function BackToTrips({ className }: { className?: string }) {
  return (
    <Link to="/trips" className={cn('inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4', className)}>
      <Icon name="chevL" size={16} />
      All trips
    </Link>
  )
}
