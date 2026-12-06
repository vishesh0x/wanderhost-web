import type { CancellationPolicy, Quote, QuoteLine, Stay } from './types'
import { addDays, dateTime, inr, nightsBetween, nightsOf, parseDay, plural } from './format'

/** WanderHost guest service fee and GST, applied to the stay subtotal. */
export const SERVICE_FEE_PCT = 6
export const GST_PCT = 12
/** Host commission taken from the payout. */
export const HOST_FEE_PCT = 3

export function nightlyRate(stay: Pick<Stay, 'pricing' | 'priceOverrides'>, day: string): number {
  const o = stay.priceOverrides?.[day]
  if (o) return o
  const dow = parseDay(day).getDay()
  const weekend = dow === 5 || dow === 6 // Friday and Saturday nights
  return weekend && stay.pricing.weekendRate ? stay.pricing.weekendRate : stay.pricing.baseRate
}

/**
 * The one place that computes prices. The mock API and the UI both use it,
 * so the totals on cards, widget, checkout and receipt are always the same.
 */
export function computeQuote(stay: Stay, checkIn: string, checkOut: string, guests: number): Quote {
  const nights = nightsBetween(checkIn, checkOut)
  const p = stay.pricing
  const rates = nightsOf(checkIn, checkOut).map((d) => nightlyRate(stay, d))
  const base = rates.reduce((a, b) => a + b, 0)
  const allSame = rates.every((r) => r === rates[0])
  const lines: QuoteLine[] = []

  if (allSame) {
    lines.push({ label: `${inr(rates[0] ?? p.baseRate)} × ${plural(nights, 'night')}`, amount: base, kind: 'base' })
  } else {
    lines.push({ label: `${plural(nights, 'night')}, rates differ`, amount: base, kind: 'base' })
  }

  let discount = 0
  if (nights >= 28 && p.monthlyDiscountPct > 0) {
    discount = Math.round((base * p.monthlyDiscountPct) / 100)
    lines.push({ label: `Monthly discount, ${p.monthlyDiscountPct}%`, amount: -discount, kind: 'discount' })
  } else if (nights >= 7 && p.weeklyDiscountPct > 0) {
    discount = Math.round((base * p.weeklyDiscountPct) / 100)
    lines.push({ label: `Weekly discount, ${p.weeklyDiscountPct}%`, amount: -discount, kind: 'discount' })
  }

  if (p.cleaningFee > 0) lines.push({ label: 'Cleaning fee', amount: p.cleaningFee, kind: 'fee' })

  const extraGuests = Math.max(0, guests - p.guestsIncluded)
  const extra = extraGuests * nights * p.extraGuestFee
  if (extra > 0)
    lines.push({
      label: `Extra guest, ${extraGuests} × ${plural(nights, 'night')} × ${inr(p.extraGuestFee)}`,
      amount: extra,
      kind: 'fee',
    })

  const subtotal = base - discount + p.cleaningFee + extra
  const service = Math.round((subtotal * SERVICE_FEE_PCT) / 100)
  const gst = Math.round((subtotal * GST_PCT) / 100)
  lines.push({ label: 'Service fee', amount: service, kind: 'fee' })
  lines.push({ label: `GST, ${GST_PCT}%`, amount: gst, kind: 'fee' })

  const total = subtotal + service + gst
  const hostPayout = Math.round(subtotal * (1 - HOST_FEE_PCT / 100))

  return {
    id: `q_${stay.id}_${checkIn}_${checkOut}_${guests}`,
    stayId: stay.id,
    checkIn,
    checkOut,
    guests,
    nights,
    nightly: Math.round(base / Math.max(1, nights)),
    lines,
    total,
    hostPayout,
    instantBook: stay.availability.instantBook,
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
  }
}

/* ------------------------------------------------------------------ */
/* Cancellation                                                        */
/* ------------------------------------------------------------------ */

export const POLICY_NAMES: Record<CancellationPolicy, string> = {
  FLEXIBLE: 'Flexible cancellation',
  MODERATE: 'Moderate cancellation',
  STRICT: 'Strict cancellation',
}

const FULL_REFUND_DAYS: Record<CancellationPolicy, number> = { FLEXIBLE: 1, MODERATE: 5, STRICT: 14 }

/** Last moment for a full refund: N days before check-in, at 14:00. */
export function fullRefundUntil(policy: CancellationPolicy, checkIn: string): string {
  const d = parseDay(addDays(checkIn, -FULL_REFUND_DAYS[policy]))
  d.setHours(14, 0, 0, 0)
  return d.toISOString()
}

export function policyText(policy: CancellationPolicy, checkIn?: string): string {
  const until = checkIn ? dateTime(fullRefundUntil(policy, checkIn)) : null
  const days = FULL_REFUND_DAYS[policy]
  const when = until ?? `${plural(days, 'day')} before check-in`
  const after =
    policy === 'STRICT'
      ? 'After that, you do not get money back.'
      : 'After that, you get half of the nightly price back.'
  return `Cancel before ${when} and you get all your money back. ${after} The service fee is not refundable. After check-in, you cannot cancel. Use Report a problem.`
}

export function policyShort(policy: CancellationPolicy, checkIn?: string): string {
  if (!checkIn) return `Full refund until ${plural(FULL_REFUND_DAYS[policy], 'day')} before check-in.`
  return `Full refund until ${dateTime(fullRefundUntil(policy, checkIn))}.`
}

export interface RefundPreview {
  rule: string
  paid: number
  refund: number
  kept: number
  lines: { label: string; paid: number; back: number }[]
  allowed: boolean
}

/** Refund if the guest cancels at `now`. Matches the rules text above. */
export function refundPreview(policy: CancellationPolicy, quote: Quote, now = new Date()): RefundPreview {
  const checkInAt = parseDay(quote.checkIn)
  checkInAt.setHours(14, 0, 0, 0)
  const paid = quote.total
  if (now >= checkInAt) {
    return { rule: 'Check-in has started. You cannot cancel. Use Report a problem.', paid, refund: 0, kept: paid, lines: [], allowed: false }
  }
  const full = now < new Date(fullRefundUntil(policy, quote.checkIn))
  const service = quote.lines.find((l) => l.label === 'Service fee')?.amount ?? 0
  const lines = quote.lines.map((l) => {
    let back = l.amount
    if (l.label === 'Service fee') back = 0
    else if (!full) {
      if (policy === 'STRICT') back = 0
      else if (l.kind === 'base' || l.kind === 'discount') back = Math.round(l.amount / 2)
      else if (l.label.startsWith('GST')) back = Math.round(l.amount / 2)
    }
    return { label: l.label, paid: l.amount, back }
  })
  const refund = lines.reduce((a, l) => a + l.back, 0)
  const rule = full
    ? `You cancel before ${dateTime(fullRefundUntil(policy, quote.checkIn))}. You get all your money back except the service fee of ${inr(service)}.`
    : policy === 'STRICT'
      ? 'The full refund date has passed. Under the strict policy you do not get money back.'
      : 'The full refund date has passed. You get half of the nightly price back. The cleaning fee comes back in full.'
  return { rule, paid, refund, kept: paid - refund, lines, allowed: true }
}
