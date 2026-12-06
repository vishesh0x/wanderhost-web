import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { cn } from '@/lib/cn'
import { useAuth } from '@/auth/AuthContext'
import { readTrip, tripSummary } from '@/lib/searchState'
import { api, onSlowChange } from '@/api/client'
import { Avatar, Button, Icon, Logo, Modal, Popover, Spinner, useToast } from '@/components/ui'
import { SearchBar } from '@/components/search/SearchBar'

/* ------------------------------------------------------------------ */
/* Guest header: Logo, Search pill, Host your place, Trips, Account     */
/* ------------------------------------------------------------------ */

export function GuestHeader({ showSearch = true }: { showSearch?: boolean }) {
  const { user, hasRole } = useAuth()
  const loc = useLocation()
  const trip = readTrip(new URLSearchParams(loc.search))
  const [searchOpen, setSearchOpen] = useState(false)

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex min-h-16 max-w-[1280px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-8 md:flex-nowrap">
        <Link to="/" aria-label="WanderHost home" className="flex min-h-11 items-center rounded-sm">
          <Logo />
        </Link>

        {showSearch ? (
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="group order-last flex min-h-11 w-full items-center gap-3 rounded-md border border-line py-1 pl-4 pr-1 text-left text-[15px] font-medium transition-colors hover:border-ink md:order-none md:w-auto md:max-w-[440px]"
          >
            <span className="min-w-0 flex-1 truncate">{tripSummary(trip)}</span>
            <span className="flex size-9 shrink-0 items-center justify-center rounded bg-ink text-white transition-colors group-hover:bg-ink-hover">
              <Icon name="search" size={16} strokeWidth={2.2} />
            </span>
            <span className="sr-only">Change search</span>
          </button>
        ) : null}

        <nav aria-label="Main" className="flex items-center gap-1">
          <Link
            to={hasRole('HOST') ? '/host' : '/become-a-host'}
            className="hidden rounded-md px-3 py-2.5 text-[15px] font-medium text-ink hover:bg-stone sm:block"
          >
            {hasRole('HOST') ? 'Hosting' : 'Host your place'}
          </Link>
          {user ? (
            <NavLink
              to="/trips"
              className={({ isActive }) =>
                cn('rounded-md px-3 py-2.5 text-[15px] font-medium text-ink hover:bg-stone', isActive && 'underline decoration-marigold decoration-[3px] underline-offset-[10px]')
              }
            >
              Trips
            </NavLink>
          ) : null}
          {user ? (
            <AccountMenu />
          ) : (
            <div className="flex items-center gap-1">
              <Link to={`/login?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} className="rounded-md px-3 py-2.5 text-[15px] font-medium text-ink hover:bg-stone">
                Log in
              </Link>
              <Link to={`/signup?returnTo=${encodeURIComponent(loc.pathname + loc.search)}`} className="hidden rounded-md bg-ink px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-ink-hover sm:block">
                Sign up
              </Link>
            </div>
          )}
        </nav>
      </div>
      <Modal open={searchOpen} onClose={() => setSearchOpen(false)} title="Search stays" size="lg">
        <SearchBar initial={trip} onDone={() => setSearchOpen(false)} autoFocus stacked />
      </Modal>
    </header>
  )
}

export function AccountMenu({ onInk }: { onInk?: boolean }) {
  const { user, hasRole, logout } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  if (!user) return null
  const item = 'flex w-full items-center gap-3 rounded px-3 py-2.5 text-left text-[15px] text-ink hover:bg-stone'
  return (
    <Popover
      align="right"
      label="Account menu"
      className="w-64"
      trigger={({ toggle, open, id }) => (
        <button
          type="button"
          aria-label="Account menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={toggle}
          className={cn('ml-1 rounded-full transition-shadow', open && 'ring-2 ring-marigold ring-offset-2', onInk && 'ring-offset-ink')}
        >
          <Avatar first={user.firstName} last={user.lastName} tint={onInk ? '#FFFFFF' : user.avatarTint} />
        </button>
      )}
    >
      {(close) => (
        <div className="flex flex-col">
          <div className="border-b border-hairline px-3 pb-2.5 pt-1.5">
            <p className="text-[15px] font-semibold">{user.firstName} {user.lastName}</p>
            <p className="truncate text-[13px] text-muted">{user.email}</p>
          </div>
          <div className="flex flex-col py-1.5">
            <Link to="/trips" className={item} onClick={close}><Icon name="cal" />Trips</Link>
            <Link to="/account" className={item} onClick={close}><Icon name="user" />Account</Link>
            {hasRole('HOST') ? <Link to="/host" className={item} onClick={close}><Icon name="home" />Hosting</Link> : <Link to="/become-a-host" className={item} onClick={close}><Icon name="home" />Host your place</Link>}
            {hasRole('ADMIN') ? <Link to="/admin" className={item} onClick={close}><Icon name="chart" />Admin</Link> : null}
          </div>
          <div className="flex flex-col border-t border-hairline pt-1.5">
            {import.meta.env.VITE_USE_MOCKS !== 'false' ? (
              <button
                type="button"
                className={item}
                onClick={async () => {
                  close()
                  const { resetDb } = await import('@/mocks/db')
                  resetDb()
                  qc.invalidateQueries()
                  toast.success('Demo data is back to the start.')
                }}
              >
                <Icon name="refresh" />Reset demo data
              </button>
            ) : null}
            <button
              type="button"
              className={item}
              onClick={async () => {
                close()
                await logout()
                nav('/')
                toast.success('You logged out.')
              }}
            >
              <Icon name="logout" />Log out
            </button>
          </div>
        </div>
      )}
    </Popover>
  )
}

/* ------------------------------------------------------------------ */
/* Footer                                                              */
/* ------------------------------------------------------------------ */

export function Footer() {
  const col = (title: string, links: [string, string][]) => (
    <div>
      <h2 className="mb-3 text-[15px] font-semibold text-white">{title}</h2>
      <ul className="flex flex-col gap-2">
        {links.map(([label, to]) => (
          <li key={label}>
            <Link to={to} className="text-[15px] text-side hover:text-white hover:underline">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
  return (
    <footer className="on-ink mt-auto bg-ink text-white">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
        {col('WanderHost', [['About', '/'], ['Careers', '/'], ['Press', '/']])}
        {col('Guests', [['How booking works', '/'], ['Cancellation options', '/'], ['Help centre', '/']])}
        {col('Hosts', [['Start hosting', '/become-a-host'], ['Host rules', '/become-a-host'], ['Payouts', '/host/payouts']])}
        <div>
          <Logo onInk />
          <p className="mt-3 max-w-64 text-[14px] text-side">Every price on WanderHost includes fees and GST.</p>
          <p className="mt-6 text-[13px] text-side-muted">© {new Date().getFullYear()} WanderHost. Made in India.</p>
        </div>
      </div>
    </footer>
  )
}

/* ------------------------------------------------------------------ */
/* Global banners                                                      */
/* ------------------------------------------------------------------ */

/** Offline banner at the top (plan/States). Forms keep data. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine)
  useEffect(() => {
    const on = () => setOffline(false)
    const off = () => setOffline(true)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  if (!offline) return null
  return (
    <div role="status" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-ink px-4 py-2.5 text-[14px] text-white">
      <Icon name="wifiOff" size={16} className="text-marigold" />
      You are offline. We keep your changes and save them when you are back.
    </div>
  )
}

/** Unverified or suspended account. */
export function AccountStateBanner() {
  const { user } = useAuth()
  const toast = useToast()
  const [sending, setSending] = useState(false)
  if (!user) return null
  if (user.status === 'UNVERIFIED')
    return (
      <div className="border-b border-[#F0DDB8] bg-warning-tint">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[14px] sm:px-8">
          <span className="flex items-center gap-2 text-ink">
            <Icon name="mail" size={16} className="text-warning" />
            <span><strong className="font-semibold">Verify your email to book.</strong> We sent a link to {user.email}.</span>
          </span>
          <Button
            size="sm"
            variant="secondary"
            loading={sending}
            onClick={async () => {
              setSending(true)
              try {
                await api('/auth/resend-verification', { method: 'POST' })
                toast.success(`We sent a new link to ${user.email}.`)
              } catch {
                toast.error('We could not send the link. Try again in a minute.')
              } finally {
                setSending(false)
              }
            }}
          >
            Send the link again
          </Button>
        </div>
      </div>
    )
  if (user.status === 'SUSPENDED')
    return (
      <div className="border-b border-error/20 bg-error-tint">
        <div className="mx-auto flex max-w-[1280px] items-center gap-2 px-4 py-2.5 text-[14px] text-ink sm:px-8">
          <Icon name="lock" size={16} className="text-error" />
          <span><strong className="font-semibold">Your account is suspended.</strong> You can read your trips. You cannot book, list or review. Write to support@wanderhost.in.</span>
        </div>
      </div>
    )
  return null
}

/* ------------------------------------------------------------------ */
/* Side menu layout for host and admin                                  */
/* ------------------------------------------------------------------ */

export interface SideItem {
  to: string
  label: string
  icon: Parameters<typeof Icon>[0]['name']
  badge?: number
  end?: boolean
}

export function SideMenu({ title, groups, footer }: { title: string; groups: { label?: string; items: SideItem[] }[]; footer?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])

  const nav = (
    <nav aria-label={title} className="flex flex-col gap-1">
      {groups.map((g, gi) => (
        <div key={gi} className={cn('flex flex-col gap-0.5', gi > 0 && 'mt-4')}>
          {g.label ? <p className="px-3 pb-1 text-[13px] font-semibold text-side-muted">{g.label}</p> : null}
          {g.items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-medium transition-colors',
                  isActive ? 'bg-white/10 font-semibold text-white' : 'text-side hover:bg-white/5 hover:text-white',
                )
              }
            >
              <Icon name={it.icon} />
              <span className="flex-1">{it.label}</span>
              {it.badge ? <span className="text-[13px] font-bold text-marigold tabular">{it.badge}</span> : null}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  )

  return (
    <>
      {/* Small screens: top bar with a menu button */}
      <div className="on-ink sticky top-0 z-30 flex items-center justify-between bg-ink px-4 py-2 lg:hidden">
        <Link to="/" aria-label="WanderHost home" className="flex min-h-11 items-center">
          <Logo onInk size={20} />
        </Link>
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="flex size-11 items-center justify-center rounded-md text-white hover:bg-white/10">
          <Icon name="menu" size={22} />
        </button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={title} size="sm" className="bg-ink! text-white [&_h2]:text-white">
        <div className="on-ink -mx-2 rounded-md bg-ink p-2">{nav}</div>
        {footer ? <div className="on-ink mt-6 rounded-md bg-ink p-2 text-side">{footer}</div> : null}
      </Modal>

      {/* Large screens: fixed side menu */}
      <aside className="on-ink sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-ink px-3.5 py-6 lg:flex">
        <Link to="/" aria-label="WanderHost home" className="mb-6 block px-2.5">
          <Logo onInk sub={title} />
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {footer ? <div className="mt-4 border-t border-white/10 pt-4">{footer}</div> : null}
      </aside>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Demo notice: this is a portfolio project, not a real service.        */
/* ------------------------------------------------------------------ */

export function DemoBar() {
  return (
    <div className="bg-marigold-soft text-ink print:hidden">
      <p className="mx-auto flex max-w-[1280px] items-center justify-center gap-2 px-4 py-1.5 text-center text-[13px] leading-snug sm:px-8">
        <Icon name="info" size={14} className="hidden sm:block" />
        <span>
          <strong className="font-semibold">Project demo.</strong> No real bookings or payments. Sample data only.{' '}
          <a href="https://github.com/vishesh0x/wanderhost-web" className="font-semibold underline underline-offset-2" target="_blank" rel="noreferrer">
            See the code
          </a>
        </span>
      </p>
    </div>
  )
}

/** Shows when a request takes more than 8 s (for example, the backend wakes up). */
export function SlowNetworkNotice() {
  const [slow, setSlow] = useState(false)
  useEffect(() => onSlowChange(setSlow), [])
  if (!slow) return null
  return (
    <div role="status" className="animate-fade-up fixed inset-x-0 top-3 z-[70] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2.5 rounded-md bg-ink px-4 py-2.5 text-[14px] text-white shadow-lg">
      <Spinner size={16} className="text-marigold" />
      This takes longer than usual. The server may be waking up. This can take up to a minute.
    </div>
  )
}
