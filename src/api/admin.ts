import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminNote, AuditEntry, Booking, Dispute, DisputeStatus, Flag, ListingStatus, Photo, QuoteLine, Review, Role, Stay, UserStatus } from '@/lib/types'
import { api } from './client'

/* ------------------------------------------------------------------ */
/* Types: the shapes of /api/admin/*                                    */
/* ------------------------------------------------------------------ */

export interface QueueInfo {
  count: number
  /** When the oldest item entered the queue. Null when the queue is clear. */
  oldestAt: string | null
  /** Target in hours. Null means any item is over target. */
  targetHours: number | null
}

export type DoFirstItem =
  | { kind: 'REFUND'; bookingId: string; guestName: string; amount: number; attempts: number }
  | { kind: 'DISPUTE'; disputeId: string; title: string; deadline: string | null; waitingOn: 'host' | 'guest' | null; ageAt: string }
  | { kind: 'LISTING'; stayId: string; title: string; reason: string }

export interface AdminOverview {
  now: string
  listings: QueueInfo
  disputes: QueueInfo
  flags: QueueInfo
  refunds: QueueInfo & { attempts: number }
  doFirst: DoFirstItem[]
}

export interface AdminListingRow {
  id: string
  title: string
  area: string
  hostId: string
  hostName: string
  hostSince: string
  status: ListingStatus
  kind: 'NEW' | 'REVISION'
  submittedAt: string
  signals: string[]
  claimedBy: string | null
  claimedUntil: string | null
  claimedByMe: boolean
  photo: Photo
}

export interface AdminListingList {
  items: AdminListingRow[]
  counts: { pending: number; changes: number; all: number }
}

export interface ListingChange {
  field: string
  before: string
  after: string
}

export interface ListingCheck {
  key: 'photos' | 'address' | 'rules' | 'price'
  label: string
  /** A reason to look at this check twice. */
  warn: string | null
}

export interface AdminListingDetail {
  row: AdminListingRow
  stay: Stay
  host: {
    id: string
    name: string
    joinedAt: string
    status: UserStatus
    listings: { total: number; live: number }
    flags: number
    disputes: number
  }
  changes: ListingChange[]
  checks: ListingCheck[]
  adminNotes: AdminNote[]
  addressText: string
}

export type ListingDecision = 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' | 'SUSPEND'

export interface AdminUserRow {
  id: string
  firstName: string
  lastName: string
  email: string
  roles: Role[]
  status: UserStatus
  joinedAt: string
  bookings: number
  flags: number
}

export type UserAction = 'SUSPEND' | 'REINSTATE' | 'ADD_HOST' | 'REMOVE_HOST' | 'FORCE_PASSWORD_RESET' | 'WARN'

export interface AdminUserDetail {
  user: AdminUserRow & { phone?: string; emailVerified: boolean; idVerified: boolean }
  bookings: { id: string; stayTitle: string; checkIn: string; checkOut: string; status: Booking['status']; total: number }[]
  listings: { id: string; title: string; status: ListingStatus; photo: Photo }[]
  reviews: (Review & { stayTitle: string })[]
  reports: Flag[]
  audit: AuditEntry[]
  /** Flags in the last 7 days. */
  recentFlags: number
}

export interface AdminDisputeRow {
  id: string
  bookingId: string
  stayTitle: string
  openedBy: Dispute['openedBy']
  openedByName: string
  category: Dispute['category']
  bookingTotal: number
  claim: number
  status: DisputeStatus
  openedAt: string
  deadline: string | null
}

export interface AdminDisputeList {
  items: AdminDisputeRow[]
  counts: { open: number; resolved: number; all: number }
}

export interface AdminDisputeDetail {
  dispute: Dispute
  booking: Booking
  stay: { id: string; title: string; city: string; photo: Photo }
  guest: { id: string; name: string }
  host: { id: string; name: string }
  ledger: QuoteLine[]
  money: { paid: number; refunded: number; payout: number; payoutStatus: 'ON_HOLD' | 'SCHEDULED' | 'PAID' }
  policy: { name: string; text: string }
  evidence: Photo[]
  waitingOn: 'host' | 'guest' | null
}

export interface AdminFlagRow {
  flag: Flag
  /** Review text. Null for other types. */
  quote: string | null
  /** Where the item is: stay and author, host or user roles. */
  context: string
  /** Name of the owner who gets the warning. */
  owner: string
  photo: Photo | null
}

export interface AdminFlagList {
  items: AdminFlagRow[]
  counts: { ALL: number; LISTING: number; REVIEW: number; PHOTO: number; USER: number }
}

export type FlagAction = 'KEEP' | 'HIDE' | 'WARN' | 'SEND_TO_DISPUTE'

export interface AdminAuditList {
  items: AuditEntry[]
  actors: string[]
  actions: string[]
}

/** Readable names for audit action codes. */
export const AUDIT_LABELS: Record<string, string> = {
  REFUND_RETRY: 'Retried refund',
  REFUND_RETRY_FAILED: 'Refund retry failed',
  DISPUTE_ASK_DATA: 'Asked for more information',
  DISPUTE_RESOLVE: 'Resolved dispute',
  LISTING_APPROVE: 'Published listing',
  LISTING_REQUEST_CHANGES: 'Sent listing back',
  LISTING_REJECT: 'Rejected listing',
  LISTING_SUSPEND: 'Suspended listing',
  USER_SUSPEND: 'Suspended user',
  USER_REINSTATE: 'Reinstated user',
  USER_WARN: 'Warned user',
  ROLE_ADD_HOST: 'Added host role',
  ROLE_REMOVE_HOST: 'Removed host role',
  PASSWORD_RESET_FORCE: 'Forced password reset',
  REVIEW_HIDE: 'Hid review',
  PHOTO_HIDE: 'Hid photo',
  FLAG_KEEP: 'Kept flagged item',
  FLAG_TO_DISPUTE: 'Sent flag to dispute',
}

export function auditLabel(code: string): string {
  return AUDIT_LABELS[code] ?? code.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}

/* ------------------------------------------------------------------ */
/* Hooks                                                                */
/* ------------------------------------------------------------------ */

export const ak = {
  all: ['admin'] as const,
  overview: ['admin', 'overview'] as const,
  listings: (p: object) => ['admin', 'listings', p] as const,
  listing: (id: string) => ['admin', 'listing', id] as const,
  users: (p: object) => ['admin', 'users', p] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  disputes: (p: object) => ['admin', 'disputes', p] as const,
  dispute: (id: string) => ['admin', 'dispute', id] as const,
  flags: (p: object) => ['admin', 'flags', p] as const,
  audit: (p: object) => ['admin', 'audit', p] as const,
}

export function useAdminOverview() {
  return useQuery({ queryKey: ak.overview, queryFn: () => api<AdminOverview>('/admin/overview'), refetchInterval: 60_000 })
}

export function useAdminListings(p: { status: 'pending' | 'changes' | 'all'; q: string; sort: 'age' | 'newest' }) {
  return useQuery({
    queryKey: ak.listings(p),
    queryFn: () => api<AdminListingList>('/admin/listings', { query: p }),
    placeholderData: keepPreviousData,
  })
}

export function useAdminListing(id: string) {
  return useQuery({ queryKey: ak.listing(id), queryFn: () => api<AdminListingDetail>(`/admin/listings/${id}`) })
}

function useAdminMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ak.all }),
  })
}

export function useClaimListing() {
  return useAdminMutation((id: string) => api<{ by: string; until: string }>(`/admin/listings/${id}/claim`, { method: 'POST' }))
}

export interface DecisionBody {
  decision: ListingDecision
  reasonCodes: string[]
  note: string
  notes: AdminNote[]
}

export function useListingDecision(id: string) {
  return useAdminMutation((body: DecisionBody) => api<{ status: ListingStatus; emailed: number }>(`/admin/listings/${id}/decision`, { method: 'POST', body }))
}

export function useAdminUsers(p: { q: string; role: string; status: string }) {
  return useQuery({
    queryKey: ak.users(p),
    queryFn: () => api<{ items: AdminUserRow[]; total: number }>('/admin/users', { query: p }),
    placeholderData: keepPreviousData,
  })
}

export function useAdminUser(id: string) {
  return useQuery({ queryKey: ak.user(id), queryFn: () => api<AdminUserDetail>(`/admin/users/${id}`) })
}

export function useUserAction(id: string) {
  return useAdminMutation((body: { action: UserAction; reason: string }) => api<AdminUserDetail>(`/admin/users/${id}/actions`, { method: 'POST', body }))
}

export function useAdminDisputes(p: { status: 'open' | 'resolved' | 'all'; sort: 'age' | 'newest' }) {
  return useQuery({
    queryKey: ak.disputes(p),
    queryFn: () => api<AdminDisputeList>('/admin/disputes', { query: p }),
    placeholderData: keepPreviousData,
  })
}

export function useAdminDispute(id: string) {
  return useQuery({ queryKey: ak.dispute(id), queryFn: () => api<AdminDisputeDetail>(`/admin/disputes/${id}`) })
}

export function useResolveDispute(id: string) {
  return useAdminMutation((body: { kind: 'FULL' | 'PARTIAL' | 'NONE'; amount: number; note: string }) =>
    api<Dispute>(`/admin/disputes/${id}/resolve`, { method: 'POST', body }),
  )
}

export function useAskDispute(id: string) {
  return useAdminMutation((body: { party: 'GUEST' | 'HOST'; message: string }) => api<Dispute>(`/admin/disputes/${id}/ask`, { method: 'POST', body }))
}

export function useAdminFlags(type: string) {
  return useQuery({
    queryKey: ak.flags({ type }),
    queryFn: () => api<AdminFlagList>('/admin/flags', { query: { type } }),
    placeholderData: keepPreviousData,
  })
}

export function useFlagAction() {
  return useAdminMutation(({ id, ...body }: { id: string; action: FlagAction; reason: string }) =>
    api<Flag>(`/admin/flags/${id}/action`, { method: 'POST', body }),
  )
}

export function useRetryRefund() {
  return useAdminMutation(({ bookingId, reason }: { bookingId: string; reason: string }) =>
    api<{ status: 'REFUND_PENDING' | 'REFUNDED' }>(`/admin/refunds/${bookingId}/retry`, { method: 'POST', body: { reason } }),
  )
}

export function useAdminAudit(p: { actor: string; action: string; from: string; to: string }) {
  return useQuery({
    queryKey: ak.audit(p),
    queryFn: () => api<AdminAuditList>('/admin/audit', { query: p }),
    placeholderData: keepPreviousData,
  })
}
