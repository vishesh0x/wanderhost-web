import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { GuestCount } from './types'
import { dateRange, guestsLabel } from './format'

/**
 * The URL keeps search, dates and guests, so a user can share or reload
 * any step (plan/RouteMap). Shared by home, search, stay and checkout.
 */
export interface TripQuery {
  location: string
  checkIn?: string
  checkOut?: string
  guests: GuestCount
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function readTrip(sp: URLSearchParams): TripQuery {
  const ci = sp.get('checkIn') ?? undefined
  const co = sp.get('checkOut') ?? undefined
  // A check-in alone is valid: the user picked it and the calendar now waits
  // for the check-out. A check-out needs a check-in before it.
  const inOk = !!ci && DAY.test(ci)
  const outOk = inOk && !!co && DAY.test(co) && co > ci!
  const n = (k: string, def: number) => {
    const v = Number(sp.get(k))
    return Number.isFinite(v) && v >= 0 ? Math.min(v, 16) : def
  }
  // `guests` is the total; `adults` etc. are the detail. Support both.
  const total = sp.get('guests')
  const adults = sp.has('adults') ? Math.max(1, n('adults', 2)) : total ? Math.max(1, n('guests', 2)) : 2
  return {
    location: sp.get('location') ?? '',
    checkIn: inOk ? ci : undefined,
    checkOut: outOk ? co : undefined,
    guests: { adults, children: n('children', 0), infants: n('infants', 0), pets: n('pets', 0) },
  }
}

export function tripToParams(t: Partial<TripQuery>, into = new URLSearchParams()): URLSearchParams {
  const set = (k: string, v: string | number | undefined) => {
    if (v === undefined || v === '' || v === 0) into.delete(k)
    else into.set(k, String(v))
  }
  if (t.location !== undefined) set('location', t.location)
  if ('checkIn' in t) set('checkIn', t.checkIn)
  if ('checkOut' in t) set('checkOut', t.checkOut)
  if (t.guests) {
    into.delete('guests')
    set('adults', t.guests.adults)
    set('children', t.guests.children)
    set('infants', t.guests.infants)
    set('pets', t.guests.pets)
  }
  return into
}

/** Guests that count toward capacity (infants and pets do not). */
export function guestTotal(g: GuestCount) {
  return g.adults + g.children
}

export function useTripQuery() {
  const [sp, setSp] = useSearchParams()
  const trip = useMemo(() => readTrip(sp), [sp])
  const update = useCallback(
    (patch: Partial<TripQuery>, opts: { replace?: boolean } = { replace: true }) => {
      setSp((prev) => tripToParams(patch, new URLSearchParams(prev)), { replace: opts.replace })
    },
    [setSp],
  )
  return { trip, update, params: sp, setParams: setSp }
}

/** Query string for links that carry the trip forward: "?checkIn=…&adults=2" */
export function tripSearch(t: Partial<TripQuery>): string {
  const s = tripToParams(t).toString()
  return s ? `?${s}` : ''
}

/** "North Goa, 12 to 15 Jan, 2 guests" for the header pill. */
export function tripSummary(t: TripQuery): string {
  const parts = [t.location || 'Anywhere in India']
  parts.push(t.checkIn && t.checkOut ? dateRange(t.checkIn, t.checkOut, { year: false }) : 'Any dates')
  const n = guestTotal(t.guests)
  parts.push(`${n} ${n === 1 ? 'guest' : 'guests'}`)
  return parts.join(', ')
}

export { guestsLabel }
