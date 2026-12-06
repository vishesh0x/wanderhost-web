import { useLocation } from 'react-router'
import { Seo } from './Seo'

/**
 * Head tags for pages that search engines must not index: log-in, trips,
 * checkout, host and admin. Public pages (home, search, stays, hosts)
 * render their own <Seo> with a canonical URL.
 */
const PRIVATE: [RegExp, string][] = [
  [/^\/login$/, 'Log in'],
  [/^\/signup$/, 'Sign up'],
  [/^\/verify-email$/, 'Verify your email'],
  [/^\/forgot-password$/, 'Forgot password'],
  [/^\/reset-password$/, 'Reset password'],
  [/^\/book\//, 'Confirm and pay'],
  [/^\/trips\/[^/]+\/confirmation$/, 'Booking status'],
  [/^\/trips\/[^/]+\/receipt$/, 'Receipt'],
  [/^\/trips\/[^/]+\/review$/, 'Write a review'],
  [/^\/trips\/[^/]+$/, 'Trip'],
  [/^\/trips$/, 'Trips'],
  [/^\/account$/, 'Account'],
  [/^\/become-a-host$/, 'Become a host'],
  [/^\/host$/, 'Hosting'],
  [/^\/host\/listings$/, 'Listings'],
  [/^\/host\/listings\/new$/, 'New listing'],
  [/^\/host\/listings\/[^/]+\/edit/, 'Listing editor'],
  [/^\/host\/listings\/[^/]+\/preview$/, 'Listing preview'],
  [/^\/host\/(listings\/[^/]+\/)?calendar$/, 'Calendar and prices'],
  [/^\/host\/reservations$/, 'Reservations'],
  [/^\/host\/reservations\/[^/]+$/, 'Reservation'],
  [/^\/host\/payouts$/, 'Payouts'],
  [/^\/admin$/, 'Admin'],
  [/^\/admin\/listings/, 'Admin: listings'],
  [/^\/admin\/users/, 'Admin: users'],
  [/^\/admin\/disputes/, 'Admin: disputes'],
  [/^\/admin\/flags$/, 'Admin: flags'],
  [/^\/admin\/audit$/, 'Admin: audit log'],
  [/^\/403$/, 'No access'],
  [/^\/500$/, 'Server error'],
]

const PUBLIC = [/^\/(terms|privacy)$/, /^\/$/, /^\/search$/, /^\/stays\/[^/]+$/, /^\/hosts\/[^/]+$/]

export function RouteSeo() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/$/, '') || '/'
  if (PUBLIC.some((r) => r.test(path))) return null
  const hit = PRIVATE.find(([r]) => r.test(path))
  return <Seo title={hit ? hit[1] : 'Page not found'} noindex />
}
