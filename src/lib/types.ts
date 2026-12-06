/**
 * Domain types. Enum names match the Spring Boot enums in plan/StateModels.
 * Dates are ISO strings: 'YYYY-MM-DD' for calendar days, full ISO for instants.
 * Money is in whole rupees (integers).
 */

export type Role = 'GUEST' | 'HOST' | 'ADMIN'
export type UserStatus = 'UNVERIFIED' | 'ACTIVE' | 'SUSPENDED' | 'DELETED'

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CANCELLED_BY_GUEST'
  | 'CANCELLED_BY_HOST'

export type PaymentStatus =
  | 'CREATED'
  | 'REQUIRES_ACTION'
  | 'AUTHORISED'
  | 'CAPTURED'
  | 'FAILED'
  | 'VOIDED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'

export type ListingStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'PUBLISHED'
  | 'UNLISTED'
  | 'REJECTED'
  | 'SUSPENDED'

export type ReviewStatus = 'ELIGIBLE' | 'PUBLISHED' | 'CLOSED' | 'HIDDEN'
export type DisputeStatus = 'OPEN' | 'AWAITING_PARTY' | 'RESOLVED' | 'CLOSED'

export type PropertyType = 'VILLA' | 'FLAT' | 'HOUSE' | 'COTTAGE' | 'CABIN' | 'HUT' | 'ROOM' | 'STUDIO' | 'TOWNHOUSE'
export type CancellationPolicy = 'FLEXIBLE' | 'MODERATE' | 'STRICT'

export interface User {
  id: string
  firstName: string
  lastName: string
  email: string
  phone?: string
  roles: Role[]
  status: UserStatus
  joinedAt: string
  emailVerified: boolean
  idVerified: boolean
  avatarTint?: string
}

export interface Session {
  user: User
  token: string
  expiresAt: string
}

export interface Photo {
  id: string
  caption: string
  /** Optional real image URL. Without it the UI shows a stone block with the caption. */
  url?: string
  tint: string
}

export interface Pricing {
  baseRate: number
  weekendRate?: number
  cleaningFee: number
  extraGuestFee: number
  /** Extra guest fee starts after this many guests. */
  guestsIncluded: number
  weeklyDiscountPct: number
  monthlyDiscountPct: number
}

export interface HouseRules {
  checkInAfter: string // '14:00'
  checkOutBefore: string // '11:00'
  maxGuests: number
  petsAllowed: number
  partiesAllowed: boolean
  smokingAllowed: boolean
  quietHours?: string // '22:00 to 07:00'
  extra?: string
}

export interface Availability {
  instantBook: boolean
  minNights: number
  maxNights: number
  noticeDays: number
  windowMonths: number
}

export interface RatingBreakdown {
  cleanliness: number
  accuracy: number
  checkIn: number
  communication: number
  location: number
  value: number
}

export interface Stay {
  id: string
  hostId: string
  title: string
  type: PropertyType
  /** 'Entire villa', 'Room in a heritage home' */
  typeLabel: string
  area: string // 'Assagao'
  region: string // 'North Goa'
  city: string // 'Goa'
  description: string
  guests: number
  bedrooms: number
  beds: number
  baths: number
  amenities: string[]
  highlights: { title: string; text: string }[]
  photos: Photo[]
  pricing: Pricing
  rules: HouseRules
  availability: Availability
  cancellation: CancellationPolicy
  rating: number | null
  reviewCount: number
  ratings?: RatingBreakdown
  /** Map position, 0..1 inside the demo map box. */
  map: { x: number; y: number; lat: number; lng: number }
  status: ListingStatus
  /** Days with a booking or a host block. */
  blocked: string[]
  /** Per-day price changes set by the host. */
  priceOverrides?: Record<string, number>
  createdAt: string
  updatedAt: string
}

export interface StaySummary {
  id: string
  title: string
  typeLabel: string
  area: string
  region: string
  photo: Photo
  bedrooms: number
  beds: number
  baths: number
  rating: number | null
  reviewCount: number
  instantBook: boolean
  nightly: number
  /** Total for the searched dates, all fees in. Null when no dates. */
  total: number | null
  nights: number | null
  map: Stay['map']
  freeCancellation: boolean
}

export interface Host {
  id: string
  firstName: string
  lastName: string
  joinedAt: string
  responseRate: number
  responseTime: string // 'about an hour'
  languages: string[]
  about: string
  verified: string[]
  listingIds: string[]
  avatarTint: string
}

export interface QuoteLine {
  label: string
  amount: number
  kind?: 'discount' | 'fee' | 'base'
}

export interface Quote {
  id: string
  stayId: string
  checkIn: string
  checkOut: string
  guests: number
  nights: number
  nightly: number
  lines: QuoteLine[]
  total: number
  /** Host payout before WanderHost commission. */
  hostPayout: number
  instantBook: boolean
  expiresAt: string
}

export interface GuestCount {
  adults: number
  children: number
  infants: number
  pets: number
}

export interface Booking {
  id: string // 'WH-48213'
  stayId: string
  guestId: string
  hostId: string
  checkIn: string
  checkOut: string
  guests: GuestCount
  status: BookingStatus
  payment: { status: PaymentStatus; method: 'CARD' | 'UPI'; last4?: string; upiId?: string }
  quote: Quote
  message?: string
  createdAt: string
  /** Requests: host must reply before this time. */
  replyBy?: string
  refund?: { amount: number; status: 'REFUND_PENDING' | 'REFUNDED' | 'FAILED'; at: string }
  declineReason?: string
  cancelReason?: string
  reviewStatus?: ReviewStatus
  timeline: { at: string; label: string }[]
}

export interface Review {
  id: string
  stayId: string
  bookingId?: string
  authorName: string
  authorId?: string
  date: string
  rating: number
  ratings?: RatingBreakdown
  text: string
  hostReply?: string
  status: ReviewStatus
}

export interface Dispute {
  id: string // 'D-2291'
  bookingId: string
  openedBy: 'GUEST' | 'HOST'
  openedByName: string
  category: 'NOT_AS_DESCRIBED' | 'SAFETY' | 'REFUND' | 'HOST_CANCELLED' | 'OTHER'
  amount: number
  status: DisputeStatus
  openedAt: string
  deadline?: string
  statements: { by: 'GUEST' | 'HOST' | 'ADMIN'; name: string; at: string; text: string }[]
  resolution?: { kind: 'FULL' | 'PARTIAL' | 'NONE'; amount: number; note: string }
}

export interface Flag {
  id: string
  type: 'REVIEW' | 'LISTING' | 'PHOTO' | 'USER'
  targetId: string
  targetLabel: string
  reason: string
  reporter: string
  reports: number
  createdAt: string
  status: 'OPEN' | 'KEPT' | 'HIDDEN' | 'WARNED' | 'SENT_TO_DISPUTE'
}

export interface AuditEntry {
  id: string
  at: string
  actor: string
  action: string
  target: string
  reason: string
}

export interface Payout {
  id: string
  bookingId: string
  guestName: string
  stayTitle: string
  amount: number
  status: 'PAID' | 'SCHEDULED' | 'ON_HOLD'
  date: string
}

export interface AdminNote {
  step: number
  text: string
}

export interface HostListing {
  stay: Stay
  step: number // last step the host reached, 1..8
  adminNotes: AdminNote[]
  nextBooking?: string
}

export interface Page<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

/** RFC 7807 problem+json from Spring Boot. `code` maps to a UI state. */
export interface Problem {
  type?: string
  title: string
  status: number
  detail?: string
  code?: string
  traceId?: string
  errors?: { field: string; message: string }[]
  [key: string]: unknown
}
