import type { Booking, GuestCount, HouseRules } from '@/lib/types'
import { addDays, nightsBetween, parseDay, plural, toDay, today } from '@/lib/format'

/** Reviews are open for 14 days after check-out. */
export const REVIEW_WINDOW_DAYS = 14

export function reviewCloseDay(b: Pick<Booking, 'checkOut'>): string {
  return addDays(b.checkOut, REVIEW_WINDOW_DAYS)
}

/** Whole days left in the review window. 0 or less means closed. */
export function reviewDaysLeft(b: Pick<Booking, 'checkOut'>, now = today()): number {
  return nightsBetween(now, reviewCloseDay(b))
}

export function canReview(b: Pick<Booking, 'status' | 'reviewStatus' | 'checkOut'>): boolean {
  return b.status === 'COMPLETED' && b.reviewStatus === 'ELIGIBLE' && reviewDaysLeft(b) > 0
}

/** The moment check-in starts: the check-in day at the "after" time of the house rules. */
export function checkInMoment(b: Pick<Booking, 'checkIn'>, rules: Pick<HouseRules, 'checkInAfter'>): Date {
  const d = parseDay(b.checkIn)
  const [h, m] = rules.checkInAfter.split(':').map(Number)
  d.setHours(h || 14, m || 0, 0, 0)
  return d
}

/** The address and check-in data show from 48 hours before check-in. */
export function addressOpensAt(b: Pick<Booking, 'checkIn'>, rules: Pick<HouseRules, 'checkInAfter'>): Date {
  return new Date(checkInMoment(b, rules).getTime() - 48 * 3_600_000)
}

export function addressOpen(b: Pick<Booking, 'checkIn' | 'status'>, rules: Pick<HouseRules, 'checkInAfter'>, now = new Date()): boolean {
  return (b.status === 'CONFIRMED' || b.status === 'COMPLETED') && now >= addressOpensAt(b, rules)
}

export function openDay(b: Pick<Booking, 'checkIn'>, rules: Pick<HouseRules, 'checkInAfter'>): string {
  return toDay(addressOpensAt(b, rules))
}

export function methodLabel(p: Booking['payment']): string {
  if (p.method === 'UPI') return p.upiId ? `UPI ${p.upiId}` : 'UPI'
  return p.last4 ? `card ending ${p.last4}` : 'card'
}

export function methodLabelCap(p: Booking['payment']): string {
  const s = methodLabel(p)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function guestCount(g: GuestCount): number {
  return g.adults + g.children
}

/** Payment ended without a booking. */
export function isPaymentFailed(b: Booking): boolean {
  return b.status === 'PENDING_PAYMENT' && b.payment.status === 'FAILED'
}

export function isPaymentPending(b: Booking): boolean {
  return b.status === 'PENDING_PAYMENT' && b.payment.status !== 'FAILED'
}

export function rulesLine(r: HouseRules): string {
  const parts = [`Check-in after ${r.checkInAfter}.`, `Check-out before ${r.checkOutBefore}.`]
  parts.push(r.partiesAllowed ? 'Parties are allowed.' : 'No parties.')
  parts.push(r.smokingAllowed ? 'Smoking is allowed.' : 'No smoking.')
  parts.push(r.petsAllowed > 0 ? `Pets are allowed, up to ${plural(r.petsAllowed, 'pet')}.` : 'No pets.')
  if (r.quietHours) parts.push(`Quiet hours ${r.quietHours}.`)
  if (r.extra) parts.push(r.extra.endsWith('.') ? r.extra : r.extra + '.')
  return parts.join(' ')
}

/** m:ss for the hold timer. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 4242424242424242 -> 4242 4242 4242 4242 */
export function formatCard(v: string): string {
  return v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim()
}

/** 0829 -> 08/29 */
export function formatExpiry(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}
