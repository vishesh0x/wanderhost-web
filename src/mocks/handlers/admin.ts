import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import type { Booking, Dispute, Flag, Photo, Stay, User } from '@/lib/types'
import type {
  AdminDisputeDetail, AdminDisputeRow, AdminFlagRow, AdminListingDetail, AdminListingRow, AdminUserDetail, AdminUserRow,
  DoFirstItem, ListingChange, ListingCheck, UserAction,
} from '@/api/admin'
import { inr, plural } from '@/lib/format'
import { POLICY_NAMES, policyText } from '@/lib/pricing'
import { db, save } from '../db'
import { audit, problem, requireUser, wait } from '../util'

/**
 * Admin API mocks: /api/admin/*.
 * Every route answers 404 to non-admins (requireUser). Every action needs a
 * reason (422 without) and writes one line to the audit log.
 */

const HOUR = 3_600_000
const CLAIM_MS = 30 * 60_000
const ASK_MS = 72 * HOUR

/* ------------------------------------------------------------------ */
/* Demo data for the queue. Runs once. Safe to run again.               */
/* ------------------------------------------------------------------ */

interface QueueMeta {
  kind: 'NEW' | 'REVISION'
  signals?: string[]
  /** The live version, for "Changes since the last version". */
  live?: { title: string; photoCount: number; baseRate: number }
}

const QUEUE_META: Record<string, QueueMeta> = {
  'desert-camp': { kind: 'NEW' },
  'pine-cabin': { kind: 'REVISION', live: { title: 'Pine cabin', photoCount: 3, baseRate: 4200 } },
  'houseboat-two-rooms': { kind: 'NEW' },
  'rooftop-studio': { kind: 'NEW', signals: ['Address not on the map'] },
  'tea-estate-room': { kind: 'REVISION', live: { title: 'Hill-view room', photoCount: 4, baseRate: 3900 } },
  'heritage-amer': { kind: 'NEW' },
}

const hoursAgo = (h: number) => new Date(Date.now() - h * HOUR).toISOString()
const TINTS = ['#B8C2CF', '#CDBFA8', '#A9B7AE', '#C9B2A6', '#B4B9C9', '#D1C6B1']

function addStay(id: string, from: string, hostId: string, patch: Partial<Stay>, captions: string[], ageHours: number) {
  if (db.stays.some((s) => s.id === id)) return
  const base = db.stays.find((s) => s.id === from)
  if (!base) return
  const copy: Stay = JSON.parse(JSON.stringify(base))
  Object.assign(copy, patch, {
    id, hostId, status: 'PENDING_REVIEW', rating: null, reviewCount: 0, ratings: undefined, blocked: [],
    updatedAt: hoursAgo(ageHours), createdAt: hoursAgo(ageHours + 72),
  })
  copy.photos = captions.map((caption, i) => ({ id: `${id}-p${i + 1}`, caption, tint: TINTS[i % TINTS.length] }))
  db.stays.push(copy)
  db.listingMeta[id] = { step: 8, adminNotes: [] }
}

/** The shared demo data has 2 listings in the queue. Add a few more, and fix dispute links. */
function ensureSeed() {
  addStay('houseboat-two-rooms', 'alleppey-houseboat', 'h-anna',
    { title: 'Backwater houseboat, 2 rooms', bedrooms: 2, beds: 2, pricing: { ...(db.stays.find((s) => s.id === 'alleppey-houseboat')?.pricing ?? { baseRate: 6800, cleaningFee: 0, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 0, monthlyDiscountPct: 0 }), baseRate: 6800 } },
    ['Houseboat on the backwater', 'Room 1', 'Room 2', 'Deck at sunset', 'Kitchen', 'Bathroom'], 16)
  addStay('rooftop-studio', 'riverside-studio', 'h-farhan',
    { title: 'Rooftop studio, Hauz Khas', area: 'Hauz Khas', region: 'Delhi', city: 'Delhi', pricing: { ...(db.stays.find((s) => s.id === 'riverside-studio')!.pricing), baseRate: 4400 } },
    ['Studio from the stairs', 'Bed and desk', 'Rooftop terrace', 'Bathroom', 'Kitchenette'], 48)
  addStay('tea-estate-room', 'munnar-tea', 'h-anna',
    { title: 'Hill-view room in a tea estate', pricing: { ...(db.stays.find((s) => s.id === 'munnar-tea')!.pricing), baseRate: 9400 } },
    ['Room with hill view', 'Bed', 'Tea garden path', 'Bathroom', 'Porch', 'Breakfast table'], 50)
  addStay('heritage-amer', 'haveli-room', 'h-vikram',
    { title: 'Heritage room near Amer Fort', area: 'Amer', region: 'Jaipur', city: 'Jaipur' },
    ['Room with arches', 'Bed', 'Courtyard', 'Bathroom'], 70)

  const stale = '2026-11-20T10:00:00.000Z'
  const desert = db.stays.find((s) => s.id === 'desert-camp')
  if (desert && desert.updatedAt === stale) desert.updatedAt = hoursAgo(22)
  const pine = db.stays.find((s) => s.id === 'pine-cabin')
  if (pine && pine.updatedAt === stale) pine.updatedAt = hoursAgo(76)

  // The demo disputes point to bookings of other guests. Link each to a booking of the right guest.
  const fix: Record<string, string> = { 'D-2291': 'WH-48211', 'D-2288': 'WH-47702', 'D-2280': 'WH-48209', 'D-2264': 'WH-48204' }
  for (const d of db.disputes) {
    const want = fix[d.id]
    if (want && d.bookingId !== want && db.bookings.some((b) => b.id === want)) d.bookingId = want
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`
const shortName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName[0]}.`
const userById = (id: string) => db.users.find((u) => u.id === id)
const stayById = (id: string) => db.stays.find((s) => s.id === id)
const bookingById = (id: string) => db.bookings.find((b) => b.id === id)

function needReason(reason: unknown, field = 'reason') {
  if (typeof reason === 'string' && reason.trim().length > 0) return null
  return problem(422, 'VALIDATION', 'A reason is required', {
    errors: [{ field, message: 'Write a reason. It goes to the audit log.' }],
  })
}

function median(nums: number[]) {
  if (!nums.length) return 0
  const s = [...nums].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function openListingFlags(stayId: string): Flag[] {
  return db.flags.filter((f) => f.status === 'OPEN' && f.type === 'LISTING' && f.targetId === stayId)
}

function priceSignal(s: Stay): string | null {
  const others = db.stays.filter((x) => x.status === 'PUBLISHED' && x.id !== s.id).map((x) => x.pricing.baseRate)
  const med = median(others)
  if (!med) return null
  const ratio = s.pricing.baseRate / med
  return ratio >= 2 ? `Price is ${ratio.toFixed(1)} times the median` : null
}

function signalsFor(s: Stay): string[] {
  const out: string[] = []
  for (const f of openListingFlags(s.id)) out.push(f.reason)
  for (const t of QUEUE_META[s.id]?.signals ?? []) out.push(t)
  const p = priceSignal(s)
  if (p) out.push(p)
  return out
}

function claimOf(id: string, me: User) {
  const c = db.claims[id]
  if (!c || new Date(c.until).getTime() < Date.now()) return { by: null as string | null, until: null as string | null, mine: false }
  return { by: c.by, until: c.until, mine: c.by === shortName(me) }
}

function listingRow(s: Stay, me: User): AdminListingRow {
  const host = userById(s.hostId)
  const c = claimOf(s.id, me)
  return {
    id: s.id, title: s.title, area: s.area, hostId: s.hostId,
    hostName: host ? shortName(host) : 'Unknown host',
    hostSince: host?.joinedAt ?? s.createdAt,
    status: s.status,
    kind: QUEUE_META[s.id]?.kind ?? 'NEW',
    submittedAt: s.updatedAt,
    signals: signalsFor(s),
    claimedBy: c.by, claimedUntil: c.until, claimedByMe: c.mine,
    photo: s.photos[0],
  }
}

function settleRefunds() {
  const now = Date.now()
  for (const b of db.bookings) {
    if (b.refund?.status === 'REFUND_PENDING' && now - new Date(b.refund.at).getTime() > 8000) finishRefund(b)
  }
}

function finishRefund(b: Booking) {
  if (!b.refund || b.refund.status !== 'REFUND_PENDING') return
  b.refund = { ...b.refund, status: 'REFUNDED', at: new Date().toISOString() }
  b.payment = { ...b.payment, status: b.refund.amount >= b.quote.total ? 'REFUNDED' : 'PARTIALLY_REFUNDED' }
  save()
}

function startRefund(b: Booking, amount: number) {
  b.refund = { amount, status: 'REFUND_PENDING', at: new Date().toISOString() }
  b.payment = { ...b.payment, status: 'REFUND_PENDING' }
  setTimeout(() => finishRefund(b), 4000)
}

function flagsAbout(userId: string): Flag[] {
  const own = new Set(db.stays.filter((s) => s.hostId === userId).map((s) => s.id))
  return db.flags.filter((f) => f.targetId === userId || own.has(f.targetId))
}

function waitingOn(d: Dispute): 'host' | 'guest' | null {
  if (d.status !== 'AWAITING_PARTY') return null
  const b = bookingById(d.bookingId)
  const ask = [...d.statements].reverse().find((s) => s.by === 'ADMIN')
  if (!b || !ask) return null
  const host = userById(b.hostId)
  const guest = userById(b.guestId)
  if (/^ask(ed)? host/i.test(ask.text) || (host && ask.text.includes(host.firstName))) return 'host'
  if (/^ask(ed)? guest/i.test(ask.text) || (guest && ask.text.includes(guest.firstName))) return 'guest'
  return null
}

/* ------------------------------------------------------------------ */
/* Handlers                                                             */
/* ------------------------------------------------------------------ */

export const adminHandlers: HttpHandler[] = [
  /* ---------- Overview ---------- */
  http.get('/api/admin/overview', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    settleRefunds()

    const pending = db.stays.filter((s) => s.status === 'PENDING_REVIEW')
    const disputes = db.disputes.filter((d) => d.status === 'OPEN' || d.status === 'AWAITING_PARTY')
    const flags = db.flags.filter((f) => f.status === 'OPEN')
    const failed = db.bookings.filter((b) => b.refund?.status === 'FAILED')
    const oldest = (xs: string[]) => (xs.length ? xs.reduce((a, b) => (a < b ? a : b)) : null)
    const attemptsOf = (b: Booking) => 2 + db.audit.filter((a) => a.action === 'REFUND_RETRY' && a.target === b.id).length

    const doFirst: DoFirstItem[] = []
    for (const b of failed) {
      const guest = userById(b.guestId)
      doFirst.push({ kind: 'REFUND', bookingId: b.id, guestName: guest ? fullName(guest) : 'the guest', amount: b.refund!.amount, attempts: attemptsOf(b) })
    }
    const byDeadline = [...disputes].sort((a, b) => (a.deadline ?? a.openedAt).localeCompare(b.deadline ?? b.openedAt))
    for (const d of byDeadline) {
      const near = d.deadline && new Date(d.deadline).getTime() - Date.now() < 24 * HOUR
      const late = Date.now() - new Date(d.openedAt).getTime() > 24 * HOUR
      if (near || late) doFirst.push({ kind: 'DISPUTE', disputeId: d.id, title: d.id, deadline: d.deadline ?? null, waitingOn: waitingOn(d), ageAt: d.openedAt })
      if (doFirst.length >= 4) break
    }
    const risky = pending
      .map((s) => ({ s, sig: signalsFor(s) }))
      .filter((x) => x.sig.length > 0)
      .slice(0, 2)
    for (const x of risky) doFirst.push({ kind: 'LISTING', stayId: x.s.id, title: x.s.title, reason: x.sig[0] })

    return HttpResponse.json({
      now: new Date().toISOString(),
      listings: { count: pending.length, oldestAt: oldest(pending.map((s) => s.updatedAt)), targetHours: 24 },
      disputes: { count: disputes.length, oldestAt: oldest(disputes.map((d) => d.openedAt)), targetHours: 24 },
      flags: { count: flags.length, oldestAt: oldest(flags.map((f) => f.createdAt)), targetHours: 24 },
      refunds: {
        count: failed.length,
        oldestAt: oldest(failed.map((b) => b.refund!.at)),
        targetHours: null,
        attempts: failed.length ? Math.max(...failed.map(attemptsOf)) : 0,
      },
      doFirst,
    })
  }),

  /* ---------- Listings ---------- */
  http.get('/api/admin/listings', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    const url = new URL(request.url)
    const status = url.searchParams.get('status') ?? 'pending'
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const sort = url.searchParams.get('sort') ?? 'age'

    const pending = db.stays.filter((s) => s.status === 'PENDING_REVIEW')
    const changes = db.stays.filter((s) => s.status === 'CHANGES_REQUESTED')
    const rejected = db.stays.filter((s) => s.status === 'REJECTED')
    let set = status === 'changes' ? changes : status === 'all' ? [...pending, ...changes, ...rejected] : pending
    if (q) {
      set = set.filter((s) => {
        const h = userById(s.hostId)
        return `${s.title} ${s.area} ${h ? fullName(h) : ''}`.toLowerCase().includes(q)
      })
    }
    const rows = set.map((s) => listingRow(s, g.user))
    rows.sort((a, b) => (sort === 'newest' ? b.submittedAt.localeCompare(a.submittedAt) : a.submittedAt.localeCompare(b.submittedAt)))
    return HttpResponse.json({ items: rows, counts: { pending: pending.length, changes: changes.length, all: pending.length + changes.length + rejected.length } })
  }),

  http.get('/api/admin/listings/:id', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    const s = stayById(String(params.id))
    if (!s || s.status === 'DRAFT') return problem(404, 'NOT_FOUND', 'Not found')
    const host = userById(s.hostId)
    const hostStays = db.stays.filter((x) => x.hostId === s.hostId)
    const hostStayIds = new Set(hostStays.map((x) => x.id))
    const meta = QUEUE_META[s.id]

    const changes: ListingChange[] = []
    if (meta?.live) {
      const live = meta.live
      if (live.title !== s.title) changes.push({ field: 'Title', before: live.title, after: s.title })
      if (live.photoCount !== s.photos.length) {
        const diff = s.photos.length - live.photoCount
        changes.push({ field: 'Photos', before: plural(live.photoCount, 'photo'), after: `${plural(s.photos.length, 'photo')}: ${diff > 0 ? `${diff} added` : `${-diff} removed`}` })
      }
      if (live.baseRate !== s.pricing.baseRate) changes.push({ field: 'Base rate', before: inr(live.baseRate), after: inr(s.pricing.baseRate) })
    }

    const sig = signalsFor(s)
    const find = (re: RegExp) => sig.find((t) => re.test(t)) ?? null
    const checks: ListingCheck[] = [
      { key: 'photos', label: 'Photos show this place', warn: find(/photo/i) },
      { key: 'address', label: 'Address matches the map pin', warn: find(/address|map/i) },
      { key: 'rules', label: 'House rules follow the law', warn: null },
      { key: 'price', label: 'Price is realistic', warn: find(/price/i) },
    ]

    const detail: AdminListingDetail = {
      row: listingRow(s, g.user),
      stay: s,
      host: {
        id: s.hostId,
        name: host ? fullName(host) : 'Unknown host',
        joinedAt: host?.joinedAt ?? s.createdAt,
        status: host?.status ?? 'ACTIVE',
        listings: { total: hostStays.length, live: hostStays.filter((x) => x.status === 'PUBLISHED').length },
        flags: db.flags.filter((f) => f.targetId === s.hostId || hostStayIds.has(f.targetId)).length,
        disputes: db.disputes.filter((d) => bookingById(d.bookingId)?.hostId === s.hostId).length,
      },
      changes,
      checks,
      adminNotes: db.listingMeta[s.id]?.adminNotes ?? [],
      addressText: `${s.area}, ${s.city}. Map pin at ${s.map.lat.toFixed(2)}, ${s.map.lng.toFixed(2)}.`,
    }
    return HttpResponse.json(detail)
  }),

  http.post('/api/admin/listings/:id/claim', async ({ request, params }) => {
    await wait(120, 250)
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const id = String(params.id)
    const s = stayById(id)
    if (!s) return problem(404, 'NOT_FOUND', 'Not found')
    const c = claimOf(id, g.user)
    if (c.by && !c.mine) return problem(409, 'CLAIMED', 'Another admin has this item', { detail: `${c.by} has this item until ${new Date(c.until!).toTimeString().slice(0, 5)}.` })
    const until = new Date(Date.now() + CLAIM_MS).toISOString()
    db.claims[id] = { by: shortName(g.user), until }
    save()
    return HttpResponse.json({ by: shortName(g.user), until })
  }),

  http.post('/api/admin/listings/:id/decision', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const id = String(params.id)
    const s = stayById(id)
    if (!s) return problem(404, 'NOT_FOUND', 'Not found')
    const b = (await request.json()) as { decision: string; reasonCodes?: string[]; note?: string; notes?: { step: number; text: string }[] }
    const bad = needReason(b.note, 'note')
    if (bad) return bad
    const note = b.note!.trim()
    const c = claimOf(id, g.user)
    if (c.by && !c.mine) return problem(409, 'CLAIMED', 'Another admin has this item', { detail: `${c.by} has this item.` })

    const codes = (b.reasonCodes ?? []).filter(Boolean)
    const meta = (db.listingMeta[id] ??= { step: 8, adminNotes: [] })
    let emailed = 0
    let action = ''

    if (b.decision === 'SUSPEND') {
      if (s.status !== 'PUBLISHED') return problem(409, 'NOT_LIVE', 'Only a live listing can be suspended')
      s.status = 'SUSPENDED'
      meta.adminNotes = [{ step: 8, text: note }]
      emailed = db.bookings.filter((x) => x.stayId === id && (x.status === 'CONFIRMED' || x.status === 'REQUESTED') && x.checkOut >= new Date().toISOString().slice(0, 10)).length
      action = 'LISTING_SUSPEND'
    } else {
      if (s.status !== 'PENDING_REVIEW') return problem(409, 'NOT_PENDING', 'This listing is not waiting for review')
      if (b.decision === 'APPROVE') {
        s.status = 'PUBLISHED'
        meta.adminNotes = []
        action = 'LISTING_APPROVE'
      } else if (b.decision === 'REQUEST_CHANGES') {
        const notes = (b.notes ?? []).filter((n) => n.text?.trim())
        if (notes.length === 0) {
          return problem(422, 'VALIDATION', 'Add a note to at least one step', { errors: [{ field: 'notes', message: 'Add a note to at least one step.' }] })
        }
        s.status = 'CHANGES_REQUESTED'
        meta.adminNotes = notes.map((n) => ({ step: n.step, text: n.text.trim() }))
        action = 'LISTING_REQUEST_CHANGES'
      } else if (b.decision === 'REJECT') {
        if (codes.length === 0) return problem(422, 'VALIDATION', 'Pick a reason code', { errors: [{ field: 'reasonCodes', message: 'Pick at least one reason code.' }] })
        s.status = 'REJECTED'
        meta.adminNotes = [{ step: 8, text: note }]
        action = 'LISTING_REJECT'
      } else {
        return problem(422, 'VALIDATION', 'Unknown decision')
      }
    }
    s.updatedAt = new Date().toISOString()
    delete db.claims[id]
    audit(g.user, action, s.title, codes.length ? `${codes.join(', ')}. ${note}` : note)
    save()
    return HttpResponse.json({ status: s.status, emailed })
  }),

  /* ---------- Users ---------- */
  http.get('/api/admin/users', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const role = url.searchParams.get('role') ?? ''
    const status = url.searchParams.get('status') ?? ''
    const rows: AdminUserRow[] = db.users
      .filter((u) => u.status !== 'DELETED')
      .filter((u) => !q || `${fullName(u)} ${u.email}`.toLowerCase().includes(q))
      .filter((u) => !role || u.roles.includes(role as User['roles'][number]))
      .filter((u) => !status || u.status === status)
      .map((u) => userRow(u))
    return HttpResponse.json({ items: rows, total: rows.length })
  }),

  http.get('/api/admin/users/:id', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const u = userById(String(params.id))
    if (!u) return problem(404, 'NOT_FOUND', 'Not found')
    return HttpResponse.json(userDetail(u))
  }),

  http.post('/api/admin/users/:id/actions', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const u = userById(String(params.id))
    if (!u) return problem(404, 'NOT_FOUND', 'Not found')
    const b = (await request.json()) as { action: UserAction; reason?: string }
    const bad = needReason(b.reason)
    if (bad) return bad
    const reason = b.reason!.trim()
    const name = fullName(u)
    if (u.id === g.user.id && b.action !== 'WARN') return problem(409, 'SELF', 'You cannot do this to your own account')
    if (u.roles.includes('ADMIN') && (b.action === 'SUSPEND' || b.action === 'REMOVE_HOST')) return problem(409, 'ADMIN_ACCOUNT', 'You cannot do this to an admin account')

    let code = ''
    switch (b.action) {
      case 'SUSPEND':
        if (u.status === 'SUSPENDED') return problem(409, 'STATE', 'This account is already suspended')
        u.status = 'SUSPENDED'
        code = 'USER_SUSPEND'
        break
      case 'REINSTATE':
        if (u.status !== 'SUSPENDED') return problem(409, 'STATE', 'This account is not suspended')
        u.status = u.emailVerified ? 'ACTIVE' : 'UNVERIFIED'
        code = 'USER_REINSTATE'
        break
      case 'ADD_HOST':
        if (u.roles.includes('HOST')) return problem(409, 'STATE', 'This user is already a host')
        u.roles = [...u.roles, 'HOST']
        code = 'ROLE_ADD_HOST'
        break
      case 'REMOVE_HOST':
        if (!u.roles.includes('HOST')) return problem(409, 'STATE', 'This user is not a host')
        u.roles = u.roles.filter((r) => r !== 'HOST')
        for (const s of db.stays) if (s.hostId === u.id && s.status === 'PUBLISHED') s.status = 'UNLISTED'
        code = 'ROLE_REMOVE_HOST'
        break
      case 'FORCE_PASSWORD_RESET':
        code = 'PASSWORD_RESET_FORCE'
        break
      case 'WARN':
        code = 'USER_WARN'
        break
      default:
        return problem(422, 'VALIDATION', 'Unknown action')
    }
    audit(g.user, code, name, reason)
    save()
    return HttpResponse.json(userDetail(u))
  }),

  /* ---------- Disputes ---------- */
  http.get('/api/admin/disputes', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    const url = new URL(request.url)
    const status = url.searchParams.get('status') ?? 'open'
    const sort = url.searchParams.get('sort') ?? 'age'
    const isOpen = (d: Dispute) => d.status === 'OPEN' || d.status === 'AWAITING_PARTY'
    const set = db.disputes.filter((d) => (status === 'all' ? true : status === 'resolved' ? !isOpen(d) : isOpen(d)))
    const rows: AdminDisputeRow[] = set.map((d) => {
      const bk = bookingById(d.bookingId)
      return {
        id: d.id, bookingId: d.bookingId, stayTitle: stayById(bk?.stayId ?? '')?.title ?? '',
        openedBy: d.openedBy, openedByName: d.openedByName, category: d.category,
        bookingTotal: bk?.quote.total ?? 0, claim: d.amount, status: d.status, openedAt: d.openedAt, deadline: d.deadline ?? null,
      }
    })
    rows.sort((a, c) => (sort === 'newest' ? c.openedAt.localeCompare(a.openedAt) : a.openedAt.localeCompare(c.openedAt)))
    return HttpResponse.json({
      items: rows,
      counts: { open: db.disputes.filter(isOpen).length, resolved: db.disputes.filter((d) => !isOpen(d)).length, all: db.disputes.length },
    })
  }),

  http.get('/api/admin/disputes/:id', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    settleRefunds()
    const d = db.disputes.find((x) => x.id === params.id)
    if (!d) return problem(404, 'NOT_FOUND', 'Not found')
    const b = bookingById(d.bookingId)
    const s = b ? stayById(b.stayId) : undefined
    if (!b || !s) return problem(404, 'NOT_FOUND', 'Not found')
    const guest = userById(b.guestId)
    const host = userById(b.hostId)
    const payout = db.payouts.find((p) => p.bookingId === b.id)
    const resolved = d.status === 'RESOLVED' || d.status === 'CLOSED'
    const refunded = b.refund && b.refund.status !== 'FAILED' ? b.refund.amount : 0
    const evidence: Photo[] = [{ ...s.photos[0], id: `ev-cover-${d.id}`, caption: 'Listing cover photo' }]
    for (const st of d.statements) {
      if (st.by !== 'ADMIN' && /photo/i.test(st.text)) evidence.push({ id: `ev-${d.id}-${evidence.length}`, caption: `Photo from ${st.name}`, tint: TINTS[evidence.length % TINTS.length] })
    }
    const detail: AdminDisputeDetail = {
      dispute: d,
      booking: b,
      stay: { id: s.id, title: s.title, city: s.city, photo: s.photos[0] },
      guest: { id: b.guestId, name: guest ? fullName(guest) : 'Guest' },
      host: { id: b.hostId, name: host ? fullName(host) : 'Host' },
      ledger: b.quote.lines,
      money: {
        paid: b.quote.total,
        refunded,
        payout: payout?.amount ?? b.quote.hostPayout,
        payoutStatus: resolved ? (payout?.status ?? 'SCHEDULED') : 'ON_HOLD',
      },
      policy: { name: POLICY_NAMES[s.cancellation], text: policyText(s.cancellation, b.checkIn) },
      evidence,
      waitingOn: waitingOn(d),
    }
    return HttpResponse.json(detail)
  }),

  http.post('/api/admin/disputes/:id/resolve', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const d = db.disputes.find((x) => x.id === params.id)
    if (!d) return problem(404, 'NOT_FOUND', 'Not found')
    const b = (await request.json()) as { kind: 'FULL' | 'PARTIAL' | 'NONE'; amount?: number; note?: string }
    const bad = needReason(b.note, 'note')
    if (bad) return bad
    if (d.status === 'RESOLVED' || d.status === 'CLOSED') return problem(409, 'RESOLVED', 'This dispute is already resolved')
    const bk = bookingById(d.bookingId)
    if (!bk) return problem(404, 'NOT_FOUND', 'Not found')
    const paid = bk.quote.total
    let amount = 0
    if (b.kind === 'FULL') amount = paid
    else if (b.kind === 'PARTIAL') {
      amount = Math.round(Number(b.amount))
      if (!Number.isFinite(amount) || amount < 1 || amount > paid) {
        return problem(422, 'VALIDATION', 'The amount is not valid', { errors: [{ field: 'amount', message: `Enter an amount from ${inr(1)} to ${inr(paid)}.` }] })
      }
    } else if (b.kind !== 'NONE') return problem(422, 'VALIDATION', 'Unknown decision')

    const note = b.note!.trim()
    d.status = 'RESOLVED'
    d.deadline = undefined
    d.resolution = { kind: b.kind, amount, note }
    d.statements.push({ by: 'ADMIN', name: shortName(g.user), at: new Date().toISOString(), text: `Decision: ${b.kind === 'NONE' ? 'no refund' : `${b.kind === 'FULL' ? 'full' : 'part'} refund of ${inr(amount)}`}. ${note}` })
    if (amount > 0) startRefund(bk, amount)
    audit(g.user, 'DISPUTE_RESOLVE', d.id, b.kind === 'NONE' ? `No refund: ${note}` : `${b.kind === 'FULL' ? 'Full' : 'Part'} refund ${inr(amount)}: ${note}`)
    save()
    return HttpResponse.json(d)
  }),

  http.post('/api/admin/disputes/:id/ask', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const d = db.disputes.find((x) => x.id === params.id)
    if (!d) return problem(404, 'NOT_FOUND', 'Not found')
    const b = (await request.json()) as { party: 'GUEST' | 'HOST'; message?: string }
    const bad = needReason(b.message, 'message')
    if (bad) return bad
    if (d.status === 'RESOLVED' || d.status === 'CLOSED') return problem(409, 'RESOLVED', 'This dispute is already resolved')
    if (b.party !== 'GUEST' && b.party !== 'HOST') return problem(422, 'VALIDATION', 'Pick guest or host')
    const bk = bookingById(d.bookingId)
    const target = userById(b.party === 'HOST' ? (bk?.hostId ?? '') : (bk?.guestId ?? ''))
    const deadline = new Date(Date.now() + ASK_MS).toISOString()
    d.status = 'AWAITING_PARTY'
    d.deadline = deadline
    d.statements.push({ by: 'ADMIN', name: shortName(g.user), at: new Date().toISOString(), text: `Asked ${b.party === 'HOST' ? 'host' : 'guest'}${target ? ` ${target.firstName}` : ''}: ${b.message!.trim()}` })
    audit(g.user, 'DISPUTE_ASK_DATA', d.id, `Asked the ${b.party === 'HOST' ? 'host' : 'guest'}: ${b.message!.trim()}`)
    save()
    return HttpResponse.json(d)
  }),

  /* ---------- Flags ---------- */
  http.get('/api/admin/flags', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    ensureSeed()
    const type = new URL(request.url).searchParams.get('type') ?? 'ALL'
    const open = db.flags.filter((f) => f.status === 'OPEN')
    const rows: AdminFlagRow[] = open
      .filter((f) => type === 'ALL' || f.type === type)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(flagRow)
    const count = (t: Flag['type']) => open.filter((f) => f.type === t).length
    return HttpResponse.json({ items: rows, counts: { ALL: open.length, LISTING: count('LISTING'), REVIEW: count('REVIEW'), PHOTO: count('PHOTO'), USER: count('USER') } })
  }),

  http.post('/api/admin/flags/:id/action', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const f = db.flags.find((x) => x.id === params.id)
    if (!f) return problem(404, 'NOT_FOUND', 'Not found')
    const b = (await request.json()) as { action: 'KEEP' | 'HIDE' | 'WARN' | 'SEND_TO_DISPUTE'; reason?: string }
    const bad = needReason(b.reason)
    if (bad) return bad
    if (f.status !== 'OPEN') return problem(409, 'CLOSED', 'This flag is already closed')
    const reason = b.reason!.trim()
    let code = ''
    if (b.action === 'KEEP') {
      f.status = 'KEPT'
      code = 'FLAG_KEEP'
    } else if (b.action === 'HIDE') {
      f.status = 'HIDDEN'
      if (f.type === 'REVIEW') {
        const r = db.reviews.find((x) => x.id === f.targetId)
        if (r) r.status = 'HIDDEN'
        code = 'REVIEW_HIDE'
      } else if (f.type === 'LISTING') {
        const s = stayById(f.targetId)
        if (s && s.status === 'PUBLISHED') s.status = 'SUSPENDED'
        code = 'LISTING_SUSPEND'
      } else if (f.type === 'USER') {
        const u = userById(f.targetId)
        if (u && !u.roles.includes('ADMIN')) u.status = 'SUSPENDED'
        code = 'USER_SUSPEND'
      } else code = 'PHOTO_HIDE'
    } else if (b.action === 'WARN') {
      f.status = 'WARNED'
      code = 'USER_WARN'
    } else if (b.action === 'SEND_TO_DISPUTE') {
      f.status = 'SENT_TO_DISPUTE'
      code = 'FLAG_TO_DISPUTE'
    } else return problem(422, 'VALIDATION', 'Unknown action')
    audit(g.user, code, f.targetLabel, reason)
    save()
    return HttpResponse.json(f)
  }),

  /* ---------- Refunds ---------- */
  http.post('/api/admin/refunds/:bookingId/retry', async ({ request, params }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const b = (await request.json()) as { reason?: string }
    const bad = needReason(b.reason)
    if (bad) return bad
    const bk = bookingById(String(params.bookingId))
    if (!bk || !bk.refund) return problem(404, 'NOT_FOUND', 'Not found')
    if (bk.refund.status !== 'FAILED') return problem(409, 'STATE', 'This refund did not fail')
    startRefund(bk, bk.refund.amount)
    audit(g.user, 'REFUND_RETRY', bk.id, b.reason!.trim())
    save()
    return HttpResponse.json({ status: 'REFUND_PENDING' })
  }),

  /* ---------- Audit log ---------- */
  http.get('/api/admin/audit', async ({ request }) => {
    await wait()
    const g = requireUser(request, 'ADMIN')
    if (g.error) return g.error
    const url = new URL(request.url)
    const actor = url.searchParams.get('actor') ?? ''
    const action = url.searchParams.get('action') ?? ''
    const from = url.searchParams.get('from') ?? ''
    const to = url.searchParams.get('to') ?? ''
    const day = (iso: string) => {
      const d = new Date(iso)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const items = db.audit
      .filter((a) => !actor || a.actor === actor)
      .filter((a) => !action || a.action === action)
      .filter((a) => !from || day(a.at) >= from)
      .filter((a) => !to || day(a.at) <= to)
      .sort((a, b) => b.at.localeCompare(a.at))
    return HttpResponse.json({
      items,
      actors: [...new Set(db.audit.map((a) => a.actor))].sort(),
      actions: [...new Set(db.audit.map((a) => a.action))].sort(),
    })
  }),
]

/* ------------------------------------------------------------------ */
/* Builders used by more than one route                                 */
/* ------------------------------------------------------------------ */

function userRow(u: User): AdminUserRow {
  return {
    id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, roles: u.roles, status: u.status, joinedAt: u.joinedAt,
    bookings: db.bookings.filter((b) => b.guestId === u.id).length,
    flags: flagsAbout(u.id).length,
  }
}

function userDetail(u: User): AdminUserDetail {
  const week = Date.now() - 7 * 24 * HOUR
  const stays = db.stays.filter((s) => s.hostId === u.id)
  return {
    user: { ...userRow(u), phone: u.phone, emailVerified: u.emailVerified, idVerified: u.idVerified },
    bookings: db.bookings
      .filter((b) => b.guestId === u.id)
      .map((b) => ({ id: b.id, stayTitle: stayById(b.stayId)?.title ?? '', checkIn: b.checkIn, checkOut: b.checkOut, status: b.status, total: b.quote.total })),
    listings: stays.map((s) => ({ id: s.id, title: s.title, status: s.status, photo: s.photos[0] })),
    reviews: db.reviews
      .filter((r) => r.authorId === u.id || (!r.authorId && r.authorName === u.firstName))
      .map((r) => ({ ...r, stayTitle: stayById(r.stayId)?.title ?? '' })),
    reports: flagsAbout(u.id),
    audit: db.audit.filter((a) => a.target === fullName(u)).sort((a, b) => b.at.localeCompare(a.at)),
    recentFlags: flagsAbout(u.id).filter((f) => new Date(f.createdAt).getTime() > week).length,
  }
}

function flagRow(f: Flag): AdminFlagRow {
  let context = ''
  let owner = ''
  let photo: Photo | null = null
  if (f.type === 'REVIEW') {
    const r = db.reviews.find((x) => x.id === f.targetId)
    const s = stayById(r?.stayId ?? '')
    context = r ? `On ${s?.title ?? 'a stay'}, by guest ${r.authorName}` : f.targetLabel
    owner = r ? r.authorName : ''
    if (r) {
      const author = r.authorId ? userById(r.authorId) : db.users.find((u) => u.firstName === r.authorName)
      owner = author ? fullName(author) : r.authorName
    }
    return { flag: f, quote: r?.text ?? null, context, owner, photo }
  }
  if (f.type === 'LISTING') {
    const s = stayById(f.targetId)
    const h = userById(s?.hostId ?? '')
    owner = h ? fullName(h) : ''
    context = `Host ${owner}`
    photo = s?.photos[0] ?? null
  } else if (f.type === 'PHOTO') {
    for (const s of db.stays) {
      const p = s.photos.find((x) => x.id === f.targetId)
      if (p) {
        const h = userById(s.hostId)
        owner = h ? fullName(h) : ''
        photo = p
      }
    }
    context = `Host ${owner}`
  } else {
    const u = userById(f.targetId)
    owner = u ? fullName(u) : f.targetLabel
    context = u ? u.roles.map((r) => r[0] + r.slice(1).toLowerCase()).join(', ') : ''
  }
  return { flag: f, quote: null, context, owner, photo }
}
