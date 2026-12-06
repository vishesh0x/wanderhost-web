import { http, HttpResponse } from 'msw'
import type { Booking, BookingStatus, GuestCount, RatingBreakdown, User } from '@/lib/types'
import { computeQuote, refundPreview } from '@/lib/pricing'
import { today } from '@/lib/format'
import { db, save, nextId } from '../db'
import { requireUser, problem, wait } from '../util'
import { datesFree, suggestDates, summary } from './public'

/** Trip list item: booking with the stay summary and host name. */
export function tripView(b: Booking) {
  const s = db.stays.find((x) => x.id === b.stayId)!
  const h = db.hosts.find((x) => x.id === b.hostId)
  const guest = db.users.find((u) => u.id === b.guestId)
  return {
    booking: b,
    stay: summary(s),
    host: h ? { id: h.id, firstName: h.firstName, lastName: h.lastName, phone: db.users.find((u) => u.id === h.id)?.phone } : null,
    guest: guest ? { id: guest.id, firstName: guest.firstName, lastName: guest.lastName, joinedAt: guest.joinedAt, idVerified: guest.idVerified, emailVerified: guest.emailVerified } : null,
    policy: s.cancellation,
    rules: s.rules,
    address: s.area + ', ' + s.region,
  }
}

function tabOf(b: Booking): 'upcoming' | 'past' | 'cancelled' {
  if (['CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST', 'DECLINED', 'EXPIRED'].includes(b.status)) return 'cancelled'
  if (b.status === 'COMPLETED' || b.checkOut < today()) return 'past'
  return 'upcoming'
}

function canBook(user: User) {
  if (user.status === 'UNVERIFIED') return problem(403, 'EMAIL_NOT_VERIFIED', 'Verify your email to book')
  if (user.status === 'SUSPENDED') return problem(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended')
  return null
}

export const guestHandlers = [
  /**
   * Create a booking. Demo card numbers:
   *   ...0002 → card declined
   *   ...3220 → bank step (3-D Secure) first
   * UPI always needs approval in the UPI app (REQUIRES_ACTION).
   */
  http.post('/api/bookings', async ({ request }) => {
    await wait(700, 1200)
    const g = requireUser(request)
    if (g.error) return g.error
    const blocked = canBook(g.user)
    if (blocked) return blocked
    const key = request.headers.get('Idempotency-Key')
    if (key && db.idempotency[key]) {
      const existing = db.bookings.find((b) => b.id === db.idempotency[key])
      if (existing) return HttpResponse.json(existing)
    }
    const body = (await request.json()) as {
      stayId: string; checkIn: string; checkOut: string; guests: GuestCount; message?: string; phone?: string
      method: 'CARD' | 'UPI'; cardNumber?: string; upiId?: string; expectedTotal?: number; acceptNewTotal?: boolean
    }
    const s = db.stays.find((x) => x.id === body.stayId)
    if (!s) return problem(404, 'NOT_FOUND', 'We cannot find this stay')
    const count = body.guests.adults + body.guests.children
    if (!datesFree(s, body.checkIn, body.checkOut))
      return problem(409, 'DATES_TAKEN', 'These dates were just booked', { suggestions: suggestDates(s, body.checkIn, body.checkOut, count) })
    const quote = computeQuote(s, body.checkIn, body.checkOut, count)
    // Demo: a card that ends in 0119 shows the "price changed" step. The new total is 1,287 higher.
    const demoRise = (body.cardNumber ?? '').replace(/\D/g, '').endsWith('0119') ? 1287 : 0
    if (demoRise) {
      if (!body.acceptNewTotal)
        return problem(409, 'PRICE_CHANGED', 'The price changed', { oldTotal: quote.total, newTotal: quote.total + demoRise })
      quote.lines.splice(quote.lines.length - 2, 0, { label: 'Host changed the weekend rate', amount: demoRise, kind: 'fee' })
      quote.total += demoRise
    }
    if (!demoRise && body.expectedTotal && body.expectedTotal !== quote.total && !body.acceptNewTotal)
      return problem(409, 'PRICE_CHANGED', 'The price changed', { oldTotal: body.expectedTotal, newTotal: quote.total })
    const digits = (body.cardNumber ?? '').replace(/\D/g, '')
    if (body.method === 'CARD' && digits.endsWith('0002'))
      return problem(402, 'CARD_DECLINED', 'Your bank declined the payment', { detail: 'Your bank declined the payment. Use another card or UPI.' })
    if (!s.availability.instantBook && !body.message?.trim())
      return problem(422, 'VALIDATION', 'Check the form', { errors: [{ field: 'message', message: 'Write a message to the host. Requests need one.' }] })

    const needsAction = body.method === 'UPI' || digits.endsWith('3220')
    const now = new Date().toISOString()
    const status: BookingStatus = needsAction ? 'PENDING_PAYMENT' : s.availability.instantBook ? 'CONFIRMED' : 'REQUESTED'
    const b: Booking = {
      id: nextId('WH-'), stayId: s.id, guestId: g.user.id, hostId: s.hostId, checkIn: body.checkIn, checkOut: body.checkOut,
      guests: body.guests, status,
      payment: needsAction
        ? { status: 'REQUIRES_ACTION', method: body.method, last4: digits.slice(-4) || undefined, upiId: body.upiId }
        : { status: s.availability.instantBook ? 'CAPTURED' : 'AUTHORISED', method: body.method, last4: digits.slice(-4) || undefined, upiId: body.upiId },
      quote, message: body.message, createdAt: now,
      replyBy: status === 'REQUESTED' ? new Date(Date.now() + 24 * 3_600_000).toISOString() : undefined,
      timeline: [{ at: now, label: status === 'REQUESTED' ? 'Request sent' : needsAction ? 'Payment started' : 'Booked and paid' }],
    }
    if (!needsAction) s.blocked.push(...nightsList(b))
    db.bookings.unshift(b)
    if (key) db.idempotency[key] = b.id
    save()
    return HttpResponse.json(b, { status: 201 })
  }),

  /** Finish the bank or UPI step. `approved: false` deletes the hold (payment failed). */
  http.post('/api/bookings/:id/payment-result', async ({ params, request }) => {
    await wait(900, 1500)
    const g = requireUser(request)
    if (g.error) return g.error
    const b = db.bookings.find((x) => x.id === params.id && x.guestId === g.user.id)
    if (!b) return problem(404, 'NOT_FOUND', 'We cannot find this booking')
    const { approved } = (await request.json()) as { approved: boolean }
    const s = db.stays.find((x) => x.id === b.stayId)!
    if (!approved) {
      b.payment.status = 'FAILED'
      b.timeline.push({ at: new Date().toISOString(), label: 'Payment failed' })
    } else {
      b.status = s.availability.instantBook ? 'CONFIRMED' : 'REQUESTED'
      b.payment.status = s.availability.instantBook ? 'CAPTURED' : 'AUTHORISED'
      if (b.status === 'REQUESTED') b.replyBy = new Date(Date.now() + 24 * 3_600_000).toISOString()
      b.timeline.push({ at: new Date().toISOString(), label: b.status === 'REQUESTED' ? 'Request sent' : 'Booked and paid' })
      s.blocked.push(...nightsList(b))
    }
    save()
    return HttpResponse.json(b)
  }),

  http.get('/api/trips', async ({ request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const tab = new URL(request.url).searchParams.get('tab') ?? 'upcoming'
    const mine = db.bookings.filter((b) => b.guestId === g.user.id && !(b.status === 'PENDING_PAYMENT' && b.payment.status === 'FAILED'))
    const list = mine.filter((b) => tabOf(b) === tab).sort((a, b) => (tab === 'upcoming' ? a.checkIn.localeCompare(b.checkIn) : b.checkIn.localeCompare(a.checkIn)))
    const counts = { upcoming: 0, past: 0, cancelled: 0 }
    mine.forEach((b) => counts[tabOf(b)]++)
    return HttpResponse.json({ items: list.map(tripView), counts })
  }),

  http.get('/api/trips/:id', async ({ params, request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const b = db.bookings.find((x) => x.id === params.id)
    if (!b) return problem(404, 'NOT_FOUND', 'We cannot find this trip')
    if (b.guestId !== g.user.id) return problem(403, 'NOT_OWNER', 'This trip is not yours')
    const review = db.reviews.find((r) => r.bookingId === b.id)
    return HttpResponse.json({ ...tripView(b), review: review ?? null })
  }),

  http.post('/api/bookings/:id/cancel', async ({ params, request }) => {
    await wait(600, 1000)
    const g = requireUser(request)
    if (g.error) return g.error
    const b = db.bookings.find((x) => x.id === params.id && x.guestId === g.user.id)
    if (!b) return problem(404, 'NOT_FOUND', 'We cannot find this trip')
    const s = db.stays.find((x) => x.id === b.stayId)!
    const { reason } = (await request.json()) as { reason: string; note?: string }
    if (b.status === 'REQUESTED') {
      b.status = 'CANCELLED_BY_GUEST'
      b.payment.status = 'VOIDED'
      b.cancelReason = reason
      b.timeline.push({ at: new Date().toISOString(), label: 'You cancelled the request' })
      save()
      return HttpResponse.json({ booking: b, refund: 0 })
    }
    if (b.status !== 'CONFIRMED') return problem(409, 'CANNOT_CANCEL', 'You cannot cancel this trip')
    const p = refundPreview(s.cancellation, b.quote)
    if (!p.allowed) return problem(409, 'ALREADY_STARTED', 'Check-in has started. You cannot cancel. Use Report a problem.')
    b.status = 'CANCELLED_BY_GUEST'
    b.cancelReason = reason
    b.payment.status = p.refund === p.paid ? 'REFUND_PENDING' : 'REFUND_PENDING'
    b.refund = { amount: p.refund, status: 'REFUND_PENDING', at: new Date().toISOString() }
    b.timeline.push({ at: new Date().toISOString(), label: 'You cancelled' })
    const nights = new Set(nightsList(b))
    s.blocked = s.blocked.filter((d) => !nights.has(d))
    save()
    return HttpResponse.json({ booking: b, refund: p.refund })
  }),

  http.post('/api/reviews', async ({ request }) => {
    await wait(500, 900)
    const g = requireUser(request)
    if (g.error) return g.error
    const body = (await request.json()) as { bookingId: string; rating: number; ratings: Partial<RatingBreakdown>; text: string; privateNote?: string }
    const b = db.bookings.find((x) => x.id === body.bookingId && x.guestId === g.user.id)
    if (!b) return problem(404, 'NOT_FOUND', 'We cannot find this trip')
    if (b.status !== 'COMPLETED' || b.reviewStatus !== 'ELIGIBLE') return problem(409, 'REVIEW_NOT_ALLOWED', 'You cannot review this stay')
    if ((body.text ?? '').trim().length < 50)
      return problem(422, 'VALIDATION', 'Check the form', { errors: [{ field: 'text', message: 'Write at least 50 characters.' }] })
    b.reviewStatus = 'PUBLISHED'
    db.reviews.unshift({ id: nextId('r-'), stayId: b.stayId, bookingId: b.id, authorName: g.user.firstName, authorId: g.user.id, date: today(), rating: body.rating, ratings: Object.keys(body.ratings ?? {}).length === 6 ? (body.ratings as RatingBreakdown) : undefined, text: body.text.trim(), status: 'PUBLISHED' })
    const s = db.stays.find((x) => x.id === b.stayId)!
    s.rating = s.rating ? Math.round(((s.rating * s.reviewCount + body.rating) / (s.reviewCount + 1)) * 100) / 100 : body.rating
    s.reviewCount += 1
    save()
    return HttpResponse.json({ ok: true }, { status: 201 })
  }),

  http.post('/api/disputes', async ({ request }) => {
    await wait(500, 900)
    const g = requireUser(request)
    if (g.error) return g.error
    const body = (await request.json()) as { bookingId: string; category: string; description: string }
    const b = db.bookings.find((x) => x.id === body.bookingId && (x.guestId === g.user.id || x.hostId === g.user.id))
    if (!b) return problem(404, 'NOT_FOUND', 'We cannot find this booking')
    if ((body.description ?? '').trim().length < 20)
      return problem(422, 'VALIDATION', 'Check the form', { errors: [{ field: 'description', message: 'Write at least 20 characters.' }] })
    const id = nextId('D-')
    db.disputes.unshift({
      id, bookingId: b.id, openedBy: b.guestId === g.user.id ? 'GUEST' : 'HOST', openedByName: `${g.user.firstName} ${g.user.lastName}`,
      category: body.category as never, amount: b.quote.total, status: 'OPEN', openedAt: new Date().toISOString(),
      statements: [{ by: b.guestId === g.user.id ? 'GUEST' : 'HOST', name: `${g.user.firstName} ${g.user.lastName}`, at: new Date().toISOString(), text: body.description.trim() }],
    })
    save()
    return HttpResponse.json({ id }, { status: 201 })
  }),

  http.get('/api/account', async ({ request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const settings = db.settings[g.user.id] ?? { emailTrips: true, emailOffers: false, smsTrips: true }
    const upcoming = db.bookings.filter((b) => b.guestId === g.user.id && ['CONFIRMED', 'REQUESTED'].includes(b.status) && b.checkOut >= today()).length
    return HttpResponse.json({ user: g.user, settings, upcomingTrips: upcoming })
  }),

  http.patch('/api/account', async ({ request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const body = (await request.json()) as Partial<Pick<User, 'firstName' | 'lastName' | 'phone'>> & { settings?: (typeof db.settings)[string] }
    if (body.firstName !== undefined) g.user.firstName = body.firstName.trim()
    if (body.lastName !== undefined) g.user.lastName = body.lastName.trim()
    if (body.phone !== undefined) g.user.phone = body.phone.trim()
    if (body.settings) db.settings[g.user.id] = body.settings
    save()
    return HttpResponse.json(g.user)
  }),

  http.post('/api/account/password', async ({ request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const body = (await request.json()) as { current: string; next: string }
    const currentPw = db.passwords[g.user.id] ?? 'wanderhost'
    if (body.current !== currentPw)
      return problem(422, 'VALIDATION', 'Check the form', { errors: [{ field: 'current', message: 'This password is not correct.' }] })
    db.passwords[g.user.id] = body.next
    save()
    return new HttpResponse(null, { status: 204 })
  }),

  http.delete('/api/account', async ({ request }) => {
    await wait()
    const g = requireUser(request)
    if (g.error) return g.error
    const upcoming = db.bookings.some((b) => b.guestId === g.user.id && ['CONFIRMED', 'REQUESTED'].includes(b.status) && b.checkOut >= today())
    if (upcoming) return problem(409, 'HAS_UPCOMING_TRIPS', 'Cancel your upcoming trips first')
    g.user.status = 'DELETED'
    save()
    return new HttpResponse(null, { status: 204 })
  }),
]

export function nightsList(b: Booking) {
  const out: string[] = []
  const d = new Date(b.checkIn + 'T00:00:00')
  const end = new Date(b.checkOut + 'T00:00:00')
  while (d < end) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}
