/**
 * Listing rules shared by the host editor (instant feedback) and the mock API
 * (the real check, as Spring Boot will do). Pure functions, no React.
 */
import type { CancellationPolicy, Photo, PropertyType, Stay } from '@/lib/types'

/** Stay with the extra fields the host editor stores. */
export type HostStay = Stay & {
  /** Full street address. Guests see it after they book. */
  address?: string
  /** Private notes per blocked day. Key: 'YYYY-MM-DD'. */
  blockNotes?: Record<string, string>
}

export const STEPS = [
  { n: 1, label: 'Basics', short: 'basics' },
  { n: 2, label: 'Location', short: 'location' },
  { n: 3, label: 'Amenities', short: 'amenities' },
  { n: 4, label: 'Photos', short: 'photos' },
  { n: 5, label: 'Pricing', short: 'pricing' },
  { n: 6, label: 'Availability', short: 'availability' },
  { n: 7, label: 'Rules and policy', short: 'rules' },
  { n: 8, label: 'Review and submit', short: 'review' },
] as const

export const TYPE_OPTIONS: { value: PropertyType; label: string }[] = [
  { value: 'VILLA', label: 'Entire villa' },
  { value: 'HOUSE', label: 'Entire house' },
  { value: 'FLAT', label: 'Entire flat' },
  { value: 'STUDIO', label: 'Entire studio' },
  { value: 'COTTAGE', label: 'Entire cottage' },
  { value: 'CABIN', label: 'Entire cabin' },
  { value: 'HUT', label: 'Entire hut' },
  { value: 'TOWNHOUSE', label: 'Entire townhouse' },
  { value: 'ROOM', label: 'Private room' },
]

export function typeLabel(t: PropertyType): string {
  return TYPE_OPTIONS.find((o) => o.value === t)?.label ?? 'Entire place'
}

export const AMENITY_GROUPS: { label: string; items: string[] }[] = [
  { label: 'Basics', items: ['Wi-Fi, 50 Mbps', 'Hot water', 'Ceiling fans', 'Air conditioning', 'Heater', 'Power backup', 'Washing machine', 'Iron', 'Hair dryer'] },
  { label: 'Kitchen and food', items: ['Full kitchen', 'Kitchenette', 'Breakfast', 'Cook on request', 'Water filter'] },
  { label: 'Outdoors and views', items: ['Private plunge pool', 'Garden', 'Balcony', 'Roof terrace', 'Mountain view', 'Sea view', 'Beach access', 'Hammock'] },
  { label: 'Work and parking', items: ['Desk for work', 'Parking for 1 car', 'Parking for 2 cars', 'Lift'] },
  { label: 'Safety', items: ['First aid kit', 'Fire extinguisher', 'Smoke alarm', 'Mosquito net', 'Lockbox check-in'] },
]

export const PHOTO_RULES = {
  min: 5,
  max: 40,
  maxBytes: 10 * 1024 * 1024,
  minWidth: 1024,
  types: ['image/jpeg', 'image/png', 'image/webp'],
  typeText: 'JPG, PNG or WEBP',
}

export const POLICY_OPTIONS: { value: CancellationPolicy; title: string; line: string }[] = [
  { value: 'FLEXIBLE', title: 'Flexible', line: 'Guests get all their money back until 1 day before check-in.' },
  { value: 'MODERATE', title: 'Moderate', line: 'Guests get all their money back until 5 days before check-in.' },
  { value: 'STRICT', title: 'Strict', line: 'Guests get all their money back until 14 days before check-in.' },
]

export const DECLINE_REASONS = [
  'The dates do not work for me',
  'The group is too big',
  'The guest asked for something I do not allow',
  'Something else',
]

export const CANCEL_REASONS = ['I must repair the place', 'I have an emergency', 'The place is no longer free', 'Something else']

export const HOST_CANCEL_FEE = 2000

export type Errors = Record<string, string>

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n)
const isTime = (s: unknown) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

/** Check the data of one step. Returns field → message. Empty object means valid. */
export function validateStep(step: number, d: Record<string, unknown>): Errors {
  const e: Errors = {}
  const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string).trim() : '')
  const range = (k: string, lo: number, hi: number, msg: string) => {
    const v = d[k]
    if (!isInt(v) || v < lo || v > hi) e[k] = msg
  }
  switch (step) {
    case 1: {
      const t = str('title').length
      if (t < 10 || t > 80) e.title = `Write a title of 10 to 80 characters. Now: ${t}.`
      if (!TYPE_OPTIONS.some((o) => o.value === d.type)) e.type = 'Pick the type of place.'
      const n = str('description').length
      if (n < 100) e.description = `Write at least 100 characters. Now: ${n}.`
      else if (n > 4000) e.description = `Use 4,000 characters at most. Now: ${n}.`
      range('guests', 1, 16, 'Pick 1 to 16 guests.')
      range('bedrooms', 0, 20, 'Pick 0 to 20 bedrooms. Use 0 for a studio.')
      range('beds', 1, 30, 'Pick 1 to 30 beds.')
      range('baths', 1, 20, 'Pick 1 to 20 baths.')
      break
    }
    case 2: {
      if (str('address').length < 8) e.address = 'Add the full street address. Guests get it after they book.'
      if (str('area').length < 2) e.area = 'Enter the area guests see, for example Assagao.'
      if (str('region').length < 2) e.region = 'Enter the region, for example North Goa.'
      if (str('city').length < 2) e.city = 'Enter the city or town.'
      break
    }
    case 3: {
      const a = Array.isArray(d.amenities) ? d.amenities.length : 0
      if (a < 3) e.amenities = `Pick at least 3 amenities. You picked ${a}.`
      break
    }
    case 4: {
      const p = Array.isArray(d.photos) ? d.photos.length : 0
      if (p < PHOTO_RULES.min) e.photos = `Add ${PHOTO_RULES.min - p} more ${PHOTO_RULES.min - p === 1 ? 'photo' : 'photos'}. You have ${p} of ${PHOTO_RULES.min}.`
      else if (p > PHOTO_RULES.max) e.photos = `Use ${PHOTO_RULES.max} photos at most. You have ${p}.`
      break
    }
    case 5: {
      const money = (k: string, optional: boolean) => {
        const v = d[k]
        if (v === undefined || v === null || v === '') {
          if (!optional) e[k] = 'Enter an amount in rupees.'
          return
        }
        if (!isInt(v)) e[k] = 'Enter a whole number of rupees.'
        else if (optional ? v <= 0 : v <= 0) e[k] = 'Enter an amount above ₹0.'
        else if (v > 500_000) e[k] = 'Enter ₹5,00,000 or less.'
      }
      money('baseRate', false)
      money('weekendRate', true)
      const fee = (k: string) => {
        const v = d[k]
        if (!isInt(v)) e[k] = 'Enter a whole number. Use 0 for no fee.'
        else if (v < 0) e[k] = 'Enter 0 or more.'
        else if (v > 100_000) e[k] = 'Enter ₹1,00,000 or less.'
      }
      fee('cleaningFee')
      fee('extraGuestFee')
      range('guestsIncluded', 1, 16, 'Pick 1 to 16 guests.')
      const pct = (k: string) => {
        const v = d[k]
        if (!isInt(v) || v < 0) e[k] = 'Enter 0 or more. Use 0 for no discount.'
        else if (v > 90) e[k] = 'A discount of more than 90% is not allowed. Enter 90 or less.'
      }
      pct('weeklyDiscountPct')
      pct('monthlyDiscountPct')
      break
    }
    case 6: {
      range('minNights', 1, 30, 'Pick 1 to 30 nights.')
      range('maxNights', 1, 365, 'Pick 1 to 365 nights.')
      if (!e.minNights && !e.maxNights && (d.maxNights as number) < (d.minNights as number)) e.maxNights = 'The maximum must be the same as the minimum or more.'
      range('noticeDays', 0, 30, 'Pick 0 to 30 days.')
      range('windowMonths', 1, 24, 'Pick 1 to 24 months.')
      if (!isTime(d.checkInAfter)) e.checkInAfter = 'Enter a time like 14:00.'
      if (!isTime(d.checkOutBefore)) e.checkOutBefore = 'Enter a time like 11:00.'
      break
    }
    case 7: {
      range('petsAllowed', 0, 5, 'Pick 0 to 5 pets.')
      if (!['FLEXIBLE', 'MODERATE', 'STRICT'].includes(d.cancellation as string)) e.cancellation = 'Pick a cancellation policy.'
      if (str('extra').length > 500) e.extra = 'Use 500 characters at most.'
      const q = str('quietHours')
      if (q && !/^([01]\d|2[0-3]):[0-5]\d to ([01]\d|2[0-3]):[0-5]\d$/.test(q)) e.quietHours = 'Write the hours like 22:00 to 07:00.'
      break
    }
  }
  return e
}

/** The data of a step, read from a stay. Used by the editor and by the check before submit. */
export function stepData(stay: HostStay, step: number): Record<string, unknown> {
  switch (step) {
    case 1:
      return { title: stay.title, type: stay.type, description: stay.description, guests: stay.guests, bedrooms: stay.bedrooms, beds: stay.beds, baths: stay.baths }
    case 2:
      return { address: stay.address ?? '', area: stay.area, region: stay.region, city: stay.city, map: stay.map }
    case 3:
      return { amenities: stay.amenities }
    case 4:
      return { photos: stay.photos }
    case 5:
      return { ...stay.pricing }
    case 6:
      return { ...stay.availability, checkInAfter: stay.rules.checkInAfter, checkOutBefore: stay.rules.checkOutBefore }
    case 7:
      return {
        petsAllowed: stay.rules.petsAllowed,
        partiesAllowed: stay.rules.partiesAllowed,
        smokingAllowed: stay.rules.smokingAllowed,
        quietHours: stay.rules.quietHours ?? '',
        extra: stay.rules.extra ?? '',
        cancellation: stay.cancellation,
      }
    default:
      return {}
  }
}

export interface MissingItem {
  step: number
  field: string
  text: string
}

/** Everything that blocks "Submit for review". Steps 6 and 7 always have defaults. */
export function missingItems(stay: HostStay): MissingItem[] {
  const out: MissingItem[] = []
  for (let s = 1; s <= 7; s++) {
    const errs = validateStep(s, stepData(stay, s))
    for (const [field, text] of Object.entries(errs)) out.push({ step: s, field, text })
  }
  return out
}

/** Step state for the step list. `furthest` is the last step the host reached. */
export type StepState = 'done' | 'missing' | 'todo'

export function stepStates(stay: HostStay, furthest: number): Record<number, StepState> {
  const missing = missingItems(stay)
  const out: Record<number, StepState> = {}
  for (let s = 1; s <= 7; s++) {
    const has = missing.some((m) => m.step === s)
    const reached = s <= furthest
    out[s] = has ? (reached ? 'missing' : 'todo') : reached ? 'done' : 'todo'
  }
  out[8] = missing.length === 0 && stay.status !== 'DRAFT' && stay.status !== 'CHANGES_REQUESTED' ? 'done' : 'todo'
  return out
}

/** The monthly discount below the weekly one is a warning, not an error. */
export function discountWarning(weekly: number, monthly: number): string | null {
  if (monthly > 0 && weekly > 0 && monthly < weekly)
    return `This is lower than your weekly discount of ${weekly}%. A guest for 28 nights gets less off than a guest for 7 nights.`
  return null
}

/** Photos on the page that are not saved yet have a blob URL. */
export function cleanPhotos(photos: Photo[]): Photo[] {
  return photos.map((p) => ({ id: p.id, caption: p.caption, url: p.url, tint: p.tint }))
}
