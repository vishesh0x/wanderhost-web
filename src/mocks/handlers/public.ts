import { http, HttpResponse } from 'msw'
import type { Stay, StaySummary } from '@/lib/types'
import { computeQuote } from '@/lib/pricing'
import { addDays, nightsBetween, nightsOf, today } from '@/lib/format'
import { db, save, nextId } from '../db'
import { destinations } from '../data/stays'
import { currentUser, paginate, problem, wait } from '../util'

export function isLive(s: Stay) {
  return s.status === 'PUBLISHED'
}

export function datesFree(s: Stay, checkIn: string, checkOut: string) {
  const blocked = new Set(s.blocked)
  return nightsOf(checkIn, checkOut).every((d) => !blocked.has(d))
}

export function summary(s: Stay, checkIn?: string | null, checkOut?: string | null, guests = 2): StaySummary {
  const q = checkIn && checkOut ? computeQuote(s, checkIn, checkOut, guests) : null
  return {
    id: s.id, title: s.title, typeLabel: s.typeLabel, area: s.area, region: s.region, photo: s.photos[0],
    bedrooms: s.bedrooms, beds: s.beds, baths: s.baths, rating: s.reviewCount >= 3 ? s.rating : null, reviewCount: s.reviewCount,
    instantBook: s.availability.instantBook, nightly: q ? q.nightly : s.pricing.baseRate, total: q ? q.total : null, nights: q ? q.nights : null,
    map: s.map, freeCancellation: s.cancellation !== 'STRICT',
  }
}

function matchesLocation(s: Stay, loc: string) {
  const q = loc.trim().toLowerCase()
  if (!q) return true
  return [s.area, s.region, s.city, `${s.area}, ${s.region}`].some((x) => x.toLowerCase().includes(q) || q.includes(x.toLowerCase()))
}

/** Nearest free ranges with the same number of nights. */
export function suggestDates(s: Stay, checkIn: string, checkOut: string, guests: number) {
  const n = nightsBetween(checkIn, checkOut)
  const out: { checkIn: string; checkOut: string; total: number }[] = []
  for (let off = 1; off <= 30 && out.length < 2; off++) {
    for (const sign of [1, -1]) {
      const a = addDays(checkIn, off * sign)
      if (a <= today()) continue
      const b = addDays(a, n)
      if (datesFree(s, a, b) && out.length < 2 && !out.some((o) => o.checkIn === a))
        out.push({ checkIn: a, checkOut: b, total: computeQuote(s, a, b, guests).total })
    }
  }
  return out.sort((x, y) => x.checkIn.localeCompare(y.checkIn))
}

export const publicHandlers = [
  http.get('/api/destinations', async ({ request }) => {
    await wait(30, 80)
    const q = (new URL(request.url).searchParams.get('q') ?? '').toLowerCase()
    return HttpResponse.json(destinations.filter((d) => d.name.toLowerCase().includes(q)).slice(0, 6))
  }),

  http.get('/api/stays/featured', async ({ request }) => {
    // Short delay: this feeds the first screen of the home page.
    await wait(40, 120)
    const sp = new URL(request.url).searchParams
    const checkIn = sp.get('checkIn')
    const checkOut = sp.get('checkOut')
    const guests = Number(sp.get('guests') ?? 2)
    const ids = ['coffee-cottage', 'haveli-room', 'munnar-tea', 'french-quarter', 'riverside-studio', 'beach-hut']
    const list = ids.map((id) => db.stays.find((s) => s.id === id)!).filter((s) => s && isLive(s))
    const user = currentUser(request)
    const recent = user ? (db.recentlyViewed[user.id] ?? []).map((id) => db.stays.find((s) => s.id === id)).filter((s): s is Stay => !!s && isLive(s)) : []
    return HttpResponse.json({
      featured: list.map((s) => summary(s, checkIn, checkOut, guests)),
      hero: summary(db.stays.find((s) => s.id === 'casa-azul')!, checkIn, checkOut, guests),
      recentlyViewed: recent.slice(0, 4).map((s) => summary(s, checkIn, checkOut, guests)),
    })
  }),

  http.get('/api/stays', async ({ request }) => {
    await wait(300, 700)
    const sp = new URL(request.url).searchParams
    const location = sp.get('location') ?? ''
    const checkIn = sp.get('checkIn')
    const checkOut = sp.get('checkOut')
    const guests = Number(sp.get('guests') ?? 1)
    const minPrice = Number(sp.get('minPrice') ?? 0)
    const maxPrice = Number(sp.get('maxPrice') ?? 0)
    const types = sp.getAll('type')
    const bedrooms = Number(sp.get('bedrooms') ?? 0)
    const beds = Number(sp.get('beds') ?? 0)
    const baths = Number(sp.get('baths') ?? 0)
    const amenities = sp.getAll('amenity')
    const instant = sp.get('instant') === 'true'
    const freeCancel = sp.get('freeCancel') === 'true'
    const sort = sp.get('sort') ?? 'recommended'
    const page = Number(sp.get('page') ?? 1)
    const bbox = sp.get('bbox')?.split(',').map(Number)

    const hasDates = !!(checkIn && checkOut && checkOut > checkIn)
    const base = db.stays.filter((s) => isLive(s) && matchesLocation(s, location) && s.guests >= guests)
      .filter((s) => !hasDates || datesFree(s, checkIn!, checkOut!))
    const priced = base.map((s) => summary(s, hasDates ? checkIn : null, hasDates ? checkOut : null, guests))

    // Filters that use the full stay
    const filtered = priced.filter((x) => {
      const s = db.stays.find((y) => y.id === x.id)!
      if (minPrice && x.nightly < minPrice) return false
      if (maxPrice && x.nightly > maxPrice) return false
      if (types.length && !types.includes(s.type)) return false
      if (bedrooms && s.bedrooms < bedrooms) return false
      if (beds && s.beds < beds) return false
      if (baths && s.baths < baths) return false
      if (amenities.length && !amenities.every((a) => s.amenities.some((sa) => sa.toLowerCase().includes(a.toLowerCase())))) return false
      if (instant && !s.availability.instantBook) return false
      if (freeCancel && !x.freeCancellation) return false
      if (bbox && bbox.length === 4) {
        const [x0, y0, x1, y1] = bbox
        if (x.map.x < x0 || x.map.x > x1 || x.map.y < y0 || x.map.y > y1) return false
      }
      return true
    })

    const sorted = [...filtered]
    if (sort === 'price_asc') sorted.sort((a, b) => (a.total ?? a.nightly) - (b.total ?? b.nightly))
    else if (sort === 'rating') sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    else sorted.sort((a, b) => b.reviewCount * (b.rating ?? 4) - a.reviewCount * (a.rating ?? 4))

    // Price histogram over the location set, 12 buckets
    const prices = priced.map((p) => p.nightly)
    const lo = 0
    const hi = Math.max(12000, ...prices)
    const step = Math.ceil(hi / 12 / 500) * 500
    const histogram = Array.from({ length: 12 }, (_, i) => ({ from: lo + i * step, to: lo + (i + 1) * step, count: prices.filter((p) => p >= lo + i * step && p < lo + (i + 1) * step).length }))

    // Which single filter removes most stays (for the empty state)
    const blockers: { key: string; label: string; removes: number }[] = []
    if (instant) blockers.push({ key: 'instant', label: 'Instant book', removes: priced.filter((x) => !x.instantBook).length })
    if (freeCancel) blockers.push({ key: 'freeCancel', label: 'Free cancellation', removes: priced.filter((x) => !x.freeCancellation).length })
    for (const a of amenities) blockers.push({ key: `amenity:${a}`, label: a, removes: base.filter((s) => !s.amenities.some((sa) => sa.toLowerCase().includes(a.toLowerCase()))).length })
    if (types.length) blockers.push({ key: 'type', label: 'Type of place', removes: base.filter((s) => !types.includes(s.type)).length })

    return HttpResponse.json({ ...paginate(sorted, page, 6), histogram, blockers: blockers.sort((a, b) => b.removes - a.removes), nights: hasDates ? nightsBetween(checkIn!, checkOut!) : null })
  }),

  http.get('/api/stays/:id', async ({ params, request }) => {
    await wait()
    const s = db.stays.find((x) => x.id === params.id)
    const user = currentUser(request)
    const isOwner = user && s && s.hostId === user.id
    const isAdmin = user?.roles.includes('ADMIN')
    if (!s || (!isLive(s) && !isOwner && !isAdmin)) return problem(404, 'NOT_FOUND', 'We cannot find this stay')
    const host = db.hosts.find((h) => h.id === s.hostId)
    if (user) {
      const list = (db.recentlyViewed[user.id] ??= [])
      db.recentlyViewed[user.id] = [s.id, ...list.filter((x) => x !== s.id)].slice(0, 8)
      save()
    }
    const reviews = db.reviews.filter((r) => r.stayId === s.id && r.status === 'PUBLISHED').slice(0, 6)
    return HttpResponse.json({ stay: { ...s, rating: s.reviewCount >= 3 ? s.rating : null }, host, reviews })
  }),

  http.get('/api/stays/:id/reviews', async ({ params, request }) => {
    await wait()
    const sp = new URL(request.url).searchParams
    const page = Number(sp.get('page') ?? 1)
    const list = db.reviews.filter((r) => r.stayId === params.id && r.status === 'PUBLISHED')
    return HttpResponse.json(paginate(list, page, 20))
  }),

  /** GET /api/stays/:id/quote. 409 DATES_TAKEN with suggestions, 422 for rule errors. */
  http.get('/api/stays/:id/quote', async ({ params, request }) => {
    await wait(200, 450)
    const s = db.stays.find((x) => x.id === params.id)
    if (!s) return problem(404, 'NOT_FOUND', 'We cannot find this stay')
    const sp = new URL(request.url).searchParams
    const checkIn = sp.get('checkIn') ?? ''
    const checkOut = sp.get('checkOut') ?? ''
    const guests = Number(sp.get('guests') ?? 1)
    if (!checkIn || !checkOut || checkOut <= checkIn) return problem(422, 'BAD_DATES', 'Check-out must be after check-in')
    const n = nightsBetween(checkIn, checkOut)
    if (checkIn < today()) return problem(422, 'PAST_DATES', 'Pick dates from today on')
    if (n < s.availability.minNights) return problem(422, 'MIN_NIGHTS', `The minimum stay is ${s.availability.minNights} nights`, { minNights: s.availability.minNights })
    if (n > s.availability.maxNights) return problem(422, 'MAX_NIGHTS', `The maximum stay is ${s.availability.maxNights} nights`, { maxNights: s.availability.maxNights })
    if (guests > s.guests) return problem(422, 'TOO_MANY_GUESTS', `This stay allows ${s.guests} guests`, { maxGuests: s.guests })
    if (!datesFree(s, checkIn, checkOut))
      return problem(409, 'DATES_TAKEN', 'These dates are no longer free', { suggestions: suggestDates(s, checkIn, checkOut, guests) })
    return HttpResponse.json(computeQuote(s, checkIn, checkOut, guests))
  }),

  http.post('/api/stays/:id/report', async ({ params, request }) => {
    await wait()
    const b = (await request.json()) as { reason: string; note?: string }
    const s = db.stays.find((x) => x.id === params.id)
    if (!s) return problem(404, 'NOT_FOUND', 'We cannot find this stay')
    const u = currentUser(request)
    db.flags.unshift({ id: nextId('F-'), type: 'LISTING', targetId: s.id, targetLabel: s.title, reason: b.reason, reporter: u ? `${u.firstName} ${u.lastName}` : 'Visitor', reports: 1, createdAt: new Date().toISOString(), status: 'OPEN' })
    save()
    return HttpResponse.json({ ok: true }, { status: 201 })
  }),

  http.get('/api/hosts/:id', async ({ params }) => {
    await wait()
    const h = db.hosts.find((x) => x.id === params.id)
    if (!h) return problem(404, 'NOT_FOUND', 'We cannot find this host')
    const listings = db.stays.filter((s) => s.hostId === h.id && isLive(s)).map((s) => summary(s))
    const reviews = db.reviews.filter((r) => listings.some((l) => l.id === r.stayId) && r.status === 'PUBLISHED').slice(0, 8)
    const reviewCount = db.stays.filter((s) => s.hostId === h.id).reduce((a, s) => a + s.reviewCount, 0)
    return HttpResponse.json({ host: h, listings, reviews, reviewCount })
  }),
]
