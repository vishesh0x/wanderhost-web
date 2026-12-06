import { Suspense, type ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/auth/AuthContext'
import { Icon, Logo, Spinner } from '@/components/ui'
import { AccountStateBanner, Footer, GuestHeader, SideMenu, AccountMenu } from './Chrome'
import NotFoundPage from '@/pages/system/NotFoundPage'

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-ink-2">
      <Spinner size={28} label={label} />
    </div>
  )
}

/** Header with search pill, page, footer. */
export function GuestLayout({ showSearch = true }: { showSearch?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <GuestHeader showSearch={showSearch} />
      <AccountStateBanner />
      {/* min-h-dvh: the footer starts below the fold, so it does not move
          while a page loads (Lighthouse CLS). */}
      <main id="main" className="min-h-dvh flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}

/** Checkout and payment: logo and a back link only, so nothing pulls the guest away. */
export function FocusLayout() {
  const loc = useLocation()
  const back = (loc.state as { back?: string } | null)?.back
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-hairline">
        <div className="mx-auto flex min-h-16 max-w-[1160px] items-center justify-between px-4 sm:px-8">
          <Link to="/" aria-label="WanderHost home" className="flex min-h-11 items-center">
            <Logo />
          </Link>
          {back ? (
            <Link to={back} className="flex items-center gap-1.5 text-[15px] font-semibold underline underline-offset-4">
              <Icon name="chevL" size={16} />
              Back to the stay
            </Link>
          ) : <AccountMenu />}
        </div>
      </header>
      <AccountStateBanner />
      <main id="main" className="flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

/** Log in, sign up and token pages: centred card on stone. */
export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-stone">
      <header className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/" aria-label="WanderHost home" className="flex min-h-11 items-center">
          <Logo />
        </Link>
        <Link to="/" className="text-[15px] font-medium underline underline-offset-4">Browse stays</Link>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:pt-12">
        <div className="animate-fade-up w-full max-w-[460px] rounded-md bg-white p-6 shadow-[0_1px_0_var(--color-hairline)] sm:p-9">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

function SideLayout({ menu }: { menu: ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      {menu}
      <main id="main" className="min-w-0 flex-1">
        <AccountStateBanner />
        <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-8 lg:px-12 lg:py-11">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

/** Host side menu: Dashboard, Reservations, Listings, Calendar, Payouts, Switch to travelling. */
export function HostLayout({ requests }: { requests?: number }) {
  return (
    <SideLayout
      menu={
        <SideMenu
          title="Hosting"
          groups={[
            { items: [
              { to: '/host', label: 'Today', icon: 'home', end: true },
              { to: '/host/reservations', label: 'Reservations', icon: 'inbox', badge: requests },
            ] },
            { label: 'Your places', items: [
              { to: '/host/listings', label: 'Listings', icon: 'list' },
              { to: '/host/calendar', label: 'Calendar and prices', icon: 'cal' },
            ] },
            { label: 'Money', items: [{ to: '/host/payouts', label: 'Payouts', icon: 'money' }] },
          ]}
          footer={
            <div className="flex items-center justify-between gap-2">
              <Link to="/" className="flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] text-side hover:bg-white/5 hover:text-white">
                <Icon name="logout" className="rotate-180" />
                Switch to travelling
              </Link>
              <AccountMenu onInk />
            </div>
          }
        />
      }
    />
  )
}

export function AdminLayout({ counts }: { counts?: { listings?: number; disputes?: number; flags?: number } }) {
  const { user } = useAuth()
  return (
    <SideLayout
      menu={
        <SideMenu
          title="Admin"
          groups={[
            { items: [{ to: '/admin', label: 'Overview', icon: 'chart', end: true }] },
            { label: 'Queues', items: [
              { to: '/admin/listings', label: 'Listings', icon: 'list', badge: counts?.listings },
              { to: '/admin/disputes', label: 'Disputes', icon: 'scale', badge: counts?.disputes },
              { to: '/admin/flags', label: 'Flags', icon: 'flag', badge: counts?.flags },
            ] },
            { label: 'Records', items: [
              { to: '/admin/users', label: 'Users', icon: 'users' },
              { to: '/admin/audit', label: 'Audit log', icon: 'doc' },
            ] },
          ]}
          footer={
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-[13px] text-side-muted">Signed in as {user?.firstName} {user?.lastName[0]}., admin</p>
              <AccountMenu onInk />
            </div>
          }
        />
      }
    />
  )
}

/* ------------------------------------------------------------------ */
/* Guards (plan/States "Permission denied")                            */
/* ------------------------------------------------------------------ */

/** Not logged in → /login?returnTo=… */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return <>{children ?? <Outlet />}</>
}

/** Not a host → /become-a-host. */
export function RequireHost({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  if (!user.roles.includes('HOST')) return <Navigate to="/become-a-host" replace />
  return <>{children ?? <Outlet />}</>
}

/** Not an admin → 404. Do not show that the route exists. */
export function RequireAdmin({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  if (!user?.roles.includes('ADMIN'))
    return (
      <div className="flex min-h-dvh flex-col">
        <GuestHeader />
        <main id="main" className="flex-1">
          <NotFoundPage />
        </main>
        <Footer />
      </div>
    )
  return <>{children ?? <Outlet />}</>
}
