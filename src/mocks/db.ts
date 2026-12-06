/**
 * In-memory demo database for the mock API. Saved to localStorage, so a
 * booking or a listing edit stays after a reload. "Reset demo data" in the
 * account menu clears it.
 */
import type { AuditEntry, Booking, Dispute, Flag, Host, HostListing, Payout, Review, Stay, User } from '@/lib/types'
import { stays as seedStays, hosts as seedHosts } from './data/stays'
import { users as seedUsers, bookings as seedBookings, reviews as seedReviews, disputes as seedDisputes, flags as seedFlags, audit as seedAudit, payouts as seedPayouts } from './data/people'

export interface DB {
  version: number
  users: User[]
  passwords: Record<string, string>
  stays: Stay[]
  hosts: Host[]
  bookings: Booking[]
  reviews: Review[]
  disputes: Dispute[]
  flags: Flag[]
  audit: AuditEntry[]
  payouts: Payout[]
  /** Host-side data per listing: editor step, admin notes. Key: stay id. */
  listingMeta: Record<string, Omit<HostListing, 'stay'>>
  /** Idempotency-Key → booking id. */
  idempotency: Record<string, string>
  recentlyViewed: Record<string, string[]>
  /** Account settings: notification toggles per user. */
  settings: Record<string, { emailTrips: boolean; emailOffers: boolean; smsTrips: boolean }>
  /** Admin claims on queue items: id → { admin, until } */
  claims: Record<string, { by: string; until: string }>
}

const KEY = 'wh.mockdb'
const VERSION = 3

function seed(): DB {
  const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
  return {
    version: VERSION,
    users: clone(seedUsers),
    passwords: {},
    stays: clone(seedStays),
    hosts: clone(seedHosts),
    bookings: clone(seedBookings),
    reviews: clone(seedReviews),
    disputes: clone(seedDisputes),
    flags: clone(seedFlags),
    audit: clone(seedAudit),
    payouts: clone(seedPayouts),
    listingMeta: {
      'pine-cabin': { step: 8, adminNotes: [
        { step: 4, text: 'The photos are too dark. Add 2 daylight photos of the main room.' },
        { step: 2, text: 'Add the full street address. Guests get it after they book.' },
      ] },
      'desert-camp': { step: 8, adminNotes: [] },
    },
    idempotency: {},
    recentlyViewed: {},
    settings: {},
    claims: {},
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as DB
      if (parsed.version === VERSION) return parsed
    }
  } catch {
    /* ignore */
  }
  return seed()
}

export const db: DB = load()

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* quota or private mode */
  }
}

export function resetDb() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  Object.assign(db, seed())
}

let seq = Date.now() % 100000
export function nextId(prefix: string) {
  seq += 1
  return `${prefix}${seq}`
}
