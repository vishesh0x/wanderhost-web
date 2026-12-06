import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminNote, Booking, ListingStatus, Payout, Photo } from '@/lib/types'
import { api } from './client'
import type { TripView } from './guest'
import type { HostStay, MissingItem } from './hostRules'

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

export type ReservationTab = 'requests' | 'upcoming' | 'past' | 'cancelled'

/** A reservation in a list: the trip view with the host payout. */
export interface ReservationRow extends TripView {
  payout: number
}

export interface PayoutLine {
  label: string
  amount: number
}

export interface ReservationDetail extends ReservationRow {
  guestInfo: { stays: number; joinedAt: string; idVerified: boolean; emailVerified: boolean; phoneVerified: boolean }
  /** Lines the host sees: nights, fees, host fee. */
  payoutLines: PayoutLine[]
  guestPaid: number
  serviceFee: number
  gst: number
  hostFee: number
  payoutDate: string
  payoutAccount: string
  /** Other requests for the same dates on the same listing. */
  competing: number
}

export interface ListingRow {
  id: string
  title: string
  status: ListingStatus
  photo?: Photo
  area: string
  nightly: number
  step: number
  updatedAt: string
  adminNotes: AdminNote[]
  nextBooking?: { id: string; guest: string; checkIn: string; kind: 'booking' | 'request' }
  openRequests: number
  /** First step with a problem or an admin note. */
  firstProblemStep: number
  missing: number
}

export interface DashboardData {
  firstName: string
  requests: ReservationRow[]
  today: { arrivals: { id: string; guest: string; stay: string; guests: number; time: string }[]; departures: { id: string; guest: string; stay: string; guests: number; time: string }[] }
  nights: { next7: number; lastWeek: number }
  counts: Record<ListingStatus, number>
  listings: ListingRow[]
  month: { label: string; paid: number; pending: number }
  notes: { listingId: string; title: string; count: number; texts: string[]; step: number }[]
}

export interface ListingDetail {
  stay: HostStay
  step: number
  adminNotes: AdminNote[]
  missing: MissingItem[]
  similar: { min: number; max: number; area: string }
}

export interface CalendarDay {
  date: string
  price: number
  state: 'free' | 'booked' | 'blocked' | 'past'
  customPrice: boolean
  bookingId?: string
  guestName?: string
  /** A request waits for this day. */
  pending?: boolean
  note?: string
  /** A free day that no guest can book, because the free run is shorter than the minimum stay. */
  tooShort?: boolean
}

export interface CalendarData {
  month: string
  listing: { id: string; title: string; minNights: number }
  days: CalendarDay[]
  year: { month: string; avg: number }[]
}

export interface AvailabilityResult {
  changed: number
  total: number
  skipped: string[]
  bookings: { id: string; guest: string; from: string; to: string }[]
}

export interface PayoutsData {
  items: (Payout & { linkable: boolean })[]
  paidThisMonth: { amount: number; count: number; label: string }
  onItsWay: { amount: number; count: number; nextDate?: string }
  account: { bank: string; last4: string; holder: string; kind: 'BANK' | 'UPI'; upi?: string; verified: boolean }
}

export interface RegisterBody {
  phone: string
  otp: string
  payout: { kind: 'BANK' | 'UPI'; holder?: string; ifsc?: string; account?: string; upi?: string }
  acceptTerms: boolean
}

/* ------------------------------------------------------------------ */
/* Keys                                                                 */
/* ------------------------------------------------------------------ */

export const hk = {
  all: ['host'] as const,
  counts: ['host', 'counts'] as const,
  dashboard: ['host', 'dashboard'] as const,
  listings: (status: string, q: string) => ['host', 'listings', status, q] as const,
  listing: (id: string) => ['host', 'listing', id] as const,
  calendar: (id: string, month: string) => ['host', 'calendar', id, month] as const,
  reservations: (tab: string, listing: string) => ['host', 'reservations', tab, listing] as const,
  reservation: (id: string) => ['host', 'reservation', id] as const,
  payouts: ['host', 'payouts'] as const,
}

/* ------------------------------------------------------------------ */
/* Queries                                                              */
/* ------------------------------------------------------------------ */

export function useHostCounts() {
  return useQuery({ queryKey: hk.counts, queryFn: () => api<{ requests: number }>('/host/counts'), staleTime: 30_000 })
}

export function useHostDashboard() {
  return useQuery({ queryKey: hk.dashboard, queryFn: () => api<DashboardData>('/host/dashboard') })
}

export function useHostListings(status: string, q: string) {
  return useQuery({
    queryKey: hk.listings(status, q),
    queryFn: () => api<{ items: ListingRow[]; counts: Record<string, number> }>('/host/listings', { query: { status, q } }),
  })
}

export function useHostListing(id: string) {
  return useQuery({ queryKey: hk.listing(id), queryFn: () => api<ListingDetail>(`/host/listings/${id}`) })
}

export function useCalendar(id: string, month: string) {
  return useQuery({ queryKey: hk.calendar(id, month), queryFn: () => api<CalendarData>(`/host/listings/${id}/calendar`, { query: { month } }) })
}

export function useReservations(tab: ReservationTab, listing: string) {
  return useQuery({
    queryKey: hk.reservations(tab, listing),
    queryFn: () =>
      api<{ items: ReservationRow[]; counts: Record<ReservationTab, number>; listings: { id: string; title: string }[] }>('/host/reservations', {
        query: { tab, listing },
      }),
  })
}

export function useReservation(id: string) {
  return useQuery({ queryKey: hk.reservation(id), queryFn: () => api<ReservationDetail>(`/host/reservations/${id}`) })
}

export function usePayouts() {
  return useQuery({ queryKey: hk.payouts, queryFn: () => api<PayoutsData>('/host/payouts') })
}

/* ------------------------------------------------------------------ */
/* Mutations                                                            */
/* ------------------------------------------------------------------ */

export function useCreateListing() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<{ id: string }>('/host/listings', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['host', 'listings'] }),
  })
}

export interface PatchBody {
  step: number
  data: Record<string, unknown>
  /** Strict: check the step rules (Next). Not strict: autosave, keep what the host typed. */
  strict?: boolean
  /** The host moves to the next step. */
  advance?: boolean
}

export function usePatchListing(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PatchBody) => api<ListingDetail>(`/host/listings/${id}`, { method: 'PATCH', body }),
    onSuccess: (d) => {
      qc.setQueryData(hk.listing(id), d)
      qc.invalidateQueries({ queryKey: ['host', 'listings'] })
      qc.invalidateQueries({ queryKey: hk.dashboard })
      qc.invalidateQueries({ queryKey: ['stays', id] })
    },
  })
}

export function useSubmitListing(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<ListingDetail>(`/host/listings/${id}/submit`, { method: 'POST' }),
    onSuccess: (d) => {
      qc.setQueryData(hk.listing(id), d)
      qc.invalidateQueries({ queryKey: ['host', 'listings'] })
      qc.invalidateQueries({ queryKey: hk.dashboard })
    },
  })
}

export function useListingAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'unlist' | 'relist' }) => api<{ status: ListingStatus }>(`/host/listings/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['host'] })
      qc.invalidateQueries({ queryKey: ['stays'] })
    },
  })
}

export function useDeleteListing() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/host/listings/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['host'] }),
  })
}

export function useSetAvailability(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { from: string; to: string; action: 'block' | 'unblock' | 'price'; price?: number | null; note?: string }) =>
      api<AvailabilityResult>(`/host/listings/${id}/availability`, { method: 'PUT', body }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['host', 'calendar', id] })
      qc.invalidateQueries({ queryKey: ['host', 'listings'] })
      qc.invalidateQueries({ queryKey: ['stays', id] })
    },
  })
}

function invalidateReservations(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['host'] })
  qc.invalidateQueries({ queryKey: ['trips'] })
  qc.invalidateQueries({ queryKey: ['stays'] })
}

export function useAcceptReservation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<{ booking: Booking; autoDeclined: number }>(`/host/reservations/${id}/accept`, { method: 'POST' }),
    onSuccess: () => invalidateReservations(qc),
  })
}

export function useDeclineReservation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason, message }: { id: string; reason: string; message?: string }) =>
      api<{ booking: Booking }>(`/host/reservations/${id}/decline`, { method: 'POST', body: { reason, message } }),
    onSuccess: () => invalidateReservations(qc),
  })
}

export function useCancelReservation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api<{ booking: Booking; refund: number; penalty: number }>(`/host/reservations/${id}/cancel`, { method: 'POST', body: { reason } }),
    onSuccess: () => invalidateReservations(qc),
  })
}

export function useReportGuest() {
  return useMutation({
    mutationFn: ({ id, reason, note }: { id: string; reason: string; note?: string }) =>
      api<{ ok: boolean }>(`/host/reservations/${id}/report`, { method: 'POST', body: { reason, note } }),
  })
}

export function useSendOtp() {
  return useMutation({ mutationFn: (phone: string) => api<void>('/host/otp', { method: 'POST', body: { phone } }) })
}

export function useVerifyOtp() {
  return useMutation({ mutationFn: (body: { phone: string; otp: string }) => api<void>('/host/otp/verify', { method: 'POST', body }) })
}

export function useRegisterHost() {
  return useMutation({ mutationFn: (body: RegisterBody) => api<{ ok: boolean }>('/host/register', { method: 'POST', body }) })
}
