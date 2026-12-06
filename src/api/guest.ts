import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Booking, CancellationPolicy, GuestCount, HouseRules, RatingBreakdown, Review, StaySummary, User } from '@/lib/types'
import { api } from './client'

export interface TripView {
  booking: Booking
  stay: StaySummary
  host: { id: string; firstName: string; lastName: string; phone?: string } | null
  guest: { id: string; firstName: string; lastName: string; joinedAt: string; idVerified: boolean; emailVerified: boolean } | null
  policy: CancellationPolicy
  rules: HouseRules
  address: string
}

export interface TripDetail extends TripView {
  review: Review | null
}

export type TripTab = 'upcoming' | 'past' | 'cancelled'

export interface CreateBookingBody {
  stayId: string
  checkIn: string
  checkOut: string
  guests: GuestCount
  message?: string
  phone?: string
  method: 'CARD' | 'UPI'
  cardNumber?: string
  upiId?: string
  expectedTotal?: number
  acceptNewTotal?: boolean
}

export interface AccountSettings {
  emailTrips: boolean
  emailOffers: boolean
  smsTrips: boolean
}

export const gk = {
  trips: (tab: TripTab) => ['trips', tab] as const,
  trip: (id: string) => ['trips', 'detail', id] as const,
  account: ['account'] as const,
}

export function useTrips(tab: TripTab) {
  return useQuery({ queryKey: gk.trips(tab), queryFn: () => api<{ items: TripView[]; counts: Record<TripTab, number> }>('/trips', { query: { tab } }) })
}

export function useTrip(id: string, opts: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: gk.trip(id),
    queryFn: () => api<TripDetail>(`/trips/${id}`),
    refetchInterval: opts.poll ? 3000 : false,
  })
}

export function useCreateBooking() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ body, key }: { body: CreateBookingBody; key: string }) => api<Booking>('/bookings', { method: 'POST', body, idempotencyKey: key }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trips'] }),
  })
}

export function usePaymentResult() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) => api<Booking>(`/bookings/${id}/payment-result`, { method: 'POST', body: { approved } }),
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['trips'] })
      qc.invalidateQueries({ queryKey: gk.trip(v.id) })
    },
  })
}

export function useCancelBooking(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { reason: string; note?: string }) => api<{ booking: Booking; refund: number }>(`/bookings/${id}/cancel`, { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trips'] })
      qc.invalidateQueries({ queryKey: ['stays'] })
    },
  })
}

export function useSubmitReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { bookingId: string; rating: number; ratings: Partial<RatingBreakdown>; text: string; privateNote?: string }) =>
      api('/reviews', { method: 'POST', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trips'] })
      qc.invalidateQueries({ queryKey: ['stays'] })
    },
  })
}

export function useReportProblem() {
  return useMutation({
    mutationFn: (body: { bookingId: string; category: string; description: string; photos?: number }) => api<{ id: string }>('/disputes', { method: 'POST', body }),
  })
}

export function useAccount() {
  return useQuery({ queryKey: gk.account, queryFn: () => api<{ user: User; settings: AccountSettings; upcomingTrips: number }>('/account') })
}

export function useUpdateAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Pick<User, 'firstName' | 'lastName' | 'phone'>> & { settings?: AccountSettings }) => api<User>('/account', { method: 'PATCH', body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: gk.account })
      qc.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

export function useChangePassword() {
  return useMutation({ mutationFn: (body: { current: string; next: string }) => api('/account/password', { method: 'POST', body }) })
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: () => api('/account', { method: 'DELETE' }) })
}
