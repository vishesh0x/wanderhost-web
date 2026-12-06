import { lazy } from 'react'
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { AuthLayout, FocusLayout, GuestLayout, RequireAdmin, RequireAuth, RequireHost } from '@/components/layout/Layouts'
import { DemoBar, OfflineBanner, SlowNetworkNotice } from '@/components/layout/Chrome'
import { AuthProvider } from '@/auth/AuthContext'
import { RouteSeo } from '@/seo/RouteSeo'
import { ErrorBoundary } from '@/pages/system/QueryState'
import NotFoundPage from '@/pages/system/NotFoundPage'
import NoAccessPage from '@/pages/system/NoAccessPage'
import ServerErrorPage from '@/pages/system/ServerErrorPage'
import LegalPage from '@/pages/system/LegalPage'

/**
 * Routes from plan/RouteMap. A modal has the route of the page under it,
 * so modals are state inside their page, not routes.
 */

// Public
const HomePage = lazy(() => import('@/pages/public/HomePage'))
const SearchPage = lazy(() => import('@/pages/public/SearchPage'))
const StayPage = lazy(() => import('@/pages/public/StayPage'))
const HostProfilePage = lazy(() => import('@/pages/public/HostProfilePage'))
// Auth
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const SignupPage = lazy(() => import('@/pages/auth/SignupPage'))
const VerifyEmailPage = lazy(() => import('@/pages/auth/VerifyEmailPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'))
// Guest
const CheckoutPage = lazy(() => import('@/pages/guest/CheckoutPage'))
const ConfirmationPage = lazy(() => import('@/pages/guest/ConfirmationPage'))
const TripsPage = lazy(() => import('@/pages/guest/TripsPage'))
const TripDetailPage = lazy(() => import('@/pages/guest/TripDetailPage'))
const ReviewPage = lazy(() => import('@/pages/guest/ReviewPage'))
const ReceiptPage = lazy(() => import('@/pages/guest/ReceiptPage'))
const AccountPage = lazy(() => import('@/pages/guest/AccountPage'))
// Host
const BecomeHostPage = lazy(() => import('@/pages/host/BecomeHostPage'))
const HostShell = lazy(() => import('@/pages/host/HostShell'))
const HostDashboardPage = lazy(() => import('@/pages/host/HostDashboardPage'))
const HostListingsPage = lazy(() => import('@/pages/host/HostListingsPage'))
const NewListingPage = lazy(() => import('@/pages/host/NewListingPage'))
const ListingEditorPage = lazy(() => import('@/pages/host/ListingEditorPage'))
const ListingPreviewPage = lazy(() => import('@/pages/host/ListingPreviewPage'))
const HostCalendarIndex = lazy(() => import('@/pages/host/HostCalendarIndex'))
const HostCalendarPage = lazy(() => import('@/pages/host/HostCalendarPage'))
const ReservationsPage = lazy(() => import('@/pages/host/ReservationsPage'))
const ReservationDetailPage = lazy(() => import('@/pages/host/ReservationDetailPage'))
const PayoutsPage = lazy(() => import('@/pages/host/PayoutsPage'))
// Admin
const AdminShell = lazy(() => import('@/pages/admin/AdminShell'))
const AdminOverviewPage = lazy(() => import('@/pages/admin/AdminOverviewPage'))
const AdminListingsPage = lazy(() => import('@/pages/admin/AdminListingsPage'))
const AdminListingReviewPage = lazy(() => import('@/pages/admin/AdminListingReviewPage'))
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'))
const AdminUserDetailPage = lazy(() => import('@/pages/admin/AdminUserDetailPage'))
const AdminDisputesPage = lazy(() => import('@/pages/admin/AdminDisputesPage'))
const AdminDisputeDetailPage = lazy(() => import('@/pages/admin/AdminDisputeDetailPage'))
const AdminFlagsPage = lazy(() => import('@/pages/admin/AdminFlagsPage'))
const AdminAuditPage = lazy(() => import('@/pages/admin/AdminAuditPage'))

function Root() {
  const loc = useLocation()
  return (
    <AuthProvider>
      <RouteSeo />
      <DemoBar />
      <OfflineBanner />
      <SlowNetworkNotice />
      <ErrorBoundary resetKey={loc.pathname}>
        <Outlet />
      </ErrorBoundary>
      <ScrollRestoration getKey={(l) => l.pathname} />
    </AuthProvider>
  )
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      // Public and guest pages with the full header
      {
        element: <GuestLayout showSearch={false} />,
        children: [{ path: '/', element: <HomePage /> }],
      },
      {
        element: <GuestLayout />,
        children: [
          { path: '/search', element: <SearchPage /> },
          { path: '/stays/:stayId', element: <StayPage /> },
          { path: '/hosts/:hostId', element: <HostProfilePage /> },
          {
            element: <RequireAuth />,
            children: [
              { path: '/trips', element: <TripsPage /> },
              { path: '/trips/:bookingId', element: <TripDetailPage /> },
              { path: '/trips/:bookingId/review', element: <ReviewPage /> },
              { path: '/account', element: <AccountPage /> },
            ],
          },
          { path: '/terms', element: <LegalPage kind="terms" /> },
          { path: '/privacy', element: <LegalPage kind="privacy" /> },
          { path: '/403', element: <NoAccessPage /> },
          { path: '/404', element: <NotFoundPage /> },
          { path: '/500', element: <ServerErrorPage /> },
        ],
      },
      // Focused flows: no search, no footer
      {
        element: <FocusLayout />,
        children: [
          {
            element: <RequireAuth />,
            children: [
              { path: '/book/:stayId', element: <CheckoutPage /> },
              { path: '/trips/:bookingId/confirmation', element: <ConfirmationPage /> },
              { path: '/trips/:bookingId/receipt', element: <ReceiptPage /> },
              { path: '/become-a-host', element: <BecomeHostPage /> },
            ],
          },
        ],
      },
      // Auth
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/signup', element: <SignupPage /> },
          { path: '/verify-email', element: <VerifyEmailPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/reset-password', element: <ResetPasswordPage /> },
        ],
      },
      // Host
      {
        path: '/host',
        element: (
          <RequireHost>
            <HostShell />
          </RequireHost>
        ),
        children: [
          { index: true, element: <HostDashboardPage /> },
          { path: 'listings', element: <HostListingsPage /> },
          { path: 'listings/new', element: <NewListingPage /> },
          { path: 'listings/:id/edit', element: <Navigate to="1" replace /> },
          { path: 'listings/:id/edit/:step', element: <ListingEditorPage /> },
          { path: 'listings/:id/calendar', element: <HostCalendarPage /> },
          { path: 'calendar', element: <HostCalendarIndex /> },
          { path: 'reservations', element: <ReservationsPage /> },
          { path: 'reservations/:id', element: <ReservationDetailPage /> },
          { path: 'payouts', element: <PayoutsPage /> },
        ],
      },
      // Guest preview of a listing: guest chrome, host only
      {
        element: <GuestLayout />,
        children: [
          {
            path: '/host/listings/:id/preview',
            element: (
              <RequireHost>
                <ListingPreviewPage />
              </RequireHost>
            ),
          },
        ],
      },
      // Admin: other roles get 404
      {
        path: '/admin',
        element: (
          <RequireAdmin>
            <AdminShell />
          </RequireAdmin>
        ),
        children: [
          { index: true, element: <AdminOverviewPage /> },
          { path: 'listings', element: <AdminListingsPage /> },
          { path: 'listings/:id', element: <AdminListingReviewPage /> },
          { path: 'users', element: <AdminUsersPage /> },
          { path: 'users/:id', element: <AdminUserDetailPage /> },
          { path: 'disputes', element: <AdminDisputesPage /> },
          { path: 'disputes/:id', element: <AdminDisputeDetailPage /> },
          { path: 'flags', element: <AdminFlagsPage /> },
          { path: 'audit', element: <AdminAuditPage /> },
        ],
      },
      {
        element: <GuestLayout />,
        children: [{ path: '*', element: <NotFoundPage /> }],
      },
    ],
  },
])

