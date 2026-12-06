import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { Host, Page, Quote, Review, Stay, StaySummary } from '@/lib/types'
import { api } from './client'

export interface SearchParams {
  location?: string
  checkIn?: string
  checkOut?: string
  guests?: number
  minPrice?: number
  maxPrice?: number
  type?: string[]
  bedrooms?: number
  beds?: number
  baths?: number
  amenity?: string[]
  instant?: boolean
  freeCancel?: boolean
  sort?: 'recommended' | 'price_asc' | 'rating'
  page?: number
  bbox?: string
}

export interface SearchResult extends Page<StaySummary> {
  histogram: { from: number; to: number; count: number }[]
  blockers: { key: string; label: string; removes: number }[]
  nights: number | null
}

export interface StayDetail {
  stay: Stay
  host: Host
  reviews: Review[]
}

export interface HostProfile {
  host: Host
  listings: StaySummary[]
  reviews: Review[]
  reviewCount: number
}

export interface Featured {
  featured: StaySummary[]
  hero: StaySummary
  recentlyViewed: StaySummary[]
}

export const qk = {
  search: (p: SearchParams) => ['stays', 'search', p] as const,
  featured: (p: object) => ['stays', 'featured', p] as const,
  stay: (id: string) => ['stays', id] as const,
  reviews: (id: string, page: number) => ['stays', id, 'reviews', page] as const,
  quote: (id: string, checkIn?: string, checkOut?: string, guests?: number) => ['stays', id, 'quote', checkIn, checkOut, guests] as const,
  host: (id: string) => ['hosts', id] as const,
  destinations: (q: string) => ['destinations', q] as const,
}

export function useSearch(p: SearchParams) {
  return useQuery({
    queryKey: qk.search(p),
    queryFn: () => api<SearchResult>('/stays', { query: { ...p } as never }),
    placeholderData: keepPreviousData,
  })
}

export function useFeatured(p: { checkIn?: string; checkOut?: string; guests?: number }) {
  return useQuery({ queryKey: qk.featured(p), queryFn: () => api<Featured>('/stays/featured', { query: p }), placeholderData: keepPreviousData })
}

export function useStay(id: string) {
  return useQuery({ queryKey: qk.stay(id), queryFn: () => api<StayDetail>(`/stays/${id}`) })
}

export function useStayReviews(id: string, page = 1, enabled = true) {
  return useQuery({ queryKey: qk.reviews(id, page), queryFn: () => api<Page<Review>>(`/stays/${id}/reviews`, { query: { page } }), enabled })
}

/** Quote for dates and guests. Off until both dates are set. */
export function useQuote(id: string, checkIn?: string, checkOut?: string, guests?: number) {
  return useQuery({
    queryKey: qk.quote(id, checkIn, checkOut, guests),
    queryFn: () => api<Quote>(`/stays/${id}/quote`, { query: { checkIn, checkOut, guests } }),
    enabled: !!(checkIn && checkOut),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  })
}

export function useReportStay(id: string) {
  return useMutation({ mutationFn: (body: { reason: string; note?: string }) => api(`/stays/${id}/report`, { method: 'POST', body }) })
}

export function useHostProfile(id: string) {
  return useQuery({ queryKey: qk.host(id), queryFn: () => api<HostProfile>(`/hosts/${id}`) })
}

export function useDestinations(q: string) {
  return useQuery({
    queryKey: qk.destinations(q),
    queryFn: () => api<{ name: string; city: string }[]>('/destinations', { query: { q } }),
    staleTime: 5 * 60_000,
  })
}
