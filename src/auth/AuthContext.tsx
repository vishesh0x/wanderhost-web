import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'
import type { Role, Session, User } from '@/lib/types'
import { api, getToken, isApiError, onUnauthorized, setToken } from '@/api/client'
import { Banner, Button, Modal, TextField } from '@/components/ui'

interface AuthApi {
  user: User | null
  /** true while the first /auth/me runs */
  loading: boolean
  hasRole: (r: Role) => boolean
  login: (email: string, password: string, remember?: boolean) => Promise<User>
  signup: (b: { firstName: string; lastName: string; email: string; password: string; dateOfBirth: string }) => Promise<User>
  logout: () => Promise<void>
  /** Set a session from a known user (after role change). */
  refresh: () => Promise<void>
  /**
   * Gate an action behind log-in (plan/States "Not logged in").
   * Runs `then` at once if logged in. Otherwise opens the log-in modal
   * and runs `then` after a good log-in.
   */
  requireAuth: (then?: () => void, reason?: string) => void
}

const AuthCtx = createContext<AuthApi | null>(null)

/** Where each role goes after log-in (plan/RouteMap). */
export function roleHome(user: User): string {
  if (user.roles.includes('ADMIN')) return '/admin'
  if (user.roles.includes('HOST')) return '/host'
  return '/'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [hasToken, setHasToken] = useState(() => !!getToken())
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<User>('/auth/me', { skipAuthHandler: true }),
    enabled: hasToken,
    retry: false,
    staleTime: 5 * 60_000,
  })

  // A stale token: drop it quietly.
  useEffect(() => {
    if (me.error && isApiError(me.error) && me.error.status === 401) {
      setToken(null)
      setHasToken(false)
    }
  }, [me.error])

  const user = hasToken ? (me.data ?? null) : null

  const [gate, setGate] = useState<{ then?: () => void; reason?: string } | null>(null)
  const [expired, setExpired] = useState(false)
  const lastEmail = useRef<string>('')
  if (user) lastEmail.current = user.email

  useEffect(() => {
    const off = onUnauthorized(() => {
      if (getToken()) setExpired(true)
    })
    return () => {
      off()
    }
  }, [])

  const login = useCallback(
    async (email: string, password: string, remember = true) => {
      const s = await api<Session>('/auth/login', { method: 'POST', body: { email, password, remember }, skipAuthHandler: true })
      setToken(s.token, remember)
      setHasToken(true)
      qc.setQueryData(['me'], s.user)
      // Data that depends on who is logged in.
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
      return s.user
    },
    [qc],
  )

  const signup = useCallback<AuthApi['signup']>(
    async (b) => {
      const s = await api<Session>('/auth/signup', { method: 'POST', body: b, skipAuthHandler: true })
      setToken(s.token, true)
      setHasToken(true)
      qc.setQueryData(['me'], s.user)
      return s.user
    },
    [qc],
  )

  const logout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST', skipAuthHandler: true })
    } catch {
      /* log out locally anyway */
    }
    setToken(null)
    setHasToken(false)
    setExpired(false)
    qc.clear()
  }, [qc])

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['me'] })
  }, [qc])

  const requireAuth = useCallback<AuthApi['requireAuth']>(
    (then, reason) => {
      if (user) then?.()
      else setGate({ then, reason })
    },
    [user],
  )

  const value = useMemo<AuthApi>(
    () => ({
      user,
      loading: hasToken && me.isLoading,
      hasRole: (r) => !!user?.roles.includes(r),
      login,
      signup,
      logout,
      refresh,
      requireAuth,
    }),
    [user, hasToken, me.isLoading, login, signup, logout, refresh, requireAuth],
  )

  return (
    <AuthCtx.Provider value={value}>
      {children}
      <LoginGateModal
        open={!!gate}
        reason={gate?.reason}
        onClose={() => setGate(null)}
        onDone={() => {
          const then = gate?.then
          setGate(null)
          then?.()
        }}
      />
      <SessionExpiredModal
        open={expired}
        email={lastEmail.current}
        onDone={() => {
          setExpired(false)
          qc.invalidateQueries()
        }}
        onLogout={() => {
          void logout()
          window.location.assign('/')
        }}
      />
    </AuthCtx.Provider>
  )
}

export function useAuth(): AuthApi {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth needs AuthProvider')
  return ctx
}

/* ------------------------------------------------------------------ */

function errorText(e: unknown): string {
  if (isApiError(e, 'BAD_CREDENTIALS')) return 'Email or password is not correct.'
  if (isApiError(e, 'LOCKED')) return `Too many tries. Wait ${String(e.problem.retryAfter ?? 30)} seconds, then try again.`
  if (isApiError(e, 'NETWORK')) return 'We could not reach WanderHost. Check your connection.'
  return 'Something broke on our side. Try again in a minute.'
}

function LoginGateModal({ open, reason, onClose, onDone }: { open: boolean; reason?: string; onClose: () => void; onDone: () => void }) {
  const { login } = useAuth()
  const loc = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const returnTo = encodeURIComponent(loc.pathname + loc.search)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      await login(email, password)
      setPassword('')
      onDone()
    } catch (x) {
      setErr(errorText(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Log in to continue" description={reason ?? 'Log in to book. After log-in, you go on from here.'} size="sm" locked={busy}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {err ? <Banner tone="error" live>{err}</Banner> : null}
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <Button type="submit" block size="lg" loading={busy} loadingText="Logging in">
          Log in
        </Button>
        <p className="text-center text-[14px] text-ink-2">
          No account?{' '}
          <Link to={`/signup?returnTo=${returnTo}`} onClick={onClose} className="font-semibold underline underline-offset-4">
            Sign up
          </Link>
        </p>
        <DemoAccounts onPick={(e) => { setEmail(e); setPassword('wanderhost') }} />
      </form>
    </Modal>
  )
}

function SessionExpiredModal({ open, email, onDone, onLogout }: { open: boolean; email: string; onDone: () => void; onLogout: () => void }) {
  const { login } = useAuth()
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      await login(email, password)
      setPassword('')
      onDone()
    } catch (x) {
      setErr(errorText(x))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={() => undefined} locked title="Log in again to continue" description="Your session ended. What you typed is still here." size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {err ? <Banner tone="error" live>{err}</Banner> : null}
        <TextField label="Password" hint={`For ${email}`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onLogout}>Log out</Button>
          <Button type="submit" loading={busy} loadingText="Logging in">Log in</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Demo helper: only while the mock API runs. */
export function DemoAccounts({ onPick }: { onPick: (email: string) => void }) {
  if (import.meta.env.VITE_USE_MOCKS === 'false') return null
  const accounts = [
    { email: 'arjun.rao@example.com', role: 'Guest' },
    { email: 'meera@example.com', role: 'Host' },
    { email: 'priya.admin@example.com', role: 'Admin' },
    { email: 'new.user@example.com', role: 'Not verified' },
  ]
  return (
    <details className="rounded-md border border-dashed border-line px-3 py-2 text-[13px] text-ink-2">
      <summary className="cursor-pointer font-semibold text-ink">Demo accounts</summary>
      <p className="mt-2">The password for all is <code className="font-mono">wanderhost</code>.</p>
      <ul className="mt-2 flex flex-col gap-1">
        {accounts.map((a) => (
          <li key={a.email}>
            <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => onPick(a.email)}>
              {a.role}: {a.email}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
