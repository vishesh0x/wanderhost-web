import { useState, type ReactNode } from 'react'
import { isApiError } from '@/api/client'
import { useAcceptReservation, useDeclineReservation, type ReservationRow } from '@/api/host'
import { DECLINE_REASONS } from '@/api/hostRules'
import { Button, Modal, RadioCard, Status, TextArea, bookingStatus, useToast } from '@/components/ui'
import type { BookingStatus } from '@/lib/types'
import { dateRange, plural, until, guestsLabel } from '@/lib/format'
import { cn } from '@/lib/cn'

export function guestName(r: ReservationRow) {
  return r.guest ? `${r.guest.firstName} ${r.guest.lastName}` : 'Guest'
}

export function guestTotal(r: ReservationRow) {
  return r.booking.guests.adults + r.booking.guests.children
}

/** "ID verified" with a green dot, or a neutral "ID not checked". */
export function VerifiedDot({ verified }: { verified: boolean }) {
  return verified ? <Status tone="success" className="text-[13px]">ID verified</Status> : <Status tone="neutral" className="text-[13px] font-medium">ID not checked</Status>
}

/** "Reply in 17 hours" in warning colour. */
export function ReplyBy({ iso, className }: { iso?: string; className?: string }) {
  if (!iso) return null
  const left = new Date(iso).getTime() - Date.now()
  return (
    <span className={cn('text-[14px] font-semibold text-warning', className)}>
      {left <= 0 ? 'Reply time ended' : `Reply in ${until(iso)}`}
    </span>
  )
}

export function stayLine(r: ReservationRow) {
  return `${dateRange(r.booking.checkIn, r.booking.checkOut, { year: false })}, ${plural(guestTotal(r), 'guest')}`
}

export function guestsText(r: ReservationRow) {
  return guestsLabel(r.booking.guests)
}

/* ------------------------------------------------------------------ */
/* Accept and decline, with toasts. Used in the dashboard, the list     */
/* and the detail page.                                                 */
/* ------------------------------------------------------------------ */

export function useRequestActions(row: ReservationRow, onDone?: () => void) {
  const toast = useToast()
  const accept = useAcceptReservation()
  const [declining, setDeclining] = useState(false)

  function doAccept() {
    accept.mutate(row.booking.id, {
      onSuccess: (r) => {
        const extra = r.autoDeclined ? ` We declined ${plural(r.autoDeclined, 'other request')} for the same dates.` : ''
        toast.success(`Accepted. ${guestName(row)} is booked for ${dateRange(row.booking.checkIn, row.booking.checkOut, { year: false })}.${extra}`)
        onDone?.()
      },
      onError: (e) => toast.error(isApiError(e) ? (e.problem.detail ?? e.message) : 'We could not accept this request. Try again.'),
    })
  }

  return { accept: doAccept, accepting: accept.isPending, declining, openDecline: () => setDeclining(true), closeDecline: () => setDeclining(false), onDone }
}

export function RequestButtons({ row, size = 'md', block, onDone, className }: { row: ReservationRow; size?: 'sm' | 'md' | 'lg'; block?: boolean; onDone?: () => void; className?: string }) {
  const a = useRequestActions(row, onDone)
  return (
    <div className={cn('flex flex-wrap gap-2', block && 'flex-col', className)}>
      <Button size={size} block={block} onClick={a.accept} loading={a.accepting} loadingText="Accepting" aria-label={`Accept ${guestName(row)}'s request`}>
        Accept
      </Button>
      <Button size={size} block={block} variant="secondary" onClick={a.openDecline} disabled={a.accepting} aria-label={`Decline ${guestName(row)}'s request`}>
        Decline
      </Button>
      <DeclineModal row={row} open={a.declining} onClose={a.closeDecline} onDone={onDone} />
    </div>
  )
}

export function DeclineModal({ row, open, onClose, onDone }: { row: ReservationRow; open: boolean; onClose: () => void; onDone?: () => void }) {
  const toast = useToast()
  const decline = useDeclineReservation()
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const first = row.guest?.firstName ?? 'The guest'

  function submit() {
    if (!reason) return setError('Pick a reason.')
    decline.mutate(
      { id: row.booking.id, reason, message: message.trim() || undefined },
      {
        onSuccess: () => {
          toast.success(`You declined ${first}'s request. ${first} gets the money back.`)
          onClose()
          onDone?.()
        },
        onError: (e) => {
          onClose()
          toast.error(isApiError(e) ? (e.problem.detail ?? e.message) : 'We could not decline this request. Try again.')
        },
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={decline.isPending}
      size="sm"
      title={`Decline ${first}'s request?`}
      description={`${first} gets the money back at once. Declines do not lower your ranking, but many declines do.`}
      footer={
        <>
          <Button variant="link" onClick={onClose} disabled={decline.isPending}>
            Keep the request
          </Button>
          <Button variant="danger" onClick={submit} loading={decline.isPending} loadingText="Declining">
            Decline request
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[14px] font-semibold">Reason ({first} does not see this)</legend>
        {DECLINE_REASONS.map((r) => (
          <RadioCard
            key={r}
            name={`decline-${row.booking.id}`}
            value={r}
            checked={reason === r}
            onChange={(v) => {
              setReason(v)
              setError('')
            }}
            title={r}
          />
        ))}
        {error ? (
          <p role="alert" className="text-[13px] font-medium text-error">
            {error}
          </p>
        ) : null}
      </fieldset>
      <TextArea
        wrapperClassName="mt-5"
        label={`Message to ${first}`}
        optional
        rows={3}
        maxLength={500}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        hint={`${first} sees this message. Say what would work, for example other dates.`}
      />
    </Modal>
  )
}

/** Small section heading used on host pages. */
export function SectionTitle({ children, note, action }: { children: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b border-hairline pb-3">
      <div>
        <h2 className="text-title-3">{children}</h2>
        {note ? <p className="mt-1 text-[14px] text-ink-2">{note}</p> : null}
      </div>
      {action}
    </div>
  )
}

/** Booking status in the host's words. */
export function HostStatus({ status, className }: { status: BookingStatus; className?: string }) {
  const s = bookingStatus[status]
  const label = status === 'REQUESTED' ? 'Request' : status === 'CANCELLED_BY_HOST' ? 'You cancelled' : s.label
  return (
    <Status tone={s.tone} className={className}>
      {label}
    </Status>
  )
}
