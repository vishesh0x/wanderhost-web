import { http, HttpResponse } from 'msw'
import type { Session, User } from '@/lib/types'
import { db, save, nextId } from '../db'
import { DEMO_PASSWORD } from '../data/people'
import { currentUser, problem, wait } from '../util'

const attempts: Record<string, { n: number; until?: number }> = {}

function session(user: User): Session {
  return { user, token: `mock.${user.id}`, expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString() }
}

export const authHandlers = [
  http.post('/api/auth/login', async ({ request }) => {
    await wait()
    const { email, password } = (await request.json()) as { email: string; password: string }
    const key = (email ?? '').trim().toLowerCase()
    const a = (attempts[key] ??= { n: 0 })
    if (a.until && a.until > Date.now()) {
      return problem(429, 'LOCKED', 'Too many tries', { retryAfter: Math.ceil((a.until - Date.now()) / 1000) })
    }
    const user = db.users.find((u) => u.email.toLowerCase() === key)
    const ok = user && password === (db.passwords[user.id] ?? DEMO_PASSWORD)
    if (!ok || !user) {
      a.n += 1
      if (a.n >= 5) {
        a.until = Date.now() + 30_000
        a.n = 0
      }
      return problem(401, 'BAD_CREDENTIALS', 'Email or password is not correct')
    }
    a.n = 0
    return HttpResponse.json(session(user))
  }),

  http.post('/api/auth/signup', async ({ request }) => {
    await wait()
    const b = (await request.json()) as { firstName: string; lastName: string; email: string; password: string; dateOfBirth: string }
    const email = b.email.trim().toLowerCase()
    if (db.users.some((u) => u.email.toLowerCase() === email))
      return problem(409, 'EMAIL_IN_USE', 'Email in use', { errors: [{ field: 'email', message: 'An account with this email exists.' }] })
    const user: User = {
      id: nextId('u-'), firstName: b.firstName.trim(), lastName: b.lastName.trim(), email, roles: ['GUEST'], status: 'UNVERIFIED',
      joinedAt: new Date().toISOString().slice(0, 10), emailVerified: false, idVerified: false,
    }
    db.users.push(user)
    db.passwords[user.id] = b.password
    save()
    return HttpResponse.json(session(user), { status: 201 })
  }),

  http.get('/api/auth/me', async ({ request }) => {
    await wait(80, 160)
    const u = currentUser(request)
    if (!u) return problem(401, 'UNAUTHENTICATED', 'Your session ended')
    return HttpResponse.json(u)
  }),

  http.post('/api/auth/logout', async () => {
    await wait(80, 160)
    return new HttpResponse(null, { status: 204 })
  }),

  /** Demo tokens: "expired" and "used" show those states. Anything else is valid. */
  http.post('/api/auth/verify-email', async ({ request }) => {
    await wait()
    const { token } = (await request.json()) as { token: string }
    if (token === 'expired') return problem(410, 'TOKEN_EXPIRED', 'This link has expired')
    if (token === 'used') return problem(409, 'TOKEN_USED', 'This link was used')
    const u = currentUser(request) ?? db.users.find((x) => x.status === 'UNVERIFIED')
    if (u) {
      u.status = 'ACTIVE'
      u.emailVerified = true
      save()
    }
    return HttpResponse.json({ ok: true })
  }),

  /** Check a link before the user types. Demo tokens: "expired" and "used". Used by the reset page. */
  http.get('/api/auth/token-status', async ({ request }) => {
    await wait(120, 260)
    const token = new URL(request.url).searchParams.get('token') ?? ''
    if (!token) return problem(410, 'TOKEN_EXPIRED', 'This link has expired')
    if (token === 'expired') return problem(410, 'TOKEN_EXPIRED', 'This link has expired')
    if (token === 'used') return problem(409, 'TOKEN_USED', 'This link was used')
    return HttpResponse.json({ ok: true })
  }),

  http.post('/api/auth/resend-verification', async () => {
    await wait()
    return new HttpResponse(null, { status: 204 })
  }),

  /** Same answer for all emails, so nobody can test which emails have accounts. */
  http.post('/api/auth/forgot-password', async () => {
    await wait()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/auth/reset-password', async ({ request }) => {
    await wait()
    const { token, password } = (await request.json()) as { token: string; password: string }
    if (token === 'expired') return problem(410, 'TOKEN_EXPIRED', 'This link has expired')
    if (token === 'used') return problem(409, 'TOKEN_USED', 'This link was used')
    const u = db.users.find((x) => x.id === 'u-arjun')
    if (u) db.passwords[u.id] = password
    save()
    return new HttpResponse(null, { status: 204 })
  }),
]
