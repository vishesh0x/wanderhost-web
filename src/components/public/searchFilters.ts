import type { SearchParams } from '@/api/public'
import type { PropertyType } from '@/lib/types'
import { guestTotal, type TripQuery } from '@/lib/searchState'

export interface Filters {
  minPrice?: number
  maxPrice?: number
  type: string[]
  bedrooms?: number
  beds?: number
  baths?: number
  amenity: string[]
  instant: boolean
  freeCancel: boolean
}

export type Sort = 'recommended' | 'price_asc' | 'rating'

export const emptyFilters: Filters = { type: [], amenity: [], instant: false, freeCancel: false }

export const TYPE_OPTIONS: { value: PropertyType; label: string }[] = [
  { value: 'VILLA', label: 'Villa' },
  { value: 'FLAT', label: 'Flat' },
  { value: 'HOUSE', label: 'House' },
  { value: 'COTTAGE', label: 'Cottage' },
  { value: 'CABIN', label: 'Cabin' },
  { value: 'HUT', label: 'Hut or tent' },
  { value: 'ROOM', label: 'Room' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'TOWNHOUSE', label: 'Townhouse' },
]

export const AMENITY_OPTIONS = ['Wi-Fi', 'Air conditioning', 'Kitchen', 'Pool', 'Parking', 'Washing machine', 'Desk', 'Pets allowed']

const num = (v: string | null) => {
  const n = Number(v)
  return v && Number.isFinite(n) && n > 0 ? n : undefined
}

export function readFilters(sp: URLSearchParams): Filters {
  return {
    minPrice: num(sp.get('minPrice')),
    maxPrice: num(sp.get('maxPrice')),
    type: sp.getAll('type'),
    bedrooms: num(sp.get('bedrooms')),
    beds: num(sp.get('beds')),
    baths: num(sp.get('baths')),
    amenity: sp.getAll('amenity'),
    instant: sp.get('instant') === 'true',
    freeCancel: sp.get('freeCancel') === 'true',
  }
}

export function readSort(sp: URLSearchParams): Sort {
  const s = sp.get('sort')
  return s === 'price_asc' || s === 'rating' ? s : 'recommended'
}

export function readPage(sp: URLSearchParams) {
  return Math.max(1, Number(sp.get('page')) || 1)
}

/** Write filters into a copy of the params. Resets the page. */
export function writeFilters(f: Filters, into: URLSearchParams): URLSearchParams {
  for (const k of ['minPrice', 'maxPrice', 'type', 'bedrooms', 'beds', 'baths', 'amenity', 'instant', 'freeCancel', 'page']) into.delete(k)
  if (f.minPrice) into.set('minPrice', String(f.minPrice))
  if (f.maxPrice) into.set('maxPrice', String(f.maxPrice))
  f.type.forEach((t) => into.append('type', t))
  if (f.bedrooms) into.set('bedrooms', String(f.bedrooms))
  if (f.beds) into.set('beds', String(f.beds))
  if (f.baths) into.set('baths', String(f.baths))
  f.amenity.forEach((a) => into.append('amenity', a))
  if (f.instant) into.set('instant', 'true')
  if (f.freeCancel) into.set('freeCancel', 'true')
  return into
}

/** Filters that the "All filters" button counts (the two toggle buttons count too). */
export function countFilters(f: Filters, bbox?: string | null): number {
  return (
    (f.minPrice || f.maxPrice ? 1 : 0) +
    (f.type.length ? 1 : 0) +
    (f.bedrooms ? 1 : 0) +
    (f.beds ? 1 : 0) +
    (f.baths ? 1 : 0) +
    f.amenity.length +
    (f.instant ? 1 : 0) +
    (f.freeCancel ? 1 : 0) +
    (bbox ? 1 : 0)
  )
}

export function toApiParams(trip: TripQuery, f: Filters, extra: { sort?: Sort; page?: number; bbox?: string | null } = {}): SearchParams {
  return {
    location: trip.location || undefined,
    checkIn: trip.checkIn,
    checkOut: trip.checkOut,
    guests: guestTotal(trip.guests),
    minPrice: f.minPrice,
    maxPrice: f.maxPrice,
    type: f.type.length ? f.type : undefined,
    bedrooms: f.bedrooms,
    beds: f.beds,
    baths: f.baths,
    amenity: f.amenity.length ? f.amenity : undefined,
    instant: f.instant || undefined,
    freeCancel: f.freeCancel || undefined,
    sort: extra.sort && extra.sort !== 'recommended' ? extra.sort : undefined,
    page: extra.page && extra.page > 1 ? extra.page : undefined,
    bbox: extra.bbox || undefined,
  }
}
