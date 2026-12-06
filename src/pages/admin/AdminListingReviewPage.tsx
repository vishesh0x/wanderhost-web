import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useAdminListing, useClaimListing, useListingDecision, type AdminListingDetail, type ListingDecision } from '@/api/admin'
import { Banner, Button, Checkbox, Icon, KeyValue, ListingStatusTag, Modal, PhotoBox, RadioCard, SelectField, Skeleton, TextArea, TextLink, useToast } from '@/components/ui'
import { DecisionPanel, SectionTitle, Signal } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { bedsLine, inr, plural, time } from '@/lib/format'
import { POLICY_NAMES } from '@/lib/pricing'

const STEPS: Record<number, string> = {
  1: 'Basics', 2: 'Location', 3: 'Amenities', 4: 'Photos', 5: 'Pricing', 6: 'Availability', 7: 'Rules and policy',
}

const CODES = [
  'Photos do not show this place',
  'Address is false or missing',
  'House rules break the law',
  'Price is not real',
  'Duplicate of another listing',
  'Unsafe place',
]

interface NoteRow { key: number; step: number; text: string }

export default function AdminListingReviewPage() {
  const { id = '' } = useParams()
  const q = useAdminListing(id)
  if (q.isLoading) return <ReviewSkeleton />
  if (q.error || !q.data) return <QueryError error={q.error} retry={() => void q.refetch()} notFound={{ title: 'We cannot find this listing', text: 'The listing may be deleted. Go back to the queue.' }} />
  return <Review d={q.data} />
}

function ReviewSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]" aria-busy="true" aria-label="Loading listing">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-16 w-3/4" />
        <Skeleton className="h-64" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-[560px]" />
    </div>
  )
}

function Review({ d }: { d: AdminListingDetail }) {
  const { stay, row, host } = d
  const toast = useToast()
  const nav = useNavigate()
  const claim = useClaimListing()
  const decide = useListingDecision(stay.id)

  const pending = stay.status === 'PENDING_REVIEW'
  const live = stay.status === 'PUBLISHED'
  const mine = row.claimedByMe
  const others = !!row.claimedBy && !mine
  const canDecide = (pending && mine) || live

  const [decision, setDecision] = useState<ListingDecision>(live ? 'SUSPEND' : 'APPROVE')
  const [checks, setChecks] = useState<Record<string, boolean>>({})
  const [note, setNote] = useState(live ? '' : 'All 4 checks passed.')
  const [codes, setCodes] = useState<string[]>([])
  const [notes, setNotes] = useState<NoteRow[]>([{ key: 1, step: 4, text: '' }])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const refs = useRef<Record<string, HTMLElement | null>>({})

  // Pick the first note step from the host's own checks when the decision changes.
  useEffect(() => {
    setErrors({})
    if (decision === 'APPROVE') setNote((n) => (n.trim() === '' ? 'All 4 checks passed.' : n))
    else setNote((n) => (n === 'All 4 checks passed.' ? '' : n))
  }, [decision])

  const allChecked = d.checks.every((c) => checks[c.key])
  const hostFirst = host.name.split(' ')[0]

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (decision === 'APPROVE' && !allChecked) e.checks = 'Tick all 4 checks before you publish.'
    if (!note.trim()) e.note = decision === 'APPROVE' ? 'Write a reason. It goes to the audit log.' : 'Write a note to the host.'
    if ((decision === 'REJECT' || decision === 'SUSPEND') && codes.length === 0) e.codes = 'Pick at least one reason code.'
    if (decision === 'REQUEST_CHANGES' && !notes.some((n) => n.text.trim())) e.notes = 'Add a note to at least one step.'
    setErrors(e)
    const first = Object.keys(e)[0]
    if (first) refs.current[first]?.focus()
    return !first
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (validate()) {
      setServerError(null)
      setConfirm(true)
    }
  }

  function send() {
    decide.mutate(
      {
        decision,
        reasonCodes: codes,
        note: note.trim(),
        notes: decision === 'REQUEST_CHANGES' ? notes.filter((n) => n.text.trim()).map((n) => ({ step: n.step, text: n.text.trim() })) : [],
      },
      {
        onSuccess: (r) => {
          setConfirm(false)
          toast.success(
            decision === 'APPROVE' ? `${stay.title} is live. ${hostFirst} gets an email.`
            : decision === 'REQUEST_CHANGES' ? `Sent back to ${hostFirst}. The notes are on each step.`
            : decision === 'REJECT' ? `Rejected. ${hostFirst} sees your note.`
            : `Suspended. ${plural(r.emailed, 'guest')} with trips get an email.`,
          )
          nav('/admin/listings')
        },
        onError: (err) => {
          setConfirm(false)
          if (isApiError(err) && err.status === 422) setServerError(Object.values(err.fieldErrors)[0] ?? err.message)
          else if (isApiError(err, 'CLAIMED') || isApiError(err, 'NOT_PENDING') || isApiError(err, 'NOT_LIVE')) setServerError(err.message)
          else toast.error('We could not save the decision. Try again in a minute.')
        },
      },
    )
  }

  const confirmCopy = useMemo(() => {
    switch (decision) {
      case 'APPROVE': return { title: `Publish ${stay.title}?`, text: `The listing goes live now. ${hostFirst} gets an email.`, label: 'Publish listing' }
      case 'REQUEST_CHANGES': return { title: `Send ${stay.title} back?`, text: `${hostFirst} sees your notes on each step and fixes them.`, label: `Send back to ${hostFirst}` }
      case 'REJECT': return { title: `Reject ${stay.title}?`, text: `${hostFirst} sees your note. The host cannot send this listing again.`, label: 'Reject listing' }
      default: return { title: `Suspend ${stay.title}?`, text: 'The listing goes offline now. Guests with trips get an email.', label: 'Suspend listing' }
    }
  }, [decision, stay.title, hostFirst])

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      {/* Guest view */}
      <div className="flex min-w-0 flex-col gap-10">
        <div>
          <Link to="/admin/listings" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline underline-offset-4">
            <Icon name="chevL" size={16} />
            All listings
          </Link>
          <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1">
            <ListingStatusTag status={stay.status} />
            <span className="text-[14px] text-ink-2">{row.kind === 'REVISION' ? 'Change to a live listing' : 'New listing'}</span>
          </div>
          <h1 className="text-title-1 text-balance">{stay.title}</h1>
          <p className="mt-3 max-w-2xl text-[16px] text-ink-2">
            {host.name}, host since {new Date(host.joinedAt).getFullYear()}, {host.flags ? plural(host.flags, 'flag') : 'no flags'}. {stay.area}, {stay.city}.
          </p>
          {row.signals.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1">
              {row.signals.map((s) => (
                <li key={s}><Signal text={s} /></li>
              ))}
            </ul>
          ) : null}
        </div>

        <section aria-labelledby="photos-h" className="flex flex-col gap-3">
          <SectionTitle id="photos-h">{plural(stay.photos.length, 'photo')}</SectionTitle>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {stay.photos.map((p) => (
              <li key={p.id}>
                <PhotoBox photo={p} />
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="stay-h" className="flex flex-col gap-4">
          <SectionTitle id="stay-h">What guests see</SectionTitle>
          <p className="text-[15px] text-ink-2">{stay.typeLabel}. {bedsLine(stay)}. Up to {plural(stay.guests, 'guest')}.</p>
          <p className="max-w-prose text-[16px] leading-relaxed">{stay.description}</p>
          <p className="text-[15px] text-ink-2">Amenities: {stay.amenities.join(', ')}.</p>
          <KeyValue
            cols={2}
            rows={[
              { k: 'Base rate', v: `${inr(stay.pricing.baseRate)} a night` },
              { k: 'Weekend rate', v: stay.pricing.weekendRate ? `${inr(stay.pricing.weekendRate)} a night` : 'Same as base' },
              { k: 'Cleaning fee', v: inr(stay.pricing.cleaningFee) },
              { k: 'Extra guest fee', v: `${inr(stay.pricing.extraGuestFee)} after ${plural(stay.pricing.guestsIncluded, 'guest')}` },
              { k: 'Weekly discount', v: `${stay.pricing.weeklyDiscountPct}%` },
              { k: 'Monthly discount', v: `${stay.pricing.monthlyDiscountPct}%` },
            ]}
          />
        </section>

        <section aria-labelledby="rules-h" className="flex flex-col gap-3">
          <SectionTitle id="rules-h">House rules and address</SectionTitle>
          <KeyValue
            cols={2}
            rows={[
              { k: 'Check in', v: `After ${stay.rules.checkInAfter}` },
              { k: 'Check out', v: `Before ${stay.rules.checkOutBefore}` },
              { k: 'Guests', v: `Up to ${stay.rules.maxGuests}` },
              { k: 'Pets', v: stay.rules.petsAllowed ? `Up to ${stay.rules.petsAllowed}` : 'Not allowed' },
              { k: 'Parties', v: stay.rules.partiesAllowed ? 'Allowed' : 'Not allowed' },
              { k: 'Smoking', v: stay.rules.smokingAllowed ? 'Allowed' : 'Not allowed' },
              { k: 'Quiet hours', v: stay.rules.quietHours ?? 'None' },
              { k: 'Cancellation', v: POLICY_NAMES[stay.cancellation] },
            ]}
          />
          <p className="text-[15px] text-ink-2">{d.addressText}</p>
        </section>

        <section aria-labelledby="host-h" className="flex flex-col gap-3">
          <SectionTitle id="host-h">Host history</SectionTitle>
          <KeyValue
            cols={2}
            rows={[
              { k: 'Host', v: <TextLink to={`/admin/users/${host.id}`}>{host.name}</TextLink> },
              { k: 'Account', v: host.status === 'ACTIVE' ? 'Active' : host.status === 'SUSPENDED' ? 'Suspended' : 'Email not verified' },
              { k: 'Listings', v: `${host.listings.total}, ${host.listings.live} live` },
              { k: 'Flags', v: host.flags },
              { k: 'Disputes', v: host.disputes },
            ]}
          />
        </section>
      </div>

      {/* Decision */}
      <DecisionPanel title="Decision">
        <div className="flex min-w-0 flex-col gap-6">
          {pending && mine ? (
            <p className="text-[14px] text-ink-2" role="status">You have this item until {time(row.claimedUntil!)}.</p>
          ) : null}
          {others ? (
            <Banner tone="warning" live>{row.claimedBy} has this item until {time(row.claimedUntil!)}. Ask them to release it, or wait.</Banner>
          ) : null}
          {pending && !mine && !others ? (
            <Banner
              tone="info"
              action={
                <Button
                  size="sm"
                  loading={claim.isPending}
                  loadingText="Claiming"
                  onClick={() => claim.mutate(stay.id, { onError: () => toast.error('We could not claim this listing. Try again.') })}
                >
                  Claim
                </Button>
              }
            >
              Claim this listing to decide. You then have it for 30 minutes.
            </Banner>
          ) : null}
          {!pending && !live ? (
            <Banner tone="info" icon={false}>
              This listing is not waiting for a decision. Its status is {stay.status.toLowerCase().replace(/_/g, ' ')}.
            </Banner>
          ) : null}

          {d.changes.length > 0 ? (
            <section aria-labelledby="changes-h">
              <h3 id="changes-h" className="mb-2 text-[17px] font-bold">Changes since the last version</h3>
              <dl className="border-t border-hairline">
                {d.changes.map((c) => (
                  <div key={c.field} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b border-hairline py-2.5 text-[14px]">
                    <dt className="font-semibold">{c.field}</dt>
                    <dd>
                      <del className="block text-muted">{c.before}</del>
                      <ins className="block font-medium no-underline">{c.after}</ins>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : (
            <p className="text-[14px] text-ink-2">{row.kind === 'REVISION' ? 'No field changed.' : 'New listing. There is no earlier version.'}</p>
          )}

          {stay.status === 'CHANGES_REQUESTED' && d.adminNotes.length > 0 ? (
            <section aria-labelledby="sent-h">
              <h3 id="sent-h" className="mb-2 text-[17px] font-bold">Notes sent to {hostFirst}</h3>
              <ul className="flex flex-col gap-2 text-[14px]">
                {d.adminNotes.map((n) => (
                  <li key={n.step}><strong>{STEPS[n.step] ?? `Step ${n.step}`}:</strong> {n.text}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {canDecide ? (
            <form onSubmit={submit} noValidate className="flex flex-col gap-6">
              {pending ? (
                <fieldset className="flex flex-col gap-1">
                  <legend className="mb-1 text-[17px] font-bold">Checks</legend>
                  {d.checks.map((c, i) => (
                    <div key={c.key}>
                      <Checkbox
                        ref={(el) => void (refs.current[i === 0 ? 'checks' : `check-${c.key}`] = el)}
                        label={c.label}
                        checked={!!checks[c.key]}
                        onChange={(e) => setChecks((x) => ({ ...x, [c.key]: e.target.checked }))}
                      />
                      {c.warn ? <p className="ml-8 -mt-0.5 mb-1"><Signal text={c.warn} /></p> : null}
                    </div>
                  ))}
                  {errors.checks ? (
                    <p className="flex items-start gap-1.5 text-[13px] font-medium text-error"><Icon name="alert" size={15} className="mt-0.5" />{errors.checks}</p>
                  ) : null}
                </fieldset>
              ) : null}

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-[17px] font-bold">Decision</legend>
                {pending ? (
                  <>
                    <RadioCard name="decision" value="APPROVE" checked={decision === 'APPROVE'} onChange={() => setDecision('APPROVE')} title="Publish" description="The listing goes live. The host gets an email." />
                    <RadioCard name="decision" value="REQUEST_CHANGES" checked={decision === 'REQUEST_CHANGES'} onChange={() => setDecision('REQUEST_CHANGES')} title="Send back for changes" description="Add a note to each step that needs a fix." />
                    <RadioCard name="decision" value="REJECT" checked={decision === 'REJECT'} onChange={() => setDecision('REJECT')} title="Reject" description="The host sees your reason." />
                  </>
                ) : (
                  <RadioCard name="decision" value="SUSPEND" checked onChange={() => undefined} title="Suspend this live listing" description="The listing goes offline. Guests with trips get an email." />
                )}
              </fieldset>

              {decision === 'REQUEST_CHANGES' ? (
                <fieldset className="flex flex-col gap-4">
                  <legend className="mb-1 text-[15px] font-semibold">Notes for each step</legend>
                  {notes.map((n, i) => (
                    <div key={n.key} className="flex flex-col gap-2 rounded-md bg-white p-3">
                      <SelectField
                        label={`Note ${i + 1}: step`}
                        value={n.step}
                        onChange={(e) => setNotes((x) => x.map((r) => (r.key === n.key ? { ...r, step: Number(e.target.value) } : r)))}
                      >
                        {Object.entries(STEPS).map(([k, v]) => (
                          <option key={k} value={k}>{k}. {v}</option>
                        ))}
                      </SelectField>
                      <TextArea
                        ref={(el) => void (i === 0 && (refs.current.notes = el))}
                        label={`Note ${i + 1}: what to fix`}
                        rows={2}
                        placeholder="Add 2 daylight photos of the main room."
                        value={n.text}
                        error={i === 0 ? errors.notes : undefined}
                        onChange={(e) => setNotes((x) => x.map((r) => (r.key === n.key ? { ...r, text: e.target.value } : r)))}
                      />
                      {notes.length > 1 ? (
                        <Button variant="ghost" size="sm" className="self-start" onClick={() => setNotes((x) => x.filter((r) => r.key !== n.key))}>
                          Remove note {i + 1}
                        </Button>
                      ) : null}
                    </div>
                  ))}
                  <Button variant="secondary" size="sm" icon="plus" className="self-start" onClick={() => setNotes((x) => [...x, { key: Date.now(), step: 1, text: '' }])}>
                    Add a note for another step
                  </Button>
                </fieldset>
              ) : null}

              {decision === 'REJECT' || decision === 'SUSPEND' ? (
                <fieldset className="flex flex-col gap-1">
                  <legend className="mb-1 text-[15px] font-semibold">Reason codes</legend>
                  {CODES.map((c, i) => (
                    <Checkbox
                      key={c}
                      ref={(el) => void (i === 0 && (refs.current.codes = el))}
                      label={c}
                      checked={codes.includes(c)}
                      onChange={(e) => setCodes((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))}
                    />
                  ))}
                  {errors.codes ? <p className="flex items-start gap-1.5 text-[13px] font-medium text-error"><Icon name="alert" size={15} className="mt-0.5" />{errors.codes}</p> : null}
                </fieldset>
              ) : null}

              <TextArea
                ref={(el) => void (refs.current.note = el)}
                label={decision === 'APPROVE' ? 'Reason (goes to the audit log)' : 'Note to the host (required)'}
                hint={decision === 'APPROVE' ? undefined : 'Also goes to the audit log. Say what to do next.'}
                rows={3}
                value={note}
                error={errors.note}
                onChange={(e) => setNote(e.target.value)}
              />

              {serverError ? <Banner tone="error" live>{serverError}</Banner> : null}

              <Button type="submit" size="lg" block variant={decision === 'REJECT' || decision === 'SUSPEND' ? 'danger' : 'primary'}>
                {confirmCopy.label}
              </Button>
            </form>
          ) : null}
        </div>
      </DecisionPanel>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title={confirmCopy.title}
        description={confirmCopy.text}
        size="sm"
        locked={decide.isPending}
      >
        <div className="flex flex-col gap-4">
          <blockquote className="rounded-md bg-stone px-4 py-3 text-[14px] text-ink-2">{note}</blockquote>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirm(false)} disabled={decide.isPending}>Cancel</Button>
            <Button variant={decision === 'REJECT' || decision === 'SUSPEND' ? 'danger' : 'primary'} loading={decide.isPending} loadingText="Saving" onClick={send}>
              {confirmCopy.label}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
