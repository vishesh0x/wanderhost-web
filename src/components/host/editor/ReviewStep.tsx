import { Link, useNavigate } from 'react-router'
import { isApiError } from '@/api/client'
import { useSubmitListing, type ListingDetail } from '@/api/host'
import { STEPS, POLICY_OPTIONS, type MissingItem } from '@/api/hostRules'
import { Banner, Button, ButtonLink, Icon, KeyValue, useToast } from '@/components/ui'
import { bedsLine, inr } from '@/lib/format'
import { cn } from '@/lib/cn'
import { StepFrame, useEditor } from './EditorContext'

const CHECK_STEPS = [1, 2, 3, 4, 5]

/** Step 8: checklist, guest preview, submit. After submit the fields are read-only. */
export function ReviewStep() {
  const { detail, id } = useEditor()
  const toast = useToast()
  const submit = useSubmitListing(id)
  const navigate = useNavigate()
  const s = detail.stay
  const status = s.status
  const canSubmit = status === 'DRAFT' || status === 'CHANGES_REQUESTED'
  const serverMissing = isApiError(submit.error, 'INCOMPLETE') ? ((submit.error.problem.missing as MissingItem[] | undefined) ?? []) : []
  const missing = detail.missing.length ? detail.missing : serverMissing

  function send() {
    submit.mutate(undefined, {
      onSuccess: () => toast.success('Sent for review. An admin checks it, and we email you the result.'),
      onError: (e) => {
        if (!isApiError(e, 'INCOMPLETE')) toast.error(isApiError(e) ? (e.problem.detail ?? e.message) : 'We could not send the listing. Try again.')
      },
    })
  }

  return (
    <StepFrame
      step={8}
      title="Review and submit"
      intro={canSubmit ? 'Check each item. An admin reads your listing before guests can see it.' : undefined}
      onNext={send}
      onBack={() => navigate(`/host/listings/${id}/edit/7`)}
    >
      {status === 'PENDING_REVIEW' ? (
        <Banner tone="info" live title="An admin is checking this listing.">
          You can still edit price and calendar. We email you when the check is done.
        </Banner>
      ) : null}
      {status === 'PUBLISHED' ? (
        <Banner tone="success" title="This listing is live.">
          Changes to price, calendar and rules go live at once. Changes to title, description, photos and address go to review. The old version stays live.
        </Banner>
      ) : null}
      {status === 'UNLISTED' ? <Banner tone="info" title="This listing is paused.">Go to Listings to make it live again.</Banner> : null}
      {status === 'REJECTED' || status === 'SUSPENDED' ? (
        <Banner tone="error" title={status === 'REJECTED' ? 'An admin rejected this listing.' : 'An admin suspended this listing.'}>
          Contact support to ask why and what to do next.
        </Banner>
      ) : null}

      {detail.adminNotes.length ? (
        <section aria-labelledby="notes-h">
          <h3 id="notes-h" className="text-title-3 mb-3">
            Notes from the admin
          </h3>
          <ul className="divide-y divide-hairline border-y border-hairline">
            {detail.adminNotes.map((n) => (
              <li key={n.text} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="max-w-[56ch] text-[15px]">
                  <span className="font-semibold">{STEPS[n.step - 1].label}: </span>
                  {n.text}
                </p>
                <ButtonLink to={`/host/listings/${id}/edit/${n.step}`} variant="secondary" size="sm">
                  Fix it
                </ButtonLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="check-h">
        <h3 id="check-h" className="text-title-3 mb-3">
          Checklist
        </h3>
        <ul className="divide-y divide-hairline border-y border-hairline">
          {CHECK_STEPS.map((n) => {
            const items = missing.filter((m) => m.step === n)
            const ok = items.length === 0
            return (
              <li key={n} className="flex items-start gap-3 py-3.5">
                <span
                  aria-hidden="true"
                  className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full', ok ? 'bg-success-tint text-success' : 'bg-warning-tint text-warning')}
                >
                  <Icon name={ok ? 'check' : 'alert'} size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {STEPS[n - 1].label}
                    <span className="sr-only">{ok ? ', done' : ', needs work'}</span>
                  </p>
                  {ok ? <p className="text-[14px] text-ink-2">{summaryOf(n, detail)}</p> : items.map((m) => (
                    <p key={m.field} className="text-[14px] font-medium text-warning">
                      {m.text}
                    </p>
                  ))}
                </div>
                <Link to={`/host/listings/${id}/edit/${n}`} className="shrink-0 text-[14px] font-semibold underline underline-offset-4">
                  {ok ? 'Edit' : 'Fix it'}
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="sum-h">
        <h3 id="sum-h" className="text-title-3 mb-2">
          What guests will see
        </h3>
        <KeyValue
          cols={2}
          rows={[
            { k: 'Title', v: s.title || 'Not set' },
            { k: 'Type', v: s.typeLabel },
            { k: 'Rooms', v: bedsLine(s) },
            { k: 'Area', v: s.area ? `${s.area}, ${s.region}` : 'Not set' },
            { k: 'Base rate', v: s.pricing.baseRate ? `${inr(s.pricing.baseRate)} a night` : 'Not set' },
            { k: 'Booking', v: s.availability.instantBook ? 'Instant book' : 'You approve each request' },
            { k: 'Stay length', v: `${s.availability.minNights} to ${s.availability.maxNights} nights` },
            { k: 'Cancellation', v: POLICY_OPTIONS.find((p) => p.value === s.cancellation)?.title ?? '' },
          ]}
        />
        <div className="mt-4">
          <ButtonLink to={`/host/listings/${id}/preview`} variant="secondary" icon="eye">
            See the guest preview
          </ButtonLink>
        </div>
      </section>

      {canSubmit ? (
        <section className="flex flex-col items-start gap-3 rounded-md bg-stone p-5 sm:p-6">
          {missing.length ? (
            <p role="alert" className="text-[15px] font-medium text-warning">
              {missing.length} {missing.length === 1 ? 'item needs' : 'items need'} work. Fix {missing.length === 1 ? 'it' : 'them'} to send the listing.
            </p>
          ) : (
            <p className="text-[15px] text-ink-2">All items are done. After you send it, steps 1 to 4 are read-only until the admin decides.</p>
          )}
          <Button size="lg" onClick={send} loading={submit.isPending} loadingText="Sending" disabled={missing.length > 0 && detail.missing.length > 0}>
            {status === 'CHANGES_REQUESTED' ? 'Send for review again' : 'Submit for review'}
          </Button>
        </section>
      ) : status === 'PENDING_REVIEW' ? (
        <div className="flex flex-wrap gap-3">
          <ButtonLink to={`/host/listings/${id}/edit/5`} variant="secondary">
            Edit price
          </ButtonLink>
          <ButtonLink to={`/host/listings/${id}/calendar`} variant="secondary">
            Open calendar
          </ButtonLink>
        </div>
      ) : null}
    </StepFrame>
  )
}

function summaryOf(n: number, d: ListingDetail) {
  const s = d.stay
  switch (n) {
    case 1:
      return `${s.title}, up to ${s.guests} guests`
    case 2:
      return `${s.area}, ${s.region}. Address saved.`
    case 3:
      return `${s.amenities.length} amenities`
    case 4:
      return `${s.photos.length} photos`
    default:
      return `${inr(s.pricing.baseRate)} a night`
  }
}
