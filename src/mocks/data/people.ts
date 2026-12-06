import type { AuditEntry, Booking, BookingStatus, Dispute, Flag, GuestCount, Payout, Review, User } from '@/lib/types'
import { computeQuote } from '@/lib/pricing'
import { d, iso, stays } from './stays'

/**
 * Demo accounts. Password for all of them: wanderhost
 * - arjun.rao@example.com   GUEST
 * - meera@example.com       GUEST + HOST
 * - priya.admin@example.com GUEST + HOST + ADMIN
 * - new.user@example.com    GUEST, email not verified
 */
export const DEMO_PASSWORD = 'wanderhost'

export const users: User[] = [
  { id: 'u-arjun', firstName: 'Arjun', lastName: 'Rao', email: 'arjun.rao@example.com', phone: '+91 98201 44718', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2024-02-14', emailVerified: true, idVerified: true, avatarTint: '#1C2541' },
  { id: 'h-meera', firstName: 'Meera', lastName: 'Kamat', email: 'meera@example.com', phone: '+91 98220 11290', roles: ['GUEST', 'HOST'], status: 'ACTIVE', joinedAt: '2021-04-10', emailVerified: true, idVerified: true, avatarTint: '#C9B2A6' },
  { id: 'u-priya', firstName: 'Priya', lastName: 'Nair', email: 'priya.admin@example.com', roles: ['GUEST', 'HOST', 'ADMIN'], status: 'ACTIVE', joinedAt: '2020-06-01', emailVerified: true, idVerified: true, avatarTint: '#A9B7AE' },
  { id: 'u-new', firstName: 'Neha', lastName: 'Joshi', email: 'new.user@example.com', roles: ['GUEST'], status: 'UNVERIFIED', joinedAt: d(-1), emailVerified: false, idVerified: false },
  { id: 'u-rohan', firstName: 'Rohan', lastName: 'Mehta', email: 'rohan.m@example.com', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2023-07-19', emailVerified: true, idVerified: true },
  { id: 'u-sara', firstName: 'Sara', lastName: 'Khan', email: 'sara.khan@example.com', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2022-12-03', emailVerified: true, idVerified: true },
  { id: 'u-anika', firstName: 'Anika', lastName: 'Sharma', email: 'anika.s@example.com', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2023-01-22', emailVerified: true, idVerified: true },
  { id: 'u-dev', firstName: 'Dev', lastName: 'Patel', email: 'dev.patel@example.com', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2024-05-30', emailVerified: true, idVerified: false },
  { id: 'u-om', firstName: 'Om', lastName: 'Prakash', email: 'om.prakash@example.com', roles: ['GUEST'], status: 'ACTIVE', joinedAt: '2025-01-09', emailVerified: true, idVerified: true },
  { id: 'u-kabir', firstName: 'Kabir', lastName: 'Bose', email: 'kabir.b@example.com', roles: ['GUEST'], status: 'SUSPENDED', joinedAt: '2024-09-12', emailVerified: true, idVerified: false },
  { id: 'h-farhan', firstName: 'Farhan', lastName: 'Ali', email: 'farhan@example.com', roles: ['GUEST', 'HOST'], status: 'ACTIVE', joinedAt: '2022-08-02', emailVerified: true, idVerified: true },
  { id: 'h-lakshmi', firstName: 'Lakshmi', lastName: 'Iyer', email: 'lakshmi@example.com', roles: ['GUEST', 'HOST'], status: 'ACTIVE', joinedAt: '2020-01-15', emailVerified: true, idVerified: true },
  { id: 'h-vikram', firstName: 'Vikram', lastName: 'Singh Rathore', email: 'vikram@example.com', roles: ['GUEST', 'HOST'], status: 'ACTIVE', joinedAt: '2019-11-23', emailVerified: true, idVerified: true },
  { id: 'h-anna', firstName: 'Anna', lastName: 'Thomas', email: 'anna@example.com', roles: ['GUEST', 'HOST'], status: 'ACTIVE', joinedAt: '2023-02-11', emailVerified: true, idVerified: true },
]

const g = (adults: number, children = 0): GuestCount => ({ adults, children, infants: 0, pets: 0 })

let n = 48200
function booking(p: {
  stayId: string
  guestId: string
  inDays: number
  nights: number
  guests: GuestCount
  status: BookingStatus
  message?: string
  createdDaysAgo?: number
  replyInHours?: number
  method?: 'CARD' | 'UPI'
  id?: string
}): Booking {
  const stay = stays.find((s) => s.id === p.stayId)!
  const checkIn = d(p.inDays)
  const checkOut = d(p.inDays + p.nights)
  const quote = computeQuote(stay, checkIn, checkOut, p.guests.adults + p.guests.children)
  const created = iso(-(p.createdDaysAgo ?? 10), 11, 20)
  const paymentStatus =
    p.status === 'REQUESTED' ? 'AUTHORISED'
    : p.status === 'DECLINED' || p.status === 'EXPIRED' ? 'VOIDED'
    : p.status === 'CANCELLED_BY_GUEST' ? 'PARTIALLY_REFUNDED'
    : p.status === 'CANCELLED_BY_HOST' ? 'REFUNDED'
    : 'CAPTURED'
  const timeline = [{ at: created, label: p.status === 'REQUESTED' ? 'Request sent' : 'Booked and paid' }]
  if (p.status === 'CONFIRMED' && !stay.availability.instantBook) timeline.push({ at: iso(-(p.createdDaysAgo ?? 10) + 1, 9), label: 'Host accepted' })
  if (p.status === 'COMPLETED') timeline.push({ at: iso(p.inDays + p.nights, 11), label: 'Stay completed' })
  if (p.status === 'CANCELLED_BY_GUEST') timeline.push({ at: iso(-3, 18, 5), label: 'You cancelled' })
  if (p.status === 'DECLINED') timeline.push({ at: iso(-(p.createdDaysAgo ?? 10) + 1, 9), label: 'Host declined' })
  return {
    id: p.id ?? `WH-${++n}`,
    stayId: stay.id,
    guestId: p.guestId,
    hostId: stay.hostId,
    checkIn,
    checkOut,
    guests: p.guests,
    status: p.status,
    payment: p.method === 'UPI' ? { status: paymentStatus, method: 'UPI', upiId: 'arjun@okaxis' } : { status: paymentStatus, method: 'CARD', last4: '4242' },
    quote,
    message: p.message,
    createdAt: created,
    replyBy: p.status === 'REQUESTED' ? new Date(Date.now() + (p.replyInHours ?? 20) * 3_600_000).toISOString() : undefined,
    refund:
      p.status === 'CANCELLED_BY_GUEST' ? { amount: Math.round(quote.total * 0.49), status: 'REFUNDED', at: iso(-2) }
      : p.status === 'CANCELLED_BY_HOST' ? { amount: quote.total, status: 'REFUNDED', at: iso(-6) }
      : undefined,
    cancelReason: p.status === 'CANCELLED_BY_GUEST' ? 'My plans changed' : undefined,
    declineReason: p.status === 'DECLINED' ? 'The dates do not work for me.' : undefined,
    reviewStatus: p.status === 'COMPLETED' ? 'ELIGIBLE' : undefined,
    timeline,
  }
}

export const bookings: Booking[] = [
  // Arjun, the demo guest
  booking({ id: 'WH-48213', stayId: 'casa-azul', guestId: 'u-arjun', inDays: 37, nights: 7, guests: g(3), status: 'CONFIRMED', message: 'We arrive around 16:00 by car.', createdDaysAgo: 4 }),
  booking({ stayId: 'beach-hut', guestId: 'u-arjun', inDays: 64, nights: 3, guests: g(2), status: 'REQUESTED', message: 'Is it OK if we arrive at 21:00?', createdDaysAgo: 0, replyInHours: 22, method: 'UPI' }),
  booking({ stayId: 'haveli-room', guestId: 'u-arjun', inDays: -12, nights: 3, guests: g(2), status: 'COMPLETED', createdDaysAgo: 60 }),
  booking({ stayId: 'coffee-cottage', guestId: 'u-arjun', inDays: -95, nights: 4, guests: g(2), status: 'COMPLETED', createdDaysAgo: 120 }),
  booking({ stayId: 'french-quarter', guestId: 'u-arjun', inDays: 20, nights: 4, guests: g(4), status: 'CANCELLED_BY_GUEST', createdDaysAgo: 30 }),
  booking({ stayId: 'alleppey-houseboat', guestId: 'u-arjun', inDays: 50, nights: 2, guests: g(2), status: 'DECLINED', createdDaysAgo: 8 }),
  // Meera's reservations (host view)
  booking({ stayId: 'casa-azul', guestId: 'u-rohan', inDays: 12, nights: 4, guests: g(4), status: 'REQUESTED', message: 'We are two couples from Pune. Can we use the pool in the evening?', createdDaysAgo: 0, replyInHours: 17 }),
  booking({ stayId: 'riverside-studio', guestId: 'u-sara', inDays: 20, nights: 2, guests: g(1), status: 'REQUESTED', message: 'I come for a yoga course at Tapovan. Can I check in at 12:00?', createdDaysAgo: 0, replyInHours: 22 }),
  booking({ stayId: 'casa-azul', guestId: 'u-anika', inDays: 0, nights: 3, guests: g(2), status: 'CONFIRMED', message: 'Arriving from Bengaluru on the morning flight.', createdDaysAgo: 21 }),
  booking({ stayId: 'riverside-studio', guestId: 'u-dev', inDays: -4, nights: 4, guests: g(1), status: 'CONFIRMED', createdDaysAgo: 30 }),
  booking({ stayId: 'casa-azul', guestId: 'u-om', inDays: 13, nights: 6, guests: g(2), status: 'CONFIRMED', createdDaysAgo: 14 }),
  booking({ stayId: 'beach-hut', guestId: 'u-sara', inDays: -30, nights: 5, guests: g(2), status: 'COMPLETED', createdDaysAgo: 70 }),
  booking({ stayId: 'casa-azul', guestId: 'u-kabir', inDays: -40, nights: 2, guests: g(2), status: 'CANCELLED_BY_HOST', createdDaysAgo: 80 }),
  booking({ id: 'WH-47702', stayId: 'casa-azul', guestId: 'u-om', inDays: 30, nights: 2, guests: g(2), status: 'CANCELLED_BY_GUEST', createdDaysAgo: 20 }),
]
// Refund for WH-47702 failed 3 times: admin overview shows it.
bookings[bookings.length - 1].refund = { amount: 9870, status: 'FAILED', at: iso(-1, 9) }

const reviewTexts: [string, string, number][] = [
  ['Priya', 'The pool is small but very clean. Meera sent clear directions and the lockbox worked at 23:00.', 5],
  ['Kabir', 'Quiet lane, good Wi-Fi for calls. The kitchen has everything for real cooking.', 5],
  ['Sana', 'Ten minutes to Anjuna by scooter. The photos match the place.', 5],
  ['Thomas', 'Fast replies. A small leak in bathroom 2 was fixed the same day.', 4],
  ['Ishaan', 'We came with our dog. The garden has a high wall, so she was safe.', 5],
  ['Leela', 'The beds are firm. Bring earplugs if roosters wake you.', 4],
  ['Marco', 'Best stay of our India trip. The cook made fish curry two nights in a row.', 5],
  ['Aditi', 'Clean, calm and close to everything. We will come back in the monsoon.', 5],
  ['Rahul', 'The Wi-Fi dropped twice during a storm. Meera reset the router in 10 minutes.', 4],
  ['Fatima', 'Lovely house. The road to the house is narrow, so a small car is better.', 5],
]

export const reviews: Review[] = stays.flatMap((s) =>
  s.reviewCount === 0
    ? []
    : reviewTexts.slice(0, Math.min(10, s.reviewCount)).map(([name, text, rating], i) => ({
        id: `r-${s.id}-${i}`,
        stayId: s.id,
        authorName: name,
        date: d(-14 - i * 23),
        rating,
        text: text.replace('Meera', hostFirst(s.hostId)),
        status: 'PUBLISHED' as const,
        hostReply: i === 3 ? 'Thank you. We changed the washer the same evening.' : undefined,
      })),
)
function hostFirst(id: string) {
  return { 'h-meera': 'Meera', 'h-farhan': 'Farhan', 'h-lakshmi': 'Lakshmi', 'h-vikram': 'Vikram', 'h-anna': 'Anna' }[id] ?? 'the host'
}

export const disputes: Dispute[] = [
  { id: 'D-2291', bookingId: 'WH-48210', openedBy: 'GUEST', openedByName: 'Sara Khan', category: 'NOT_AS_DESCRIBED', amount: 6420, status: 'AWAITING_PARTY', openedAt: iso(-1, 8), deadline: iso(0, 18), statements: [
    { by: 'GUEST', name: 'Sara Khan', at: iso(-1, 8), text: 'The listing says hot water, but the geyser did not work for 3 of 5 nights. I had cold showers in January.' },
    { by: 'ADMIN', name: 'Priya N.', at: iso(-1, 12), text: 'Meera, please send the repair bill or photos of the geyser by 18:00 tomorrow.' },
  ] },
  { id: 'D-2288', bookingId: 'WH-48201', openedBy: 'GUEST', openedByName: 'Om Prakash', category: 'REFUND', amount: 9870, status: 'OPEN', openedAt: iso(-2, 16), statements: [
    { by: 'GUEST', name: 'Om Prakash', at: iso(-2, 16), text: 'I cancelled 25 days before check-in. The app said I get ₹9,870 back. Nothing came after 10 days.' },
  ] },
  { id: 'D-2280', bookingId: 'WH-48212', openedBy: 'HOST', openedByName: 'Meera Kamat', category: 'OTHER', amount: 3000, status: 'OPEN', openedAt: iso(-1, 20), statements: [
    { by: 'HOST', name: 'Meera Kamat', at: iso(-1, 20), text: 'The guest broke a glass table on the veranda. Photos attached. Replacement cost is ₹3,000.' },
  ] },
  { id: 'D-2264', bookingId: 'WH-48204', openedBy: 'GUEST', openedByName: 'Arjun Rao', category: 'SAFETY', amount: 0, status: 'RESOLVED', openedAt: iso(-20, 10), statements: [
    { by: 'GUEST', name: 'Arjun Rao', at: iso(-20, 10), text: 'The balcony rail is loose.' },
    { by: 'HOST', name: 'Lakshmi Iyer', at: iso(-19, 9), text: 'A welder fixed the rail this morning. Photo attached.' },
  ], resolution: { kind: 'NONE', amount: 0, note: 'The host fixed the rail within 24 hours. No refund.' } },
]

export const flags: Flag[] = [
  { id: 'F-901', type: 'LISTING', targetId: 'desert-camp', targetLabel: 'Desert camp tent', reason: 'Photos found on another site', reporter: 'Image check', reports: 1, createdAt: iso(0, 1, 40), status: 'OPEN' },
  { id: 'F-899', type: 'REVIEW', targetId: 'r-casa-azul-5', targetLabel: 'Review by Leela on Casa Azul', reason: 'Personal data in the text', reporter: 'Meera Kamat', reports: 1, createdAt: iso(-1, 14), status: 'OPEN' },
  { id: 'F-897', type: 'USER', targetId: 'u-kabir', targetLabel: 'Kabir Bose', reason: 'Asked to pay outside WanderHost', reporter: 'Lakshmi Iyer', reports: 3, createdAt: iso(-2, 10), status: 'OPEN' },
  { id: 'F-896', type: 'PHOTO', targetId: 'p12', targetLabel: 'Photo 3 on Sea-view flat', reason: 'Shows a different building', reporter: 'Rohan Mehta', reports: 2, createdAt: iso(-2, 18), status: 'OPEN' },
  { id: 'F-893', type: 'REVIEW', targetId: 'r-haveli-room-2', targetLabel: 'Review by Sana on Lake-facing haveli room', reason: 'Rude words', reporter: 'Vikram Singh Rathore', reports: 1, createdAt: iso(-3, 9), status: 'OPEN' },
  { id: 'F-890', type: 'LISTING', targetId: 'jaipur-courtyard', targetLabel: 'Pink City courtyard suite', reason: 'Price outlier, 3× the area', reporter: 'Price check', reports: 1, createdAt: iso(-4, 7), status: 'OPEN' },
  { id: 'F-887', type: 'USER', targetId: 'u-dev', targetLabel: 'Dev Patel', reason: 'Fake ID photo', reporter: 'ID check', reports: 1, createdAt: iso(-5, 22), status: 'OPEN' },
]

export const audit: AuditEntry[] = [
  { id: 'A-1', at: iso(0, 9, 12), actor: 'Priya N.', action: 'REFUND_RETRY', target: 'WH-47702', reason: 'Provider timeout. Second retry.' },
  { id: 'A-2', at: iso(-1, 12, 3), actor: 'Priya N.', action: 'DISPUTE_ASK_DATA', target: 'D-2291', reason: 'Need proof of repair from host.' },
  { id: 'A-3', at: iso(-1, 10, 41), actor: 'Rahul S.', action: 'LISTING_REQUEST_CHANGES', target: 'Pine cabin with wood stove', reason: 'Photos too dark. Street address missing.' },
  { id: 'A-4', at: iso(-2, 17, 8), actor: 'Rahul S.', action: 'USER_SUSPEND', target: 'Kabir Bose', reason: 'Asked 3 hosts to pay outside WanderHost.' },
  { id: 'A-5', at: iso(-3, 11, 55), actor: 'Priya N.', action: 'LISTING_APPROVE', target: 'Garden room near Auroville', reason: 'All checks pass.' },
  { id: 'A-6', at: iso(-4, 15, 20), actor: 'Priya N.', action: 'REVIEW_HIDE', target: 'Review by Kabir on Sea-view flat', reason: 'Threat to the host.' },
  { id: 'A-7', at: iso(-6, 9, 2), actor: 'Rahul S.', action: 'ROLE_ADD_HOST', target: 'Anna Thomas', reason: 'Host registration done by phone with support.' },
  { id: 'A-8', at: iso(-9, 16, 44), actor: 'Priya N.', action: 'DISPUTE_RESOLVE', target: 'D-2264', reason: 'Host fixed the rail within 24 hours. No refund.' },
  { id: 'A-9', at: iso(-12, 13, 30), actor: 'Rahul S.', action: 'PASSWORD_RESET_FORCE', target: 'Dev Patel', reason: 'Login from 3 countries in 1 hour.' },
]

export const payouts: Payout[] = [
  { id: 'PO-7781', bookingId: 'WH-48209', guestName: 'Anika Sharma', stayTitle: 'Casa Azul', amount: 21_520, status: 'SCHEDULED', date: d(1) },
  { id: 'PO-7779', bookingId: 'WH-48210', guestName: 'Dev Patel', stayTitle: 'Riverside studio', amount: 12_140, status: 'ON_HOLD', date: d(-3) },
  { id: 'PO-7770', bookingId: 'WH-48212', guestName: 'Sara Khan', stayTitle: 'Beach hut', amount: 18_430, status: 'PAID', date: d(-29) },
  { id: 'PO-7764', bookingId: 'WH-48190', guestName: 'Kiran Desai', stayTitle: 'Casa Azul', amount: 41_880, status: 'PAID', date: d(-33) },
  { id: 'PO-7752', bookingId: 'WH-48177', guestName: 'Nina Roy', stayTitle: 'Pine cabin', amount: 28_350, status: 'PAID', date: d(-41) },
  { id: 'PO-7741', bookingId: 'WH-48160', guestName: 'Aman Gill', stayTitle: 'Casa Azul', amount: 62_000, status: 'PAID', date: d(-48) },
]
