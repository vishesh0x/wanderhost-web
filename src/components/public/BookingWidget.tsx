import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { cn } from '@/lib/cn'
import type { Quote, Stay } from '@/lib/types'
import { date, dateRange, inr, plural } from '@/lib/format'
import { GST_PCT, SERVICE_FEE_PCT } from '@/lib/pricing'
import { guestTotal, guestsLabel, tripSearch, type TripQuery } from '@/lib/searchState'
import { isApiError } from '@/api/client'
import { useQuote } from '@/api/public'
import { useAuth } from '@/auth/AuthContext'
import { AllInPrice, Banner, Button, Icon, Modal, Popover, RangeCalendar, ReceiptLines, Spinner } from '@/components/ui'
import { GuestPicker } from '@/components/search/SearchBar'

type Update = (patch: Partial<TripQuery>, opts?: { replace?: boolean }) => void

export interface Suggestion {
  checkIn: string
  checkOut: string
  total: number
}

/** All booking state for one stay: quote, errors, and the book action. */
export function useBooking(stay: Stay, trip: TripQuery) {
  const { requireAuth } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const guests = guestTotal(trip.guests)
  const hasDates = !!(trip.checkIn && trip.checkOut)
  const q = useQuote(stay.id, trip.checkIn, trip.checkOut, guests)
  const err = hasDates && q.isError && isApiError(q.error) ? q.error : null
  const quote: Quote | undefined = hasDates && !q.isError ? q.data : undefined
  const updating = hasDates && q.isFetching
  const suggestions = ((err?.problem.suggestions as Suggestion[] | undefined) ?? []).slice(0, 2)

  let blocked: string | null = null
  if (err) {
    if (err.code === 'MIN_NIGHTS') blocked = `The minimum stay is ${plural(stay.availability.minNights, 'night')}. Pick a later check-out.`
    else if (err.code === 'MAX_NIGHTS') blocked = `The maximum stay is ${plural(stay.availability.maxNights, 'night')}. Pick an earlier check-out.`
    else if (err.code === 'TOO_MANY_GUESTS') blocked = `This stay allows ${stay.guests} guests. Lower the guest count.`
    else if (err.code === 'BAD_DATES' || err.code === 'PAST_DATES') blocked = 'Pick check-in and check-out dates from today on.'
    else if (err.code !== 'DATES_TAKEN') blocked = 'We could not get the price. Try again in a minute.'
  }
  const taken = err?.code === 'DATES_TAKEN'
  const ready = !!quote && !err && !updating

  function book() {
    if (!quote) return
    const sp = new URLSearchParams(tripSearch({ checkIn: trip.checkIn, checkOut: trip.checkOut, guests: trip.guests }))
    sp.set('quoteId', quote.id)
    requireAuth(
      () => nav(`/book/${stay.id}?${sp.toString()}`, { state: { back: loc.pathname + loc.search } }),
      'Log in to book. After log-in, you go on to checkout.',
    )
  }
  return { q, quote, err, taken, blocked, suggestions, updating, ready, hasDates, guests, book, retry: () => void q.refetch() }
}
export type Booking = ReturnType<typeof useBooking>

export function DatesModal({ open, onClose, stay, trip, update }: { open: boolean; onClose: () => void; stay: Stay; trip: TripQuery; update: Update }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Pick your dates"
      description={`Minimum stay is ${plural(stay.availability.minNights, 'night')}. Dates with a line through them are booked.`}
      size="lg"
      footer={
        <>
          <Button variant="link" className="sm:mr-auto" onClick={() => update({ checkIn: undefined, checkOut: undefined })}>Clear dates</Button>
          <Button onClick={onClose}>{trip.checkIn && trip.checkOut ? 'Done' : 'Close'}</Button>
        </>
      }
    >
      <div className="pt-8">
        <RangeCalendar value={{ checkIn: trip.checkIn, checkOut: trip.checkOut }} onChange={(v) => update({ checkIn: v.checkIn, checkOut: v.checkOut })} blocked={stay.blocked} minNights={stay.availability.minNights} maxNights={stay.availability.maxNights} />
      </div>
    </Modal>
  )
}

function DateField({ label, value, onClick }: { label: string; value?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-haspopup="dialog" className="flex min-h-14 flex-col justify-center rounded-md border border-line bg-white px-3.5 py-2 text-left transition-colors duration-150 hover:border-ink">
      <span className="text-[12px] font-semibold text-ink-2">{label}</span>
      <span className={cn('tabular text-[15px] font-medium', !value && 'text-muted')}>{value ? date(value) : 'Add date'}</span>
    </button>
  )
}

export function BookingWidget({ stay, trip, update, b, id = 'booking' }: { stay: Stay; trip: TripQuery; update: Update; b: Booking; id?: string }) {
  const [datesOpen, setDatesOpen] = useState(false)
  const instant = stay.availability.instantBook
  const quote = b.quote
  const service = quote?.lines.find((l) => l.label === 'Service fee')?.amount
  const gst = quote?.lines.find((l) => l.label.startsWith('GST'))?.amount

  return (
    <aside id={id} aria-label="Booking" className="scroll-mt-24 rounded-md bg-stone p-5 sm:p-6">
      <div className="flex min-h-[72px] items-start justify-between gap-3" aria-live="polite">
        {quote ? (
          <AllInPrice total={quote.total} nights={quote.nights} nightly={quote.nightly} size="xl" className={cn('transition-opacity duration-200', b.updating && 'opacity-45')} />
        ) : (
          <div className="flex flex-col">
            <span className="text-number text-[32px] leading-none">{inr(stay.pricing.baseRate)}</span>
            <span className="mt-1 text-[13px] text-muted">a night before fees. Add dates for the total.</span>
          </div>
        )}
        {b.updating ? <Spinner size={18} label="Updating the price" className="mt-2 text-ink-2" /> : null}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <DateField label="Check in" value={trip.checkIn} onClick={() => setDatesOpen(true)} />
        <DateField label="Check out" value={trip.checkOut} onClick={() => setDatesOpen(true)} />
      </div>
      <div className="mt-2">
        <Popover
          label="Guests"
          className="w-[min(92vw,340px)] px-5 py-2"
          trigger={({ toggle, open, id: pid }) => (
            <button type="button" onClick={toggle} aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? pid : undefined} className="flex min-h-14 w-full items-center justify-between rounded-md border border-line bg-white px-3.5 py-2 text-left transition-colors duration-150 hover:border-ink">
              <span className="flex flex-col">
                <span className="text-[12px] font-semibold text-ink-2">Guests</span>
                <span className="text-[15px] font-medium">{guestsLabel(trip.guests)}</span>
              </span>
              <Icon name="chevD" size={16} className={cn('transition-transform duration-150', open && 'rotate-180')} />
            </button>
          )}
        >
          <GuestPicker value={trip.guests} onChange={(g) => update({ guests: g })} max={stay.guests} />
          {guestTotal(trip.guests) >= stay.guests ? <p className="pb-3 text-[13px] font-medium text-warning">This stay allows {stay.guests} guests. Infants do not count.</p> : null}
        </Popover>
      </div>

      {b.taken && trip.checkIn && trip.checkOut ? (
        <Banner tone="warning" live className="mt-4 !px-4" title={`${dateRange(trip.checkIn, trip.checkOut, { year: false })} is no longer free.`}>
          {b.suggestions.length ? 'Pick the nearest free dates:' : 'Pick other dates.'}
          {b.suggestions.length ? (
            <span className="mt-2 flex flex-col gap-2">
              {b.suggestions.map((s) => (
                <Button key={s.checkIn} size="sm" variant="secondary" className="justify-between bg-white" onClick={() => update({ checkIn: s.checkIn, checkOut: s.checkOut })}>
                  <span>{dateRange(s.checkIn, s.checkOut, { year: false })}</span>
                  <span className="tabular">{inr(s.total)}</span>
                </Button>
              ))}
            </span>
          ) : null}
        </Banner>
      ) : null}
      {b.blocked ? <p role="alert" className="mt-4 flex items-start gap-2 text-[14px] font-medium text-error"><Icon name="alert" size={16} className="mt-0.5" />{b.blocked}</p> : null}

      <Button
        size="lg"
        block
        className="mt-4"
        disabled={!!quote && !b.ready ? true : !!b.err}
        onClick={() => (b.hasDates ? b.book() : setDatesOpen(true))}
        aria-describedby={`${id}-note`}
      >
        {!b.hasDates ? 'Check dates' : instant ? 'Book now' : 'Request to book'}
      </Button>
      <p id={`${id}-note`} className="mt-3 text-[13px] text-ink-2">
        {instant ? 'Instant book. We charge you when you confirm on the next page.' : 'You are not charged yet. The host replies in 24 hours.'}
      </p>

      {quote ? (
        <div className="mt-5 border-t border-hairline pt-5">
          <ReceiptLines lines={quote.lines} total={quote.total} dim={b.updating} />
          <div className="mt-3 flex items-start justify-between gap-3">
            <p className="text-[13px] text-ink-2">
              The rate covers {stay.pricing.guestsIncluded} guests.{stay.pricing.extraGuestFee ? ` Each extra guest is ${inr(stay.pricing.extraGuestFee)} a night.` : ''}
            </p>
            <Popover
              align="right"
              label="Price breakdown"
              className="w-[min(86vw,300px)] p-4"
              trigger={({ toggle, open, id: pid }) => (
                <button type="button" onClick={toggle} aria-expanded={open} aria-controls={open ? pid : undefined} className="shrink-0 whitespace-nowrap text-[13px] font-semibold underline underline-offset-4">
                  Price breakdown
                </button>
              )}
            >
              <div className="text-[14px] text-ink-2">
                <p className="font-semibold text-ink">What is in the total</p>
                <p className="mt-2">Subtotal: nights, cleaning fee and extra guests, minus any discount.</p>
                <p className="mt-2">Service fee: {SERVICE_FEE_PCT}% of the subtotal{service !== undefined ? `, ${inr(service)}` : ''}. It pays for support and payments.</p>
                <p className="mt-2">GST: {GST_PCT}% of the subtotal{gst !== undefined ? `, ${inr(gst)}` : ''}.</p>
                <p className="mt-2">No other fees come later.</p>
              </div>
            </Popover>
          </div>
        </div>
      ) : null}
      <DatesModal open={datesOpen} onClose={() => setDatesOpen(false)} stay={stay} trip={trip} update={update} />
    </aside>
  )
}

/** Fixed bottom bar on small screens. */
export function MobileBookBar({ stay, b, onPickDates }: { stay: Stay; b: Booking; onPickDates: () => void }) {
  const instant = stay.availability.instantBook
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-hairline bg-white px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(28,37,65,0.25)] lg:hidden">
      <div className={cn('min-w-0 transition-opacity duration-200', b.updating && 'opacity-45')}>
        {b.quote ? (
          <>
            <p className="text-number text-[22px] leading-none">{inr(b.quote.total)}</p>
            <p className="mt-1 truncate text-[12px] text-muted">for {plural(b.quote.nights, 'night')}, all in</p>
          </>
        ) : (
          <>
            <p className="text-number text-[22px] leading-none">{inr(stay.pricing.baseRate)}</p>
            <p className="mt-1 text-[12px] text-muted">a night. Add dates for the total.</p>
          </>
        )}
      </div>
      <Button
        size="lg"
        disabled={b.hasDates && !b.ready && !!b.quote}
        onClick={() => (b.ready ? b.book() : onPickDates())}
      >
        {b.ready ? (instant ? 'Book now' : 'Request to book') : b.err ? 'Change dates' : 'Check dates'}
      </Button>
    </div>
  )
}
