import type { Host, Photo, Stay } from '@/lib/types'
import { addDays, today } from '@/lib/format'

/** All demo dates are relative to the real today, so the demo never goes stale. */
export const T = today()
export const d = (n: number) => addDays(T, n)
const iso = (n: number, h = 10, m = 0) => {
  const x = new Date()
  x.setDate(x.getDate() + n)
  x.setHours(h, m, 0, 0)
  return x.toISOString()
}
export { iso }

const TINTS = ['#B8C2CF', '#CDBFA8', '#A9B7AE', '#C9B2A6', '#B4B9C9', '#D1C6B1', '#A6B4BF', '#C2B9A2']
let pid = 0
function photos(captions: string[], offset = 0): Photo[] {
  return captions.map((caption, i) => ({ id: `p${++pid}`, caption, tint: TINTS[(i + offset) % TINTS.length] }))
}

const base = {
  rules: { checkInAfter: '14:00', checkOutBefore: '11:00', maxGuests: 4, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
  availability: { instantBook: true, minNights: 2, maxNights: 28, noticeDays: 1, windowMonths: 12 },
  status: 'PUBLISHED' as const,
  createdAt: '2025-03-02T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
}

/** Blocked days near today, so calendars show booked dates. */
const blockedA = [3, 4, 5, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 37, 38, 39].map(d)

export const hosts: Host[] = [
  { id: 'h-meera', firstName: 'Meera', lastName: 'Kamat', joinedAt: '2021-04-10', responseRate: 100, responseTime: 'about an hour', languages: ['English', 'Hindi', 'Konkani'], about: 'I grew up in Assagao and restored this house with my father. I live five minutes away and I answer fast.', verified: ['Email', 'Phone', 'Government ID'], listingIds: ['casa-azul', 'riverside-studio', 'pine-cabin', 'beach-hut'], avatarTint: '#C9B2A6' },
  { id: 'h-farhan', firstName: 'Farhan', lastName: 'Ali', joinedAt: '2022-08-02', responseRate: 96, responseTime: 'a few hours', languages: ['English', 'Hindi'], about: 'Architect in Mumbai. I host the flat I grew up in.', verified: ['Email', 'Phone', 'Government ID'], listingIds: ['sea-view-flat'], avatarTint: '#A9B7AE' },
  { id: 'h-lakshmi', firstName: 'Lakshmi', lastName: 'Iyer', joinedAt: '2020-01-15', responseRate: 98, responseTime: 'about an hour', languages: ['English', 'Tamil', 'French'], about: 'Third generation in White Town. I like to give guests a map of my favourite bakeries.', verified: ['Email', 'Phone', 'Government ID'], listingIds: ['french-quarter', 'auroville-room'], avatarTint: '#B4B9C9' },
  { id: 'h-vikram', firstName: 'Vikram', lastName: 'Singh Rathore', joinedAt: '2019-11-23', responseRate: 94, responseTime: 'a few hours', languages: ['English', 'Hindi', 'Rajasthani'], about: 'Our family haveli is 200 years old. Two rooms face the lake.', verified: ['Email', 'Phone', 'Government ID'], listingIds: ['haveli-room', 'jaipur-courtyard', 'desert-camp'], avatarTint: '#CDBFA8' },
  { id: 'h-anna', firstName: 'Anna', lastName: 'Thomas', joinedAt: '2023-02-11', responseRate: 100, responseTime: 'about an hour', languages: ['English', 'Malayalam'], about: 'We grow pepper and coffee on the estate. Breakfast comes from the garden.', verified: ['Email', 'Phone'], listingIds: ['coffee-cottage', 'alleppey-houseboat', 'munnar-tea'], avatarTint: '#D1C6B1' },
]

type StayIn = Omit<Stay, 'rules' | 'availability' | 'status' | 'createdAt' | 'updatedAt' | 'blocked'> &
  Partial<Pick<Stay, 'rules' | 'availability' | 'status' | 'blocked'>>
function stay(s: StayIn): Stay {
  // Drawn sample images from scripts/art/generate.mjs (no stock photos).
  const photos = s.photos.map((p, i) => ({ ...p, url: `/images/stays/${s.id}/${i + 1}.svg` }))
  return { ...base, ...s, photos, rules: { ...base.rules, ...s.rules }, availability: { ...base.availability, ...s.availability }, blocked: s.blocked ?? [] }
}

export const stays: Stay[] = [
  stay({
    id: 'casa-azul', hostId: 'h-meera', title: 'Casa Azul, villa with plunge pool', type: 'VILLA', typeLabel: 'Entire villa',
    area: 'Assagao', region: 'North Goa', city: 'Goa',
    description: 'A two-bedroom Portuguese-style villa on a quiet lane. The 3 × 2 m plunge pool sits in a shaded garden. Anjuna beach is 4 km away.\n\nThe house has thick laterite walls, so the rooms stay cool in the afternoon. The kitchen has a gas hob, an oven and a fridge with a water filter. A cook can come in the morning for ₹600 a day. Tell Meera two days before.',
    guests: 6, bedrooms: 2, beds: 3, baths: 2,
    amenities: ['Wi-Fi, 100 Mbps', 'Private plunge pool', 'Full kitchen', 'Air conditioning', 'Parking for 2 cars', 'Desk for work', 'Washing machine', 'Hot water', 'Ceiling fans', 'Power backup', 'Garden', 'Outdoor shower', 'Iron', 'Hair dryer', 'First aid kit', 'Fire extinguisher'],
    highlights: [
      { title: 'Self check-in', text: 'Lockbox at the gate. You get the code 48 hours before arrival.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
      { title: 'Meera replies in about an hour', text: 'She hosts 4 places in Goa, Rishikesh and Manali.' },
    ],
    photos: photos(['Pool and garden, late afternoon', 'Living room', 'Bedroom 1', 'Kitchen', 'Balcony', 'Bedroom 2', 'Bathroom with outdoor shower', 'Front gate on the lane']),
    pricing: { baseRate: 6400, cleaningFee: 1200, extraGuestFee: 500, guestsIncluded: 2, weeklyDiscountPct: 10, monthlyDiscountPct: 20 },
    rules: { checkInAfter: '14:00', checkOutBefore: '11:00', maxGuests: 6, petsAllowed: 1, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
    cancellation: 'MODERATE', rating: 4.91, reviewCount: 128,
    ratings: { cleanliness: 4.9, accuracy: 4.9, checkIn: 5.0, communication: 4.9, location: 4.8, value: 4.7 },
    map: { x: 0.28, y: 0.24, lat: 15.6, lng: 73.78 }, blocked: blockedA,
  }),
  stay({
    id: 'sea-view-flat', hostId: 'h-farhan', title: 'Sea-view flat with balcony', type: 'FLAT', typeLabel: 'Entire flat',
    area: 'Candolim', region: 'North Goa', city: 'Goa',
    description: 'A bright flat on the fourth floor with a balcony over the sea. The building has a lift and a guard at night. Candolim beach is a 6-minute walk.',
    guests: 4, bedrooms: 2, beds: 2, baths: 2,
    amenities: ['Wi-Fi, 60 Mbps', 'Sea view', 'Full kitchen', 'Air conditioning', 'Lift', 'Parking for 1 car', 'Washing machine', 'Hot water', 'Power backup'],
    highlights: [
      { title: 'Sea view', text: 'You see the sea from the balcony and both bedrooms.' },
      { title: 'Flexible cancellation', text: 'Full refund until 1 day before check-in.' },
      { title: 'Farhan replies in a few hours', text: 'He lives in Mumbai. A caretaker lives in the building.' },
    ],
    photos: photos(['Balcony over the sea', 'Living room', 'Main bedroom', 'Kitchen', 'Second bedroom'], 1),
    pricing: { baseRate: 4800, weekendRate: 5400, cleaningFee: 900, extraGuestFee: 400, guestsIncluded: 2, weeklyDiscountPct: 8, monthlyDiscountPct: 15 },
    cancellation: 'FLEXIBLE', rating: 4.69, reviewCount: 61,
    ratings: { cleanliness: 4.7, accuracy: 4.6, checkIn: 4.8, communication: 4.7, location: 4.9, value: 4.5 },
    map: { x: 0.12, y: 0.42, lat: 15.52, lng: 73.76 },
  }),
  stay({
    id: 'beach-hut', hostId: 'h-meera', title: 'Beach hut, steps from the sand', type: 'HUT', typeLabel: 'Entire hut',
    area: 'Agonda', region: 'South Goa', city: 'Goa',
    description: 'A wooden hut on stilts at the quiet end of Agonda beach. You hear the sea all night. The hut has a fan, a mosquito net and a private bathroom with hot water.',
    guests: 2, bedrooms: 1, beds: 1, baths: 1,
    amenities: ['Wi-Fi, 20 Mbps', 'Beach access', 'Ceiling fans', 'Hot water', 'Mosquito net', 'Hammock'],
    highlights: [
      { title: 'On the beach', text: 'The sand starts at your steps.' },
      { title: 'Host approves requests', text: 'Meera replies in 24 hours at most.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
    ],
    photos: photos(['Hut from the beach', 'Inside the hut', 'Bathroom', 'Hammock on the deck', 'Sunset from the steps'], 2),
    pricing: { baseRate: 3500, cleaningFee: 600, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 10, monthlyDiscountPct: 15 },
    rules: { checkInAfter: '13:00', checkOutBefore: '10:00', maxGuests: 2, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
    availability: { instantBook: false, minNights: 2, maxNights: 21, noticeDays: 2, windowMonths: 6 },
    cancellation: 'MODERATE', rating: 4.8, reviewCount: 88,
    ratings: { cleanliness: 4.7, accuracy: 4.8, checkIn: 4.9, communication: 5.0, location: 5.0, value: 4.6 },
    map: { x: 0.86, y: 0.82, lat: 15.04, lng: 73.98 },
  }),
  stay({
    id: 'haveli-room', hostId: 'h-vikram', title: 'Lake-facing haveli room', type: 'ROOM', typeLabel: 'Room in a heritage home',
    area: 'Old City', region: 'Udaipur', city: 'Udaipur',
    description: 'A painted room on the second floor of a 200-year-old haveli. The window looks over Lake Pichola. Breakfast on the roof is in the price.',
    guests: 2, bedrooms: 1, beds: 1, baths: 1,
    amenities: ['Wi-Fi, 40 Mbps', 'Lake view', 'Breakfast', 'Air conditioning', 'Roof terrace', 'Hot water'],
    highlights: [
      { title: 'Breakfast included', text: 'Served on the roof from 08:00 to 10:00.' },
      { title: 'Strict cancellation', text: 'Full refund until 14 days before check-in.' },
      { title: 'Vikram replies in a few hours', text: 'His family lives on the ground floor.' },
    ],
    photos: photos(['Room with lake window', 'Roof terrace at sunrise', 'Painted ceiling', 'Bathroom', 'Courtyard'], 3),
    pricing: { baseRate: 3800, weekendRate: 4200, cleaningFee: 500, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 5, monthlyDiscountPct: 10 },
    rules: { checkInAfter: '12:00', checkOutBefore: '11:00', maxGuests: 2, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
    cancellation: 'STRICT', rating: 4.78, reviewCount: 211,
    ratings: { cleanliness: 4.8, accuracy: 4.7, checkIn: 4.8, communication: 4.9, location: 5.0, value: 4.6 },
    map: { x: 0.5, y: 0.5, lat: 24.57, lng: 73.68 },
  }),
  stay({
    id: 'french-quarter', hostId: 'h-lakshmi', title: 'French Quarter townhouse', type: 'TOWNHOUSE', typeLabel: 'Entire townhouse',
    area: 'White Town', region: 'Puducherry', city: 'Puducherry',
    description: 'A yellow townhouse with green shutters, two streets from the promenade. The courtyard has a frangipani tree and a long table for dinner.',
    guests: 6, bedrooms: 3, beds: 3, baths: 2,
    amenities: ['Wi-Fi, 100 Mbps', 'Courtyard', 'Full kitchen', 'Air conditioning', 'Bicycles', 'Washing machine', 'Hot water', 'Desk for work'],
    highlights: [
      { title: 'Two bicycles', text: 'Ride to the promenade in 3 minutes.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
      { title: 'Lakshmi replies in about an hour', text: 'She lives on the next street.' },
    ],
    photos: photos(['Courtyard with frangipani', 'Front door on the street', 'Living room', 'Bedroom 1', 'Kitchen', 'Bedroom 2'], 4),
    pricing: { baseRate: 5600, weekendRate: 6200, cleaningFee: 1000, extraGuestFee: 500, guestsIncluded: 4, weeklyDiscountPct: 10, monthlyDiscountPct: 20 },
    rules: { checkInAfter: '14:00', checkOutBefore: '11:00', maxGuests: 6, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
    cancellation: 'MODERATE', rating: 4.83, reviewCount: 57,
    ratings: { cleanliness: 4.9, accuracy: 4.8, checkIn: 4.8, communication: 4.9, location: 4.9, value: 4.7 },
    map: { x: 0.62, y: 0.3, lat: 11.93, lng: 79.83 },
  }),
  stay({
    id: 'riverside-studio', hostId: 'h-meera', title: 'Riverside studio near Tapovan', type: 'STUDIO', typeLabel: 'Entire studio',
    area: 'Tapovan', region: 'Rishikesh', city: 'Rishikesh',
    description: 'A quiet studio with a view of the Ganga. Yoga schools and cafes are a 5-minute walk. The roof has space for morning practice.',
    guests: 2, bedrooms: 0, beds: 1, baths: 1,
    amenities: ['Wi-Fi, 50 Mbps', 'River view', 'Kitchenette', 'Hot water', 'Roof terrace', 'Yoga mats', 'Desk for work'],
    highlights: [
      { title: 'River view', text: 'You see the Ganga from the bed.' },
      { title: 'Flexible cancellation', text: 'Full refund until 1 day before check-in.' },
      { title: 'Good for long stays', text: '20% off for 28 nights or more.' },
    ],
    photos: photos(['Studio with river window', 'Roof terrace', 'Kitchenette', 'Bathroom'], 5),
    pricing: { baseRate: 2900, cleaningFee: 400, extraGuestFee: 300, guestsIncluded: 1, weeklyDiscountPct: 10, monthlyDiscountPct: 20 },
    rules: { checkInAfter: '12:00', checkOutBefore: '10:00', maxGuests: 2, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 06:00' },
    cancellation: 'FLEXIBLE', rating: 4.72, reviewCount: 143,
    ratings: { cleanliness: 4.8, accuracy: 4.7, checkIn: 4.7, communication: 4.8, location: 4.9, value: 4.6 },
    map: { x: 0.4, y: 0.66, lat: 30.13, lng: 78.32 },
  }),
  stay({
    id: 'coffee-cottage', hostId: 'h-anna', title: 'Coffee estate cottage', type: 'COTTAGE', typeLabel: 'Entire cottage',
    area: 'Madikeri', region: 'Coorg', city: 'Coorg',
    description: 'A stone cottage in the middle of a working coffee estate. Walk the estate trails in the morning and sit by the fire at night.',
    guests: 4, bedrooms: 2, beds: 2, baths: 1,
    amenities: ['Wi-Fi, 30 Mbps', 'Fireplace', 'Breakfast', 'Estate walks', 'Parking for 2 cars', 'Hot water', 'Garden'],
    highlights: [
      { title: 'Estate breakfast', text: 'Fresh coffee and akki roti each morning.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
      { title: 'Anna replies in about an hour', text: 'Her family runs the estate.' },
    ],
    photos: photos(['Cottage in the coffee', 'Fireplace', 'Bedroom', 'Veranda', 'Estate trail'], 6),
    pricing: { baseRate: 4200, cleaningFee: 800, extraGuestFee: 400, guestsIncluded: 2, weeklyDiscountPct: 10, monthlyDiscountPct: 15 },
    cancellation: 'MODERATE', rating: 4.86, reviewCount: 74,
    ratings: { cleanliness: 4.9, accuracy: 4.9, checkIn: 4.8, communication: 5.0, location: 4.7, value: 4.8 },
    map: { x: 0.2, y: 0.74, lat: 12.42, lng: 75.74 },
  }),
  stay({
    id: 'pine-cabin', hostId: 'h-meera', title: 'Pine cabin with wood stove', type: 'CABIN', typeLabel: 'Entire cabin',
    area: 'Old Manali', region: 'Manali', city: 'Manali',
    description: 'A pine cabin above Old Manali with a wood stove and a view of the snow peaks. The road ends 200 m below. Carry light bags.',
    guests: 4, bedrooms: 1, beds: 2, baths: 1,
    amenities: ['Wi-Fi, 25 Mbps', 'Wood stove', 'Mountain view', 'Kitchenette', 'Hot water', 'Heater'],
    highlights: [
      { title: 'Wood stove', text: 'Wood is in the price. The cabin stays warm at −5 °C.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
      { title: 'Short walk up', text: 'The road ends 200 m below the cabin.' },
    ],
    photos: photos(['Cabin in the pines', 'Wood stove', 'Loft bed', 'View of the peaks'], 7),
    pricing: { baseRate: 5100, weekendRate: 5600, cleaningFee: 700, extraGuestFee: 400, guestsIncluded: 2, weeklyDiscountPct: 10, monthlyDiscountPct: 15 },
    cancellation: 'MODERATE', rating: 4.89, reviewCount: 39,
    ratings: { cleanliness: 4.9, accuracy: 4.9, checkIn: 4.8, communication: 4.9, location: 4.9, value: 4.8 },
    map: { x: 0.7, y: 0.12, lat: 32.25, lng: 77.18 },
    status: 'CHANGES_REQUESTED',
  }),
  stay({
    id: 'jaipur-courtyard', hostId: 'h-vikram', title: 'Pink City courtyard suite', type: 'ROOM', typeLabel: 'Suite in a heritage home',
    area: 'Bani Park', region: 'Jaipur', city: 'Jaipur',
    description: 'A large suite around a blue-tiled courtyard. The old city gates are 10 minutes away by auto.',
    guests: 3, bedrooms: 1, beds: 2, baths: 1,
    amenities: ['Wi-Fi, 50 Mbps', 'Courtyard', 'Breakfast', 'Air conditioning', 'Parking for 1 car', 'Hot water'],
    highlights: [
      { title: 'Breakfast included', text: 'Served in the courtyard.' },
      { title: 'Strict cancellation', text: 'Full refund until 14 days before check-in.' },
      { title: 'Vikram replies in a few hours', text: 'His cousin runs this house.' },
    ],
    photos: photos(['Blue-tiled courtyard', 'Suite', 'Bathroom', 'Roof at dusk'], 0),
    pricing: { baseRate: 3400, cleaningFee: 400, extraGuestFee: 600, guestsIncluded: 2, weeklyDiscountPct: 5, monthlyDiscountPct: 10 },
    cancellation: 'STRICT', rating: 4.64, reviewCount: 96,
    ratings: { cleanliness: 4.6, accuracy: 4.6, checkIn: 4.7, communication: 4.7, location: 4.6, value: 4.7 },
    map: { x: 0.55, y: 0.18, lat: 26.93, lng: 75.79 },
  }),
  stay({
    id: 'alleppey-houseboat', hostId: 'h-anna', title: 'Backwater houseboat, one bedroom', type: 'HOUSE', typeLabel: 'Entire houseboat',
    area: 'Alleppey', region: 'Kerala', city: 'Alleppey',
    description: 'A small kettuvallam with one bedroom, a deck and a crew of two. The boat moves by day and moors at a village each night. All meals are in the price.',
    guests: 2, bedrooms: 1, beds: 1, baths: 1,
    amenities: ['All meals', 'Air conditioning at night', 'Deck', 'Crew of two', 'Hot water'],
    highlights: [
      { title: 'All meals included', text: 'Kerala lunch, tea and dinner on board.' },
      { title: 'Host approves requests', text: 'Anna replies in 24 hours at most.' },
      { title: 'Strict cancellation', text: 'Full refund until 14 days before check-in.' },
    ],
    photos: photos(['Houseboat on the backwater', 'Deck', 'Bedroom', 'Lunch on board'], 2),
    pricing: { baseRate: 8900, cleaningFee: 0, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 0, monthlyDiscountPct: 0 },
    rules: { checkInAfter: '12:00', checkOutBefore: '09:00', maxGuests: 2, petsAllowed: 0, partiesAllowed: false, smokingAllowed: false },
    availability: { instantBook: false, minNights: 1, maxNights: 3, noticeDays: 3, windowMonths: 6 },
    cancellation: 'STRICT', rating: 4.95, reviewCount: 42,
    ratings: { cleanliness: 4.9, accuracy: 5.0, checkIn: 4.9, communication: 5.0, location: 5.0, value: 4.9 },
    map: { x: 0.33, y: 0.86, lat: 9.49, lng: 76.33 },
  }),
  stay({
    id: 'auroville-room', hostId: 'h-lakshmi', title: 'Garden room near Auroville', type: 'ROOM', typeLabel: 'Room in a guest house',
    area: 'Auroville', region: 'Puducherry', city: 'Puducherry',
    description: 'A simple room with a private veranda in a large garden. Cycle paths go to the Matrimandir.',
    guests: 2, bedrooms: 1, beds: 1, baths: 1,
    amenities: ['Wi-Fi, 30 Mbps', 'Garden', 'Bicycles', 'Ceiling fans', 'Hot water'],
    highlights: [
      { title: 'Bicycles', text: 'Two bicycles for guests.' },
      { title: 'Flexible cancellation', text: 'Full refund until 1 day before check-in.' },
      { title: 'New place', text: 'This stay has fewer than 3 reviews.' },
    ],
    photos: photos(['Veranda in the garden', 'Room', 'Bathroom'], 3),
    pricing: { baseRate: 1900, cleaningFee: 300, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 10, monthlyDiscountPct: 25 },
    cancellation: 'FLEXIBLE', rating: null, reviewCount: 2,
    map: { x: 0.74, y: 0.4, lat: 12.0, lng: 79.81 },
  }),
  stay({
    id: 'munnar-tea', hostId: 'h-anna', title: 'Tea garden bungalow', type: 'HOUSE', typeLabel: 'Entire bungalow',
    area: 'Chinnakanal', region: 'Munnar', city: 'Munnar',
    description: 'A planter bungalow from 1930 on a hill of tea. Three bedrooms, a long veranda and a cook who makes appam in the morning.',
    guests: 8, bedrooms: 3, beds: 4, baths: 3,
    amenities: ['Wi-Fi, 30 Mbps', 'Breakfast', 'Fireplace', 'Garden', 'Parking for 3 cars', 'Hot water', 'Cook on site'],
    highlights: [
      { title: 'Cook on site', text: 'Breakfast in the price. Dinner on request.' },
      { title: 'Moderate cancellation', text: 'Full refund until 5 days before check-in.' },
      { title: 'Big groups', text: 'Room for 8 guests.' },
    ],
    photos: photos(['Bungalow in the tea', 'Veranda', 'Living room', 'Bedroom 1', 'Dining room'], 4),
    pricing: { baseRate: 9800, weekendRate: 11200, cleaningFee: 1500, extraGuestFee: 700, guestsIncluded: 6, weeklyDiscountPct: 12, monthlyDiscountPct: 20 },
    rules: { checkInAfter: '14:00', checkOutBefore: '11:00', maxGuests: 8, petsAllowed: 2, partiesAllowed: false, smokingAllowed: false, quietHours: '22:00 to 07:00' },
    cancellation: 'MODERATE', rating: 4.88, reviewCount: 66,
    ratings: { cleanliness: 4.9, accuracy: 4.9, checkIn: 4.8, communication: 4.9, location: 4.9, value: 4.8 },
    map: { x: 0.48, y: 0.78, lat: 10.05, lng: 77.17 },
  }),
  stay({
    id: 'desert-camp', hostId: 'h-vikram', title: 'Desert camp tent', type: 'HUT', typeLabel: 'Tent in a camp',
    area: 'Sam', region: 'Jaisalmer', city: 'Jaisalmer',
    description: 'A canvas tent with a real bed and a bathroom, 40 km into the Thar. Dinner by the fire and a camel ride at dawn.',
    guests: 2, bedrooms: 1, beds: 1, baths: 1,
    amenities: ['All meals', 'Camel ride', 'Hot water', 'Fire pit'],
    highlights: [
      { title: 'All meals included', text: 'Dinner by the fire, breakfast at dawn.' },
      { title: 'Strict cancellation', text: 'Full refund until 14 days before check-in.' },
      { title: 'Under review', text: 'An admin checks this listing now.' },
    ],
    photos: photos(['Tent at dusk', 'Inside the tent', 'Fire pit'], 5),
    pricing: { baseRate: 4500, cleaningFee: 0, extraGuestFee: 0, guestsIncluded: 2, weeklyDiscountPct: 0, monthlyDiscountPct: 0 },
    cancellation: 'STRICT', rating: null, reviewCount: 0,
    map: { x: 0.1, y: 0.2, lat: 26.84, lng: 70.5 },
    status: 'PENDING_REVIEW',
  }),
]

/** Popular places for the home page and location autocomplete. */
export const destinations = [
  { name: 'North Goa', city: 'Goa' },
  { name: 'South Goa', city: 'Goa' },
  { name: 'Coorg', city: 'Coorg' },
  { name: 'Udaipur', city: 'Udaipur' },
  { name: 'Manali', city: 'Manali' },
  { name: 'Puducherry', city: 'Puducherry' },
  { name: 'Rishikesh', city: 'Rishikesh' },
  { name: 'Kerala', city: 'Alleppey' },
  { name: 'Munnar', city: 'Munnar' },
  { name: 'Jaipur', city: 'Jaipur' },
  { name: 'Jaisalmer', city: 'Jaisalmer' },
]
