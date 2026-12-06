import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useCancelReservation, useReportGuest, useReservation, type ReservationDetail } from '@/api/host'
import { CANCEL_REASONS, HOST_CANCEL_FEE } from '@/api/hostRules'
import { HostStatus, ReplyBy, RequestButtons, VerifiedDot, guestName, guestTotal } from '@/components/host/bits'
import { Banner, Button, Icon, KeyValue, Modal, RadioCard, ReceiptLines, Skeleton, TextArea, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { dateRange, dateTime, dateWithDay, guestsLabel, inr, monthName, nightsBetween, parseDay, plural, today } from '@/lib/format'

export default function ReservationDetailPage() {
  const { id = '' } = useParams()
  const q = useReservation(id)

  if (q.error)
    return (
      <QueryError
        error={q.error}
        retry={q.refetch}
        notFound={{ title: 'We cannot find this booking', text: 'Go to your reservations to pick another.' }}
        noAccess={{ title: 'This booking is not yours', text: 'You can only open bookings for your own listings.', backTo: '/host/reservations', backLabel: 'Go to my reservations' }}
      />
    )
  if (q.isLoading || !q.data)
    return (
      <div aria-busy="true" aria-label="Loading the booking" className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-28" />
          <Skeleton className="h-24" />
          <Skeleton className="h-48" />
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  return <Detail r={q.data} />
}

function Detail({ r }: { r: ReservationDetail }) {
  const b = r.booking
  const name = guestName(r)
  const first = r.guest?.firstName ?? 'The guest'
  const nights = nightsBetween(b.checkIn, b.checkOut)
  const isReq = b.status === 'REQUESTED'
  const canCancel = b.status === 'CONFIRMED' && b.checkIn > today()
  const [cancelling, setCancelling] = useState(false)
  const [reporting, setReporting] = useState(false)
  const joined = r.guest ? `${monthName(parseDay(r.guestInfo.joinedAt).getMonth())} ${parseDay(r.guestInfo.joinedAt).getFullYear()}` : ''
  const verified = [r.guestInfo.idVerified && 'ID', r.guestInfo.emailVerified && 'email', r.guestInfo.phoneVerified && 'phone'].filter(Boolean) as string[]

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
      <div className="min-w-0">
        <Link to="/host/reservations" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4">
          <Icon name="chevL" size={16} />
          All reservations
        </Link>
        <p className="mt-2 flex flex-wrap items-center gap-x-3">
          <HostStatus status={b.status} />
          {isReq ? <ReplyBy iso={b.replyBy} /> : null}
        </p>
        <h1 className="text-title-1 mt-2 text-balance">
          {isReq ? `${name} wants to stay ${dateRange(b.checkIn, b.checkOut, { year: false })}` : `${name}, ${dateRange(b.checkIn, b.checkOut, { year: false })}`}
        </h1>

        {b.message ? (
          <figure className="mt-7 rounded-md bg-stone px-6 py-5">
            <figcaption className="mb-1 text-[13px] text-ink-2">Message from {first}</figcaption>
            <blockquote className="text-[18px] leading-relaxed">
              <span aria-hidden="true">“</span>
              {b.message}
              <span aria-hidden="true">”</span>
            </blockquote>
          </figure>
        ) : (
          <p className="mt-7 text-[15px] text-ink-2">{first} did not write a message.</p>
        )}

        {b.status === 'CANCELLED_BY_HOST' || b.status === 'CANCELLED_BY_GUEST' || b.status === 'DECLINED' ? (
          <Banner tone={b.status === 'CANCELLED_BY_GUEST' ? 'info' : 'warning'} className="mt-6" title={b.status === 'DECLINED' ? 'You declined this request.' : b.status === 'CANCELLED_BY_HOST' ? 'You cancelled this booking.' : `${first} cancelled this booking.`}>
            {b.refund ? `${first} gets ${inr(b.refund.amount)} back. ` : b.status === 'DECLINED' ? `${first} gets the money back. ` : ''}
            {b.cancelReason || b.declineReason ? `Reason: ${b.cancelReason ?? b.declineReason}` : ''}
          </Banner>
        ) : null}

        <section aria-labelledby="about-h" className="mt-10">
          <h2 id="about-h" className="text-title-2">
            About {first}
          </h2>
          <KeyValue
            className="mt-3 max-w-[640px]"
            rows={[
              { k: 'Joined', v: joined },
              { k: 'Verified', v: verified.length ? verified.join(', ') : 'Nothing checked yet' },
              { k: 'Past stays', v: r.guestInfo.stays ? `${plural(r.guestInfo.stays, 'stay')} on WanderHost` : 'No stays yet' },
              { k: 'Reviews from hosts', v: <span className="font-normal text-ink-2">None yet</span> },
            ]}
          />
          <p className="mt-3"><VerifiedDot verified={r.guestInfo.idVerified} /></p>
        </section>

        <section aria-labelledby="trip-h" className="mt-10">
          <h2 id="trip-h" className="text-title-2">
            Trip
          </h2>
          <KeyValue
            className="mt-3 max-w-[640px]"
            rows={[
              { k: 'Listing', v: r.stay.title.split(',')[0] },
              { k: 'Check-in', v: `${dateWithDay(b.checkIn)}, after ${r.rules.checkInAfter}` },
              { k: 'Check-out', v: `${dateWithDay(b.checkOut)}, before ${r.rules.checkOutBefore}` },
              { k: 'Nights', v: nights },
              { k: 'Guests', v: guestsLabel(b.guests) + ` (${guestTotal(r)})` },
              { k: 'Booking number', v: <span className="tabular">{b.id}</span> },
            ]}
          />
        </section>

        <section aria-labelledby="tl-h" className="mt-10">
          <h2 id="tl-h" className="text-title-2">
            What happened
          </h2>
          <ol className="mt-4 max-w-[640px] border-l border-line pl-6">
            {b.timeline.map((t, i) => (
              <li key={i} className="relative pb-5 last:pb-0">
                <span aria-hidden="true" className="absolute -left-[29px] top-1.5 size-2.5 rounded-full bg-ink" />
                <p className="font-semibold">{t.label}</p>
                <p className="text-[14px] text-ink-2">{dateTime(t.at)}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside aria-label="Your payout" className="h-fit rounded-md bg-stone p-6 lg:sticky lg:top-8">
        <h2 className="text-title-3">Your payout</h2>
        <ReceiptLines className="mt-4" lines={r.payoutLines} />
        <div className="mt-4 flex items-end justify-between border-t-2 border-ink pt-3">
          <span className="text-[15px] font-semibold">You earn</span>
          <span className="text-number text-[36px] leading-none text-success">{inr(r.payout)}</span>
        </div>
        <p className="mt-3 text-[14px] text-ink-2">
          {b.status === 'CONFIRMED' || b.status === 'COMPLETED' || isReq
            ? `Paid to ${r.payoutAccount} on ${dateWithDay(r.payoutDate)}, 24 hours after check-in.`
            : 'No payout. The guest gets the money back.'}
        </p>
        <p className="mt-1 text-[13px] text-muted">
          The guest pays {inr(r.guestPaid)}: your price, {inr(r.serviceFee)} service fee and {inr(r.gst)} GST.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          {isReq ? (
            <>
              <RequestButtons row={r} size="lg" block />
              <p className="text-[13px] text-ink-2">
                If you accept, other requests for {dateRange(b.checkIn, b.checkOut, { year: false })} are declined for you.
                {r.competing ? ` Now: ${plural(r.competing, 'other request')}.` : ''}
              </p>
            </>
          ) : null}
          {canCancel ? (
            <Button variant="secondary" block onClick={() => setCancelling(true)}>
              Cancel this booking
            </Button>
          ) : null}
          {b.status === 'CONFIRMED' && !canCancel ? <p className="text-[13px] text-ink-2">Check-in has started. You cannot cancel. Use Report guest if there is a problem.</p> : null}
          <Button variant="ghost" block icon="flag" onClick={() => setReporting(true)}>
            Report guest
          </Button>
        </div>
      </aside>

      <CancelModal r={r} open={cancelling} onClose={() => setCancelling(false)} />
      <ReportModal r={r} open={reporting} onClose={() => setReporting(false)} />
    </div>
  )
}

function CancelModal({ r, open, onClose }: { r: ReservationDetail; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const cancel = useCancelReservation()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const first = r.guest?.firstName ?? 'The guest'

  function go() {
    if (!reason) return setError('Pick a reason.')
    cancel.mutate(
      { id: r.booking.id, reason },
      {
        onSuccess: (x) => {
          onClose()
          toast.success(`Booking cancelled. ${first} gets ${inr(x.refund)} back. You pay ${inr(x.penalty)}.`)
        },
        onError: (e) => {
          onClose()
          toast.error(isApiError(e) ? (e.problem.detail ?? e.message) : 'We could not cancel. Try again.')
        },
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={cancel.isPending}
      size="sm"
      title="Cancel this booking?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Keep the booking
          </Button>
          <Button variant="danger" onClick={go} loading={cancel.isPending} loadingText="Cancelling">
            Cancel booking
          </Button>
        </>
      }
    >
      <Banner tone="warning" title="Hosts who cancel pay a fee.">
        You pay {inr(HOST_CANCEL_FEE)}. {first} gets all {inr(r.guestPaid)} back. The dates open for other guests.
      </Banner>
      <fieldset className="mt-5 flex flex-col gap-2">
        <legend className="mb-2 text-[14px] font-semibold">Reason</legend>
        {CANCEL_REASONS.map((x) => (
          <RadioCard key={x} name="cancel-reason" value={x} checked={reason === x} onChange={(v) => (setReason(v), setError(''))} title={x} />
        ))}
        {error ? (
          <p role="alert" className="text-[13px] font-medium text-error">
            {error}
          </p>
        ) : null}
      </fieldset>
    </Modal>
  )
}

const REPORT_REASONS = ['The guest broke a house rule', 'The guest asked to pay outside WanderHost', 'The guest was rude or unsafe', 'Something else']

function ReportModal({ r, open, onClose }: { r: ReservationDetail; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const report = useReportGuest()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const first = r.guest?.firstName ?? 'the guest'

  function go() {
    if (!reason) return setError('Pick a reason.')
    report.mutate(
      { id: r.booking.id, reason, note },
      {
        onSuccess: () => {
          onClose()
          setReason('')
          setNote('')
          toast.success(`Thank you. Our team reviews your report about ${first}.`)
        },
        onError: () => toast.error('We could not send your report. Try again.'),
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={report.isPending}
      size="sm"
      title={`Report ${first}`}
      description={`${first} does not see your report. Our team reads it and may contact you.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={report.isPending}>
            Close
          </Button>
          <Button onClick={go} loading={report.isPending} loadingText="Sending">
            Send report
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[14px] font-semibold">Reason</legend>
        {REPORT_REASONS.map((x) => (
          <RadioCard key={x} name="report-reason" value={x} checked={reason === x} onChange={(v) => (setReason(v), setError(''))} title={x} />
        ))}
        {error ? (
          <p role="alert" className="text-[13px] font-medium text-error">
            {error}
          </p>
        ) : null}
      </fieldset>
      <TextArea wrapperClassName="mt-5" label="What happened" optional rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
    </Modal>
  )
}
