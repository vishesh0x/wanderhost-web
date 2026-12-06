import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { GuestCount, Quote, Stay } from '@/lib/types'
import { cn } from '@/lib/cn'
import { dateRange, dateWithDay, guestsLabel, inr, nightsBetween, place, plural } from '@/lib/format'
import { Banner, Button, Icon, ReceiptLines, PhotoBox, RangeCalendar, TextField, Modal, type RangeValue } from '@/components/ui'
import { GuestPicker } from '@/components/search/SearchBar'
import { clock } from './helpers'

/** Numbered section of the checkout form. */
export function CheckoutSection({ n, title, children, id }: { n: number; title: string; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-t border-hairline py-8 sm:grid-cols-[3.25rem_minmax(0,1fr)] sm:gap-x-4">
      <span aria-hidden="true" className="text-number pt-0.5 text-[28px] leading-none text-muted/70">
        {n}
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-title-3 mb-5">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

/** Dates and guests rows with Change buttons. */
export function TripRow({ label, value, onChange, changeLabel }: { label: string; value: ReactNode; onChange: () => void; changeLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-[14px] text-muted">{label}</p>
        <p className="text-[17px] font-semibold">{value}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={onChange} aria-label={changeLabel}>
        Change
      </Button>
    </div>
  )
}

export function DatesModal({
  open,
  onClose,
  stay,
  value,
  onSave,
}: {
  open: boolean
  onClose: () => void
  stay: Stay
  value: RangeValue
  onSave: (v: { checkIn: string; checkOut: string }) => void
}) {
  const [draft, setDraft] = useState<RangeValue>(value)
  useEffect(() => {
    if (open) setDraft(value)
  }, [open, value])
  const n = draft.checkIn && draft.checkOut ? nightsBetween(draft.checkIn, draft.checkOut) : 0
  const { minNights, maxNights } = stay.availability
  const bad = n > 0 && (n < minNights || n > maxNights)
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change your dates"
      description={`This stay needs ${minNights} to ${maxNights} nights.`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep my dates
          </Button>
          <Button
            disabled={!draft.checkIn || !draft.checkOut || bad}
            onClick={() => {
              if (draft.checkIn && draft.checkOut) onSave({ checkIn: draft.checkIn, checkOut: draft.checkOut })
            }}
          >
            Save dates
          </Button>
        </>
      }
    >
      <RangeCalendar value={draft} onChange={setDraft} blocked={stay.blocked} minNights={minNights} maxNights={maxNights} />
      <p className="mt-4 text-[15px] text-ink-2" role="status">
        {draft.checkIn && draft.checkOut
          ? `${dateRange(draft.checkIn, draft.checkOut)}, ${plural(n, 'night')}`
          : draft.checkIn
            ? 'Now pick your check-out day.'
            : 'Pick your check-in day.'}
      </p>
    </Modal>
  )
}

export function GuestsModal({ open, onClose, stay, value, onSave }: { open: boolean; onClose: () => void; stay: Stay; value: GuestCount; onSave: (g: GuestCount) => void }) {
  const [draft, setDraft] = useState<GuestCount>(value)
  useEffect(() => {
    if (open) setDraft(value)
  }, [open, value])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change your guests"
      description={`This stay allows ${plural(stay.guests, 'guest')}.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep my guests
          </Button>
          <Button onClick={() => onSave(draft)}>Save guests</Button>
        </>
      }
    >
      <GuestPicker value={draft} onChange={setDraft} max={stay.guests} />
    </Modal>
  )
}

/** Stone summary panel: stay, dates, price lines, total, hold timer. */
export function SummaryPanel({
  stay,
  checkIn,
  checkOut,
  guests,
  quote,
  updating,
  holdMs,
  checking,
  unavailable,
  className,
}: {
  stay: Stay
  checkIn: string
  checkOut: string
  guests: GuestCount
  quote?: Quote
  updating?: boolean
  holdMs: number | null
  checking?: boolean
  unavailable?: boolean
  className?: string
}) {
  return (
    <aside aria-label="Trip summary" className={cn('rounded-md bg-stone p-6', className)}>
      <div className="flex gap-4">
        <PhotoBox photo={stay.photos[0]} ratio="aspect-square" showCaption={false} className="w-[88px] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold leading-snug">{stay.title}</h2>
          <p className="mt-1 text-[14px] text-ink-2">{place(stay)}</p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line/70 pt-4 text-[14px]">
        <dt className="text-ink-2">Check in</dt>
        <dd className="font-semibold">
          {dateWithDay(checkIn)}, after {stay.rules.checkInAfter}
        </dd>
        <dt className="text-ink-2">Check out</dt>
        <dd className="font-semibold">
          {dateWithDay(checkOut)}, before {stay.rules.checkOutBefore}
        </dd>
        <dt className="text-ink-2">Guests</dt>
        <dd className="font-semibold">{guestsLabel(guests)}</dd>
      </dl>
      <div className="mt-5 border-t border-line/70 pt-5">
        {unavailable ? (
          <p className="text-[14px] text-ink-2">These dates are not free. Pick new dates to see the price.</p>
        ) : quote ? (
          <>
            <ReceiptLines lines={quote.lines} total={quote.total} dim={updating} />
            {updating ? (
              <p className="mt-2 flex items-center gap-2 text-[13px] text-ink-2" role="status">
                <Icon name="refresh" size={14} className="animate-spin-slow" /> Updating the price for your dates
              </p>
            ) : null}
          </>
        ) : (
          <div className="space-y-2" aria-hidden="true">
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-5/6" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton mt-4 h-9 w-2/3" />
          </div>
        )}
      </div>
      {unavailable ? null : <HoldTimer holdMs={holdMs} checking={checking} />}
    </aside>
  )
}

export function HoldTimer({ holdMs, checking, className }: { holdMs: number | null; checking?: boolean; className?: string }) {
  const low = holdMs !== null && holdMs <= 60_000
  return (
    <p className={cn('mt-4 flex items-center gap-2 text-[14px] font-semibold', low && 'text-warning', className)}>
      <Icon name="clock" size={16} />
      {checking ? (
        <span role="status">We are checking your dates.</span>
      ) : holdMs === null ? (
        <span>We hold these dates when the price is ready.</span>
      ) : (
        <span role="timer">
          We hold these dates for you for <span className="tabular">{clock(holdMs)}</span>.
        </span>
      )}
    </p>
  )
}

export interface Suggestion {
  checkIn: string
  checkOut: string
  total: number
}

/** 409 DATES_TAKEN: the form keeps its data. Suggestions update the dates. */
export function ConflictBanner({
  checkIn,
  checkOut,
  suggestions,
  onPick,
  onChangeDates,
  searchTo,
}: {
  checkIn: string
  checkOut: string
  suggestions: Suggestion[]
  onPick: (s: Suggestion) => void
  onChangeDates: () => void
  searchTo: string
}) {
  return (
    <div role="alert" className="rounded-md bg-warning-tint px-5 py-5 text-ink">
      <div className="flex items-start gap-3">
        <Icon name="alert" size={18} className="mt-0.5 text-warning" />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold">These dates were just booked</p>
          <p className="mt-1 text-[15px]">
            Another guest booked {dateRange(checkIn, checkOut)} a moment ago. We did not charge you. Your details are saved.
          </p>
          {suggestions.length ? (
            <div className="mt-4">
              <p className="text-[14px] font-semibold">These nearby dates are free:</p>
              <ul className="mt-2 flex flex-wrap gap-3">
                {suggestions.map((s) => (
                  <li key={s.checkIn}>
                    <button
                      type="button"
                      onClick={() => onPick(s)}
                      className="min-h-11 rounded-md border border-line bg-white px-4 text-left text-[14px] transition-colors hover:border-ink"
                    >
                      <span className="block font-semibold">{dateRange(s.checkIn, s.checkOut)}</span>
                      <span className="block text-ink-2">{inr(s.total)} total</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button variant="secondary" size="sm" onClick={onChangeDates}>
              Pick new dates
            </Button>
            <Link to={searchTo} className="text-[14px] font-semibold underline underline-offset-4">
              See similar stays
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

/** 409 PRICE_CHANGED: old and new total side by side. */
export function PriceChangedPanel({ oldTotal, newTotal, onAccept, onBack, busy }: { oldTotal: number; newTotal: number; onAccept: () => void; onBack: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="rounded-md border border-line bg-white p-5 sm:p-6">
      <h2 className="text-title-3">The total changed</h2>
      <p className="mt-1 text-[15px] text-ink-2">The price is not the same as when you opened this page. Accept the new total to continue. We did not charge you yet.</p>
      <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-md bg-hairline">
        <div className="bg-stone px-4 py-4">
          <p className="text-[13px] text-muted">It was</p>
          <p className="text-number mt-1 text-[24px] leading-none text-muted line-through decoration-1">{inr(oldTotal)}</p>
        </div>
        <div className="bg-white px-4 py-4">
          <p className="text-[13px] text-muted">It is now</p>
          <p className="text-number mt-1 text-[30px] leading-none">{inr(newTotal)}</p>
          <p className={cn('mt-1 text-[13px] font-semibold', newTotal > oldTotal ? 'text-warning' : 'text-success')}>
            {newTotal > oldTotal ? `${inr(newTotal - oldTotal)} more` : `${inr(oldTotal - newTotal)} less`}
          </p>
        </div>
      </div>
      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          Back
        </Button>
        <Button onClick={onAccept} loading={busy} loadingText="Processing">
          Accept new total {inr(newTotal)}
        </Button>
      </div>
    </div>
  )
}

/** Bank or UPI step (3-D Secure and UPI approval, simulated). */
export function PaymentStepModal({
  open,
  method,
  upiId,
  total,
  busy,
  error,
  onApprove,
  onCancel,
}: {
  open: boolean
  method: 'CARD' | 'UPI'
  upiId?: string
  total: number
  busy: boolean
  error?: string | null
  onApprove: () => void
  onCancel: () => void
}) {
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setOtp('')
      setOtpError(null)
    }
  }, [open])
  const upi = method === 'UPI'
  return (
    <Modal
      open={open}
      onClose={onCancel}
      locked={busy}
      size="sm"
      title={upi ? `Approve ${inr(total)} in your UPI app` : 'Your bank asks for a one-time code'}
      description={upi ? `We sent a request to ${upiId ?? 'your UPI app'}.` : `Your bank sent a 6-digit code to your phone. It is for a payment of ${inr(total)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            loading={busy}
            loadingText="Processing"
            onClick={() => {
              if (!upi && !/^\d{6}$/.test(otp)) {
                setOtpError('Type the 6 digits from your bank.')
                return
              }
              onApprove()
            }}
          >
            {upi ? 'Approve payment' : 'Confirm code'}
          </Button>
        </>
      }
    >
      {upi ? (
        <div className="flex items-start gap-3 rounded-md bg-stone px-4 py-4 text-[15px] text-ink-2">
          <Icon name="phone" size={18} className="mt-0.5 text-ink" />
          <p>Open your UPI app. Check that the amount is {inr(total)}. Then approve. This is a demo: press Approve payment.</p>
        </div>
      ) : (
        <TextField
          label="One-time code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={otp}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, ''))
            setOtpError(null)
          }}
          error={otpError}
          hint="Demo: type any 6 digits."
          autoFocus
        />
      )}
      {error ? <p className="mt-4 text-[14px] font-medium text-error">{error}</p> : null}
      <Banner tone="info" icon={false} className="mt-5">
        We charge you only after the {upi ? 'approval' : 'code'}. Do not close this page.
      </Banner>
    </Modal>
  )
}
