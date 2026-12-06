import { http, HttpResponse, type HttpHandler } from 'msw'
import type { Booking, ListingStatus, Payout, User } from '@/lib/types'
import { addDays, monthName, nightsOf, parseDay, toDay, today } from '@/lib/format'
import { nightlyRate } from '@/lib/pricing'
import { HOST_CANCEL_FEE, cleanPhotos, missingItems, stepData, typeLabel, validateStep, type Errors, type HostStay } from '@/api/hostRules'
import { db, nextId, save } from '../db'
import { problem, requireUser, wait } from '../util'
import { nightsList, tripView } from './guest'

/**
 * Host API mocks: /api/host/*.
 * Every route needs the HOST role. A listing or booking of another host answers 403 NOT_OWNER.
 */

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const SEED_ADDRESSES: Record<string, string> = {
  'casa-azul': 'House 214, Saunta Vaddo, Assagao, North Goa 403507',
  'riverside-studio': 'Lane 3, Tapovan, Rishikesh 249192',
  'beach-hut': 'Agonda Beach Road, Agonda, South Goa 403702',
}
let seeded = false
function ensureSeed() {
  if (seeded) return
  seeded = true
  for (const s of db.stays as HostStay[]) {
    if (!s.address && SEED_ADDRESSES[s.id]) s.address = SEED_ADDRESSES[s.id]
  }
}

type Account = { kind: 'BANK' | 'UPI'; holder: string; bank: string; last4: string; upi?: string }
function accounts(): Record<string, Account> {
  const store = db as unknown as { hostAccounts?: Record<string, Account> }
  return (store.hostAccounts ??= {})
}
function accountOf(userId: string): Account {
  return accounts()[userId] ?? { kind: 'BANK', holder: 'Meera Kamat', bank: 'HDFC Bank', last4: '4417' }
}

function metaOf(id: string) {
  return (db.listingMeta[id] ??= { step: 8, adminNotes: [] })
}

function mineStays(user: User): HostStay[] {
  ensureSeed()
  return (db.stays as HostStay[]).filter((s) => s.hostId === user.id)
}

function ownStay(id: string, user: User): { stay: HostStay; error?: undefined } | { stay?: undefined; error: Response } {
  ensureSeed()
  const stay = (db.stays as HostStay[]).find((s) => s.id === id)
  if (!stay) return { error: problem(404, 'NOT_FOUND', 'We cannot find this listing') }
  if (stay.hostId !== user.id) return { error: problem(403, 'NOT_OWNER', 'This listing is not yours') }
  return { stay }
}

function ownBooking(id: string, user: User): { b: Booking; error?: undefined } | { b?: undefined; error: Response } {
  const b = db.bookings.find((x) => x.id === id)
  if (!b) return { error: problem(404, 'NOT_FOUND', 'We cannot find this booking') }
  if (b.hostId !== user.id) return { error: problem(403, 'NOT_OWNER', 'This booking is not yours') }
  return { b }
}

function guestName(b: Booking) {
  const g = db.users.find((u) => u.id === b.guestId)
  return g ? `${g.firstName} ${g.lastName}` : 'Guest'
}
function guestShort(b: Booking) {
  const g = db.users.find((u) => u.id === b.guestId)
  return g ? `${g.firstName} ${g.lastName[0]}.` : 'Guest'
}

function shortTitle(t: string) {
  return t.split(',')[0]
}

/** Nights that count as booked: confirmed and completed stays. Key: day. */
function bookedMap(stayId: string) {
  const m = new Map<string, Booking>()
  for (const b of db.bookings) {
    if (b.stayId === stayId && (b.status === 'CONFIRMED' || b.status === 'COMPLETED')) for (const n of nightsList(b)) m.set(n, b)
  }
  return m
}
function pendingMap(stayId: string) {
  const m = new Map<string, Booking>()
  for (const b of db.bookings) {
    if (b.stayId === stayId && b.status === 'REQUESTED') for (const n of nightsList(b)) if (!m.has(n)) m.set(n, b)
  }
  return m
}

function openRequests(user: User) {
  return db.bookings.filter((b) => b.hostId === user.id && b.status === 'REQUESTED')
}

function detailOf(stay: HostStay) {
  const meta = metaOf(stay.id)
  const pub = (db.stays as HostStay[]).filter((s) => s.id !== stay.id && s.status === 'PUBLISHED')
  let pool = pub.filter((s) => s.region === stay.region || s.city === stay.city)
  if (pool.length < 2) pool = pub
  const rates = pool.map((s) => s.pricing.baseRate).sort((a, b) => a - b)
  const r100 = (n: number) => Math.round(n / 100) * 100
  const min = rates.length ? r100(rates[0]) : 2800
  const max = rates.length ? r100(rates[rates.length - 1]) : 4200
  return {
    stay,
    step: meta.step,
    adminNotes: meta.adminNotes,
    missing: missingItems(stay),
    similar: { min, max, area: stay.area || stay.region || 'your area' },
  }
}

function rowOf(stay: HostStay) {
  const meta = metaOf(stay.id)
  const t = today()
  const upcoming = db.bookings
    .filter((b) => b.stayId === stay.id && (b.status === 'CONFIRMED' || b.status === 'REQUESTED') && b.checkOut > t)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
  const confirmed = upcoming.find((b) => b.status === 'CONFIRMED')
  const next = confirmed ?? upcoming[0]
  const missing = missingItems(stay)
  const steps = [...meta.adminNotes.map((n) => n.step), ...missing.map((m) => m.step)]
  return {
    id: stay.id,
    title: stay.title || 'Untitled listing',
    status: stay.status,
    photo: stay.photos[0],
    area: stay.area,
    nightly: stay.pricing.baseRate,
    step: meta.step,
    updatedAt: stay.updatedAt,
    adminNotes: meta.adminNotes,
    nextBooking: next ? { id: next.id, guest: guestShort(next), checkIn: next.checkIn, kind: next.status === 'CONFIRMED' ? ('booking' as const) : ('request' as const) } : undefined,
    openRequests: db.bookings.filter((b) => b.stayId === stay.id && b.status === 'REQUESTED').length,
    firstProblemStep: steps.length ? Math.min(...steps) : 1,
    missing: missing.length,
  }
}

function validationProblem(errors: Errors) {
  return problem(422, 'VALIDATION', 'Check the form', { errors: Object.entries(errors).map(([field, message]) => ({ field, message })) })
}

const asInt = (v: unknown, fb: number) => {
  if (v === '' || v === null || v === undefined) return fb
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : fb
}
const asStr = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb)

/** Write the data of one step into the stay. Keeps what the host typed, even when it is not valid yet. */
function applyStep(s: HostStay, step: number, d: Record<string, unknown>) {
  switch (step) {
    case 1: {
      if ('title' in d) s.title = asStr(d.title).trim()
      if ('type' in d && typeof d.type === 'string') {
        s.type = d.type as HostStay['type']
        s.typeLabel = typeLabel(s.type)
      }
      if ('description' in d) s.description = asStr(d.description).trim()
      if ('guests' in d) {
        s.guests = asInt(d.guests, s.guests)
        s.rules.maxGuests = s.guests
      }
      if ('bedrooms' in d) s.bedrooms = asInt(d.bedrooms, s.bedrooms)
      if ('beds' in d) s.beds = asInt(d.beds, s.beds)
      if ('baths' in d) s.baths = asInt(d.baths, s.baths)
      break
    }
    case 2: {
      if ('address' in d) s.address = asStr(d.address).trim()
      if ('area' in d) s.area = asStr(d.area).trim()
      if ('region' in d) s.region = asStr(d.region).trim()
      if ('city' in d) s.city = asStr(d.city).trim()
      const m = d.map as { x?: number; y?: number } | undefined
      if (m && typeof m.x === 'number' && typeof m.y === 'number') {
        s.map = { x: Math.min(1, Math.max(0, m.x)), y: Math.min(1, Math.max(0, m.y)), lat: Math.round((30 - m.y * 20) * 100) / 100, lng: Math.round((70 + m.x * 10) * 100) / 100 }
      }
      break
    }
    case 3:
      if (Array.isArray(d.amenities)) s.amenities = [...new Set((d.amenities as unknown[]).filter((x): x is string => typeof x === 'string'))]
      break
    case 4:
      if (Array.isArray(d.photos)) s.photos = cleanPhotos(d.photos as HostStay['photos'])
      break
    case 5: {
      const p = s.pricing
      if ('baseRate' in d) p.baseRate = asInt(d.baseRate, 0)
      if ('weekendRate' in d) {
        const w = asInt(d.weekendRate, 0)
        if (w > 0) p.weekendRate = w
        else delete p.weekendRate
      }
      if ('cleaningFee' in d) p.cleaningFee = asInt(d.cleaningFee, 0)
      if ('extraGuestFee' in d) p.extraGuestFee = asInt(d.extraGuestFee, 0)
      if ('guestsIncluded' in d) p.guestsIncluded = asInt(d.guestsIncluded, p.guestsIncluded)
      if ('weeklyDiscountPct' in d) p.weeklyDiscountPct = asInt(d.weeklyDiscountPct, 0)
      if ('monthlyDiscountPct' in d) p.monthlyDiscountPct = asInt(d.monthlyDiscountPct, 0)
      break
    }
    case 6: {
      const a = s.availability
      if ('instantBook' in d) a.instantBook = !!d.instantBook
      if ('minNights' in d) a.minNights = asInt(d.minNights, a.minNights)
      if ('maxNights' in d) a.maxNights = asInt(d.maxNights, a.maxNights)
      if ('noticeDays' in d) a.noticeDays = asInt(d.noticeDays, a.noticeDays)
      if ('windowMonths' in d) a.windowMonths = asInt(d.windowMonths, a.windowMonths)
      if ('checkInAfter' in d) s.rules.checkInAfter = asStr(d.checkInAfter, s.rules.checkInAfter)
      if ('checkOutBefore' in d) s.rules.checkOutBefore = asStr(d.checkOutBefore, s.rules.checkOutBefore)
      break
    }
    case 7: {
      const r = s.rules
      if ('petsAllowed' in d) r.petsAllowed = asInt(d.petsAllowed, r.petsAllowed)
      if ('partiesAllowed' in d) r.partiesAllowed = !!d.partiesAllowed
      if ('smokingAllowed' in d) r.smokingAllowed = !!d.smokingAllowed
      if ('quietHours' in d) r.quietHours = asStr(d.quietHours).trim() || undefined
      if ('extra' in d) r.extra = asStr(d.extra).trim() || undefined
      if (d.cancellation === 'FLEXIBLE' || d.cancellation === 'MODERATE' || d.cancellation === 'STRICT') s.cancellation = d.cancellation
      break
    }
  }
  s.updatedAt = new Date().toISOString()
}

function ensureHostRecord(user: User) {
  if (db.hosts.some((h) => h.id === user.id)) return
  db.hosts.push({
    id: user.id, firstName: user.firstName, lastName: user.lastName, joinedAt: today(), responseRate: 100, responseTime: 'a few hours',
    languages: ['English'], about: '', verified: ['Email', 'Phone'], listingIds: [], avatarTint: user.avatarTint ?? '#C9B2A6',
  })
}

function reservationRow(b: Booking) {
  return { ...tripView(b), payout: b.quote.hostPayout }
}

function reservationTab(b: Booking): 'requests' | 'upcoming' | 'past' | 'cancelled' {
  if (['CANCELLED_BY_GUEST', 'CANCELLED_BY_HOST', 'DECLINED', 'EXPIRED'].includes(b.status)) return 'cancelled'
  if (b.status === 'REQUESTED') return 'requests'
  if (b.status === 'COMPLETED' || b.checkOut < today()) return 'past'
  return 'upcoming'
}

/** Payout rows: the seed history plus one row for each confirmed or completed booking that has no row. */
function payoutRows(user: User): Payout[] {
  const mine = db.bookings.filter((b) => b.hostId === user.id)
  const rows: Payout[] = [...db.payouts]
  for (const b of mine) {
    if (b.status !== 'CONFIRMED' && b.status !== 'COMPLETED') continue
    const stay = db.stays.find((s) => s.id === b.stayId)!
    const name = guestName(b)
    const title = shortTitle(stay.title)
    if (rows.some((r) => r.bookingId === b.id || (r.guestName === name && r.stayTitle.toLowerCase() === title.toLowerCase()))) continue
    const when = addDays(b.checkIn, 1)
    rows.push({ id: `PO-${b.id}`, bookingId: b.id, guestName: name, stayTitle: title, amount: b.quote.hostPayout, status: when < today() ? 'PAID' : 'SCHEDULED', date: when })
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date))
}

const RANGE_MAX = 366

function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length <= RANGE_MAX; d = addDays(d, 1)) out.push(d)
  return out
}

/* ------------------------------------------------------------------ */
/* Handlers                                                             */
/* ------------------------------------------------------------------ */

export const hostHandlers: HttpHandler[] = [
  /* ---------- Become a host ---------- */

  http.post('/api/host/otp', async ({ request }) => {
    await wait(300, 600)
    const g = requireUser(request)
    if (g.error) return g.error
    const { phone } = (await request.json()) as { phone: string }
    const digits = (phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    if (!/^[6-9]\d{9}$/.test(digits)) return validationProblem({ phone: 'Enter a mobile number with 10 digits.' })
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/host/otp/verify', async ({ request }) => {
    await wait(300, 600)
    const g = requireUser(request)
    if (g.error) return g.error
    const { otp } = (await request.json()) as { phone: string; otp: string }
    if (!/^\d{6}$/.test(otp ?? '')) return validationProblem({ otp: 'Enter the 6 digits from the text message.' })
    if (otp === '000000') return validationProblem({ otp: 'This code is not correct. Check the code or ask for a new one.' })
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/host/register', async ({ request }) => {
    await wait(600, 1000)
    const g = requireUser(request)
    if (g.error) return g.error
    if (g.user.status === 'UNVERIFIED') return problem(403, 'EMAIL_NOT_VERIFIED', 'Verify your email first')
    const b = (await request.json()) as { phone: string; otp: string; payout: { kind: 'BANK' | 'UPI'; holder?: string; ifsc?: string; account?: string; upi?: string }; acceptTerms: boolean }
    const e: Errors = {}
    const digits = (b.phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    if (!/^[6-9]\d{9}$/.test(digits)) e.phone = 'Enter a mobile number with 10 digits.'
    if (!/^\d{6}$/.test(b.otp ?? '')) e.otp = 'Enter the 6 digits from the text message.'
    else if (b.otp === '000000') e.otp = 'This code is not correct. Check the code or ask for a new one.'
    const p = b.payout ?? ({ kind: 'BANK' } as typeof b.payout)
    if (p.kind === 'UPI') {
      if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test((p.upi ?? '').trim())) e['payout.upi'] = 'Enter a UPI ID like name@bank.'
    } else {
      if ((p.holder ?? '').trim().length < 2) e['payout.holder'] = 'Enter the name on the account.'
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test((p.ifsc ?? '').trim().toUpperCase())) e['payout.ifsc'] = 'Enter an IFSC code like HDFC0001234.'
      if (!/^\d{9,18}$/.test((p.account ?? '').trim())) e['payout.account'] = 'Enter 9 to 18 digits.'
    }
    if (!b.acceptTerms) e.acceptTerms = 'Accept the host terms to continue.'
    if (Object.keys(e).length) return validationProblem(e)

    if (!g.user.roles.includes('HOST')) g.user.roles.push('HOST')
    g.user.phone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
    ensureHostRecord(g.user)
    accounts()[g.user.id] =
      p.kind === 'UPI'
        ? { kind: 'UPI', holder: `${g.user.firstName} ${g.user.lastName}`, bank: 'UPI', last4: '', upi: p.upi!.trim() }
        : { kind: 'BANK', holder: p.holder!.trim(), bank: `Bank ${p.ifsc!.trim().toUpperCase().slice(0, 4)}`, last4: p.account!.trim().slice(-4) }
    save()
    return HttpResponse.json({ ok: true }, { status: 201 })
  }),

  /* ---------- Counts and dashboard ---------- */

  http.get('/api/host/counts', async ({ request }) => {
    await wait(80, 200)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    return HttpResponse.json({ requests: openRequests(g.user).length })
  }),

  http.get('/api/host/dashboard', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const t = today()
    const stays = mineStays(g.user)
    const mine = db.bookings.filter((b) => b.hostId === g.user.id)
    const requests = openRequests(g.user).sort((a, b) => (a.replyBy ?? '').localeCompare(b.replyBy ?? ''))

    const stayOf = (b: Booking) => shortTitle(db.stays.find((s) => s.id === b.stayId)!.title)
    const item = (b: Booking, time: string) => ({ id: b.id, guest: guestName(b), stay: stayOf(b), guests: b.guests.adults + b.guests.children, time })
    const arrivals = mine.filter((b) => b.status === 'CONFIRMED' && b.checkIn === t).map((b) => item(b, db.stays.find((s) => s.id === b.stayId)!.rules.checkInAfter))
    const departures = mine
      .filter((b) => (b.status === 'CONFIRMED' || b.status === 'COMPLETED') && b.checkOut === t)
      .map((b) => item(b, db.stays.find((s) => s.id === b.stayId)!.rules.checkOutBefore))

    const countNights = (from: string, to: string) => {
      let n = 0
      for (const s of stays) {
        const m = bookedMap(s.id)
        for (const d of eachDay(from, to)) if (m.has(d)) n++
      }
      return n
    }

    const counts = { DRAFT: 0, PENDING_REVIEW: 0, CHANGES_REQUESTED: 0, PUBLISHED: 0, UNLISTED: 0, REJECTED: 0, SUSPENDED: 0 } as Record<ListingStatus, number>
    stays.forEach((s) => counts[s.status]++)

    const rows = payoutRows(g.user)
    const ym = t.slice(0, 7)
    const inMonth = rows.filter((r) => r.date.startsWith(ym))
    const paid = inMonth.filter((r) => r.status === 'PAID').reduce((a, r) => a + r.amount, 0)
    const pending = inMonth.filter((r) => r.status === 'SCHEDULED').reduce((a, r) => a + r.amount, 0)

    const notes = stays
      .filter((s) => metaOf(s.id).adminNotes.length > 0 && s.status === 'CHANGES_REQUESTED')
      .map((s) => {
        const n = metaOf(s.id).adminNotes
        return { listingId: s.id, title: shortTitle(s.title), count: n.length, texts: n.map((x) => x.text), step: Math.min(...n.map((x) => x.step)) }
      })

    return HttpResponse.json({
      firstName: g.user.firstName,
      requests: requests.map(reservationRow),
      today: { arrivals, departures },
      nights: { next7: countNights(t, addDays(t, 6)), lastWeek: countNights(addDays(t, -7), addDays(t, -1)) },
      counts,
      listings: stays.map(rowOf),
      month: { label: monthName(parseDay(t).getMonth()), paid, pending },
      notes,
    })
  }),

  /* ---------- Listings ---------- */

  http.get('/api/host/listings', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const sp = new URL(request.url).searchParams
    const status = sp.get('status') ?? 'all'
    const q = (sp.get('q') ?? '').trim().toLowerCase()
    const groups: Record<string, ListingStatus[]> = {
      live: ['PUBLISHED'],
      review: ['PENDING_REVIEW'],
      work: ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED'],
      paused: ['UNLISTED', 'SUSPENDED'],
    }
    const all = mineStays(g.user)
    const counts: Record<string, number> = { all: all.length }
    for (const [k, v] of Object.entries(groups)) counts[k] = all.filter((s) => v.includes(s.status)).length
    const list = all
      .filter((s) => status === 'all' || (groups[status] ?? []).includes(s.status))
      .filter((s) => !q || s.title.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    return HttpResponse.json({ items: list.map(rowOf), counts })
  }),

  http.post('/api/host/listings', async ({ request }) => {
    await wait(400, 800)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    if (g.user.status !== 'ACTIVE') return problem(403, 'ACCOUNT_NOT_ACTIVE', 'Your account cannot add listings now')
    ensureHostRecord(g.user)
    const id = nextId('l-')
    const now = new Date().toISOString()
    const stay: HostStay = {
      id, hostId: g.user.id, title: '', type: 'HOUSE', typeLabel: typeLabel('HOUSE'), area: '', region: '', city: '', description: '',
      guests: 2, bedrooms: 1, beds: 1, baths: 1, amenities: [], highlights: [], photos: [],
      pricing: { baseRate: 0, cleaningFee: 0, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 0, monthlyDiscountPct: 0 },
      rules: { checkInAfter: '14:00', checkOutBefore: '11:00', maxGuests: 2, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
      availability: { instantBook: false, minNights: 1, maxNights: 28, noticeDays: 1, windowMonths: 12 },
      cancellation: 'MODERATE', rating: null, reviewCount: 0, map: { x: 0.5, y: 0.5, lat: 20, lng: 75 },
      status: 'DRAFT', blocked: [], createdAt: now, updatedAt: now,
    }
    db.stays.push(stay)
    db.hosts.find((h) => h.id === g.user.id)?.listingIds.push(id)
    db.listingMeta[id] = { step: 1, adminNotes: [] }
    save()
    return HttpResponse.json({ id }, { status: 201 })
  }),

  http.get('/api/host/listings/:id', async ({ params, request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    return HttpResponse.json(detailOf(o.stay))
  }),

  http.patch('/api/host/listings/:id', async ({ params, request }) => {
    await wait(250, 550)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    const s = o.stay
    const body = (await request.json()) as { step: number; data: Record<string, unknown>; strict?: boolean; advance?: boolean }
    const step = Number(body.step)
    if (!(step >= 1 && step <= 8)) return problem(422, 'VALIDATION', 'Check the form', { errors: [{ field: 'step', message: 'Use a step from 1 to 8.' }] })
    const reviewStep = step <= 4
    if (s.status === 'REJECTED' || s.status === 'SUSPENDED' || (s.status === 'PENDING_REVIEW' && reviewStep))
      return problem(409, 'LISTING_LOCKED', 'An admin is checking this listing', { detail: 'An admin is checking this listing. You can still edit price and calendar.' })
    const data = body.data ?? {}
    if (body.strict) {
      const errs = validateStep(step, { ...stepData(s, step), ...data })
      if (Object.keys(errs).length) return validationProblem(errs)
    }
    applyStep(s, step, data)
    const meta = metaOf(s.id)
    meta.step = Math.max(meta.step, Math.min(8, step + (body.advance ? 1 : 0)))
    save()
    return HttpResponse.json(detailOf(s))
  }),

  http.post('/api/host/listings/:id/submit', async ({ params, request }) => {
    await wait(500, 900)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    const s = o.stay
    if (s.status !== 'DRAFT' && s.status !== 'CHANGES_REQUESTED')
      return problem(409, 'WRONG_STATE', 'You cannot send this listing now', { detail: 'Only a draft or a listing with requested changes can go to review.' })
    const missing = missingItems(s)
    if (missing.length)
      return problem(422, 'INCOMPLETE', 'This listing is not complete', {
        detail: `Fix ${missing.length} ${missing.length === 1 ? 'item' : 'items'} and send it again.`,
        errors: missing.map((m) => ({ field: `step${m.step}.${m.field}`, message: m.text })),
        missing,
      })
    s.status = 'PENDING_REVIEW'
    s.updatedAt = new Date().toISOString()
    const meta = metaOf(s.id)
    meta.step = 8
    meta.adminNotes = []
    save()
    return HttpResponse.json(detailOf(s))
  }),

  http.post('/api/host/listings/:id/unlist', async ({ params, request }) => {
    await wait(400, 700)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    if (o.stay.status !== 'PUBLISHED') return problem(409, 'WRONG_STATE', 'Only a live listing can be paused')
    o.stay.status = 'UNLISTED'
    save()
    return HttpResponse.json({ status: o.stay.status })
  }),

  http.post('/api/host/listings/:id/relist', async ({ params, request }) => {
    await wait(400, 700)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    if (o.stay.status !== 'UNLISTED') return problem(409, 'WRONG_STATE', 'Only a paused listing can go live again')
    o.stay.status = 'PUBLISHED'
    save()
    return HttpResponse.json({ status: o.stay.status })
  }),

  http.delete('/api/host/listings/:id', async ({ params, request }) => {
    await wait(400, 700)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    if (o.stay.status !== 'DRAFT') return problem(409, 'CANNOT_DELETE', 'Only drafts can be deleted', { detail: 'Only drafts can be deleted. To stop guests from booking, pause the listing.' })
    db.stays.splice(db.stays.indexOf(o.stay), 1)
    delete db.listingMeta[o.stay.id]
    const h = db.hosts.find((x) => x.id === g.user.id)
    if (h) h.listingIds = h.listingIds.filter((x) => x !== o.stay.id)
    save()
    return new HttpResponse(null, { status: 204 })
  }),

  /* ---------- Calendar ---------- */

  http.get('/api/host/listings/:id/calendar', async ({ params, request }) => {
    await wait(200, 450)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    const s = o.stay
    const t = today()
    const month = new URL(request.url).searchParams.get('month') ?? t.slice(0, 7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return problem(422, 'VALIDATION', 'Check the month', { errors: [{ field: 'month', message: 'Use a month like 2027-01.' }] })
    const booked = bookedMap(s.id)
    const pending = pendingMap(s.id)
    const blocked = new Set(s.blocked)
    const min = s.availability.minNights
    const free = (d: string) => d >= t && !booked.has(d) && !blocked.has(d)

    const [y, m] = month.split('-').map(Number)
    const count = new Date(y, m, 0).getDate()
    const days = Array.from({ length: count }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, '0')}`
      const bk = booked.get(date)
      const pd = pending.get(date)
      const isPast = date < t
      let tooShort = false
      if (free(date) && min > 1) {
        let run = 1
        for (let k = 1; run < min && free(addDays(date, -k)); k++) run++
        for (let k = 1; run < min && free(addDays(date, k)); k++) run++
        tooShort = run < min
      }
      return {
        date,
        price: nightlyRate(s, date),
        state: isPast ? 'past' : bk ? 'booked' : blocked.has(date) ? 'blocked' : 'free',
        customPrice: !!s.priceOverrides?.[date],
        bookingId: bk?.id ?? pd?.id,
        guestName: bk ? guestShort(bk) : undefined,
        pending: !bk && !!pd && !isPast ? true : undefined,
        note: s.blockNotes?.[date],
        tooShort: tooShort || undefined,
      }
    })

    const start = parseDay(t.slice(0, 8) + '01')
    const year = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1)
      const key = toDay(d).slice(0, 7)
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      let sum = 0
      for (let k = 1; k <= n; k++) sum += nightlyRate(s, `${key}-${String(k).padStart(2, '0')}`)
      return { month: key, avg: Math.round(sum / n) }
    })

    return HttpResponse.json({ month, listing: { id: s.id, title: s.title, minNights: min }, days, year })
  }),

  http.put('/api/host/listings/:id/availability', async ({ params, request }) => {
    await wait(300, 600)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownStay(params.id as string, g.user)
    if (o.error) return o.error
    const s = o.stay
    const b = (await request.json()) as { from: string; to: string; action: 'block' | 'unblock' | 'price'; price?: number | null; note?: string }
    const t = today()
    const e: Errors = {}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.from ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.to ?? '')) e.from = 'Pick the first and the last date.'
    else if (b.to < b.from) e.to = 'The last date must be the same as the first date or later.'
    else if (b.to < t) e.from = 'Pick dates from today on.'
    else if (nightsOf(b.from, addDays(b.to, 1)).length > RANGE_MAX) e.to = 'Pick 366 days or fewer.'
    if (!['block', 'unblock', 'price'].includes(b.action)) e.action = 'Pick block, unblock or price.'
    if (b.action === 'price' && b.price !== null && b.price !== undefined) {
      if (!Number.isInteger(b.price) || b.price <= 0) e.price = 'Enter an amount above ₹0.'
      else if (b.price > 500_000) e.price = 'Enter ₹5,00,000 or less.'
    }
    if (b.action === 'price' && b.price === undefined) e.price = 'Enter a price a night.'
    if (Object.keys(e).length) return validationProblem(e)

    const booked = bookedMap(s.id)
    const days = eachDay(b.from < t ? t : b.from, b.to)
    const skipped: string[] = []
    let changed = 0
    const blocked = new Set(s.blocked)
    s.blockNotes ??= {}
    s.priceOverrides ??= {}
    for (const d of days) {
      if (booked.has(d)) {
        skipped.push(d)
        continue
      }
      if (b.action === 'block') {
        blocked.add(d)
        if (b.note?.trim()) s.blockNotes[d] = b.note.trim()
      } else if (b.action === 'unblock') {
        blocked.delete(d)
        delete s.blockNotes[d]
      } else {
        if (b.price) s.priceOverrides[d] = b.price
        else delete s.priceOverrides[d]
        if (b.note?.trim()) s.blockNotes[d] = b.note.trim()
      }
      changed++
    }
    s.blocked = [...blocked].sort()
    s.updatedAt = new Date().toISOString()
    save()

    const bookings = [...new Map(skipped.map((d) => [booked.get(d)!.id, booked.get(d)!])).values()].map((bk) => ({
      id: bk.id,
      guest: guestShort(bk),
      from: skipped.find((d) => booked.get(d)!.id === bk.id)!,
      to: [...skipped].reverse().find((d) => booked.get(d)!.id === bk.id)!,
    }))
    const result = { changed, total: days.length, skipped, bookings }
    if (b.action === 'block' && skipped.length)
      return problem(409, 'RANGE_HAS_BOOKING', `We blocked ${changed} of ${days.length} dates`, { ...result, detail: 'Some dates have a booking. They stay booked.' })
    return HttpResponse.json(result)
  }),

  /* ---------- Reservations ---------- */

  http.get('/api/host/reservations', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const sp = new URL(request.url).searchParams
    const tab = (sp.get('tab') ?? 'requests') as 'requests' | 'upcoming' | 'past' | 'cancelled'
    const listing = sp.get('listing') ?? ''
    const mine = db.bookings.filter((b) => b.hostId === g.user.id && !(b.status === 'PENDING_PAYMENT'))
    const scoped = listing ? mine.filter((b) => b.stayId === listing) : mine
    const counts = { requests: 0, upcoming: 0, past: 0, cancelled: 0 }
    scoped.forEach((b) => counts[reservationTab(b)]++)
    const list = scoped
      .filter((b) => reservationTab(b) === tab)
      .sort((a, b) =>
        tab === 'requests' ? (a.replyBy ?? '').localeCompare(b.replyBy ?? '') : tab === 'upcoming' ? a.checkIn.localeCompare(b.checkIn) : b.checkIn.localeCompare(a.checkIn),
      )
    return HttpResponse.json({
      items: list.map(reservationRow),
      counts,
      listings: mineStays(g.user).filter((s) => s.status !== 'DRAFT').map((s) => ({ id: s.id, title: s.title })),
    })
  }),

  http.get('/api/host/reservations/:id', async ({ params, request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownBooking(params.id as string, g.user)
    if (o.error) return o.error
    const b = o.b
    const q = b.quote
    const guest = db.users.find((u) => u.id === b.guestId)
    const lines = q.lines.filter((l) => l.label !== 'Service fee' && !l.label.startsWith('GST'))
    const subtotal = lines.reduce((a, l) => a + l.amount, 0)
    const hostFee = q.hostPayout - subtotal
    const nights = new Set(nightsList(b))
    const competing = db.bookings.filter((x) => x.id !== b.id && x.stayId === b.stayId && x.status === 'REQUESTED' && nightsList(x).some((n) => nights.has(n))).length
    const acc = accountOf(g.user.id)
    return HttpResponse.json({
      ...reservationRow(b),
      guestInfo: {
        stays: db.bookings.filter((x) => x.guestId === b.guestId && x.status === 'COMPLETED').length,
        joinedAt: guest?.joinedAt ?? b.createdAt,
        idVerified: !!guest?.idVerified,
        emailVerified: !!guest?.emailVerified,
        phoneVerified: !!guest?.phone,
      },
      payoutLines: [...lines.map((l) => ({ label: l.label, amount: l.amount })), { label: 'Host fee, 3%', amount: hostFee }],
      guestPaid: q.total,
      serviceFee: q.lines.find((l) => l.label === 'Service fee')?.amount ?? 0,
      gst: q.lines.find((l) => l.label.startsWith('GST'))?.amount ?? 0,
      hostFee,
      payoutDate: addDays(b.checkIn, 1),
      payoutAccount: acc.kind === 'UPI' ? `UPI ${acc.upi}` : `${acc.bank} ${acc.last4}`,
      competing,
    })
  }),

  http.post('/api/host/reservations/:id/accept', async ({ params, request }) => {
    await wait(600, 1000)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownBooking(params.id as string, g.user)
    if (o.error) return o.error
    const b = o.b
    if (b.status !== 'REQUESTED') return problem(409, 'NOT_REQUESTED', 'This request was already answered', { detail: 'Reload the page to see the new state.' })
    const nights = new Set(nightsList(b))
    const clash = db.bookings.find((x) => x.id !== b.id && x.stayId === b.stayId && x.status === 'CONFIRMED' && nightsList(x).some((n) => nights.has(n)))
    if (clash)
      return problem(409, 'DATES_TAKEN', 'These dates have another booking', {
        detail: `${guestShort(clash)} has a confirmed booking for these dates. Decline this request, or ask ${guestShort(clash)} to cancel.`,
        bookingId: clash.id,
      })
    const stay = db.stays.find((s) => s.id === b.stayId)!
    const now = new Date().toISOString()
    b.status = 'CONFIRMED'
    b.payment.status = 'CAPTURED'
    b.replyBy = undefined
    b.timeline.push({ at: now, label: 'Host accepted' })
    stay.blocked = [...new Set([...stay.blocked, ...nights])].sort()
    let autoDeclined = 0
    for (const x of db.bookings) {
      if (x.id === b.id || x.stayId !== b.stayId || x.status !== 'REQUESTED') continue
      if (!nightsList(x).some((n) => nights.has(n))) continue
      x.status = 'DECLINED'
      x.payment.status = 'VOIDED'
      x.replyBy = undefined
      x.declineReason = 'These dates were booked by another guest.'
      x.timeline.push({ at: now, label: 'Host declined' })
      autoDeclined++
    }
    save()
    return HttpResponse.json({ booking: b, autoDeclined })
  }),

  http.post('/api/host/reservations/:id/decline', async ({ params, request }) => {
    await wait(500, 900)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownBooking(params.id as string, g.user)
    if (o.error) return o.error
    const b = o.b
    const body = (await request.json()) as { reason: string; message?: string }
    if (!body.reason?.trim()) return validationProblem({ reason: 'Pick a reason.' })
    if (b.status !== 'REQUESTED') return problem(409, 'NOT_REQUESTED', 'This request was already answered', { detail: 'Reload the page to see the new state.' })
    b.status = 'DECLINED'
    b.payment.status = 'VOIDED'
    b.replyBy = undefined
    b.declineReason = body.message?.trim() || body.reason
    b.timeline.push({ at: new Date().toISOString(), label: 'Host declined' })
    save()
    return HttpResponse.json({ booking: b })
  }),

  http.post('/api/host/reservations/:id/cancel', async ({ params, request }) => {
    await wait(600, 1000)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownBooking(params.id as string, g.user)
    if (o.error) return o.error
    const b = o.b
    const body = (await request.json()) as { reason: string }
    if (!body.reason?.trim()) return validationProblem({ reason: 'Pick a reason.' })
    if (b.status !== 'CONFIRMED') return problem(409, 'CANNOT_CANCEL', 'You cannot cancel this booking now')
    if (b.checkIn <= today()) return problem(409, 'ALREADY_STARTED', 'Check-in has started. You cannot cancel. Use Report a problem.')
    const stay = db.stays.find((s) => s.id === b.stayId)!
    const now = new Date().toISOString()
    b.status = 'CANCELLED_BY_HOST'
    b.cancelReason = body.reason
    b.payment.status = 'REFUND_PENDING'
    b.refund = { amount: b.quote.total, status: 'REFUND_PENDING', at: now }
    b.timeline.push({ at: now, label: 'Host cancelled' })
    const nights = new Set(nightsList(b))
    stay.blocked = stay.blocked.filter((d) => !nights.has(d))
    save()
    return HttpResponse.json({ booking: b, refund: b.quote.total, penalty: HOST_CANCEL_FEE })
  }),

  http.post('/api/host/reservations/:id/report', async ({ params, request }) => {
    await wait(400, 800)
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const o = ownBooking(params.id as string, g.user)
    if (o.error) return o.error
    const body = (await request.json()) as { reason: string; note?: string }
    if (!body.reason?.trim()) return validationProblem({ reason: 'Pick a reason.' })
    db.flags.unshift({
      id: nextId('F-'), type: 'USER', targetId: o.b.guestId, targetLabel: guestName(o.b), reason: body.note?.trim() ? `${body.reason}. ${body.note.trim()}` : body.reason,
      reporter: `${g.user.firstName} ${g.user.lastName}`, reports: 1, createdAt: new Date().toISOString(), status: 'OPEN',
    })
    save()
    return HttpResponse.json({ ok: true }, { status: 201 })
  }),

  /* ---------- Payouts ---------- */

  http.get('/api/host/payouts', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'HOST')
    if (g.error) return g.error
    const t = today()
    const rows = payoutRows(g.user)
    const ym = t.slice(0, 7)
    const paid = rows.filter((r) => r.status === 'PAID' && r.date.startsWith(ym))
    const way = rows.filter((r) => r.status === 'SCHEDULED')
    const nextWay = [...way].sort((a, b) => a.date.localeCompare(b.date))[0]
    const acc = accountOf(g.user.id)
    const mineIds = new Map(db.bookings.filter((b) => b.hostId === g.user.id).map((b) => [b.id, guestName(b)]))
    return HttpResponse.json({
      items: rows.map((r) => ({ ...r, linkable: mineIds.get(r.bookingId) === r.guestName })),
      paidThisMonth: { amount: paid.reduce((a, r) => a + r.amount, 0), count: paid.length, label: monthName(parseDay(t).getMonth()) },
      onItsWay: { amount: way.reduce((a, r) => a + r.amount, 0), count: way.length, nextDate: nextWay?.date },
      account: { bank: acc.bank, last4: acc.last4, holder: acc.holder, kind: acc.kind, upi: acc.upi, verified: true },
    })
  }),
]

