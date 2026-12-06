import { HttpResponse, delay } from 'msw'
import type { Problem, Role, User } from '@/lib/types'
import { db } from './db'

/** Network delay so loading states show. 250–600 ms. */
export async function wait(min = 250, max = 600) {
  await delay(min + Math.round(Math.random() * (max - min)))
}

export function problem(status: number, code: string, title: string, extra: Partial<Problem> = {}) {
  return HttpResponse.json<Problem>(
    { type: `https://wanderhost.in/problems/${code.toLowerCase()}`, title, status, code, traceId: traceId(), ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

export function traceId() {
  const s = () => Math.random().toString(36).slice(2, 6).toUpperCase()
  return `ERR-${s()}-${s().slice(0, 3)}`
}

/** Mock token format: mock.<userId> */
export function currentUser(request: Request): User | null {
  const h = request.headers.get('Authorization') ?? ''
  const token = h.replace(/^Bearer\s+/i, '')
  if (!token.startsWith('mock.')) return null
  return db.users.find((u) => u.id === token.slice(5)) ?? null
}

type Guard = { user: User; error?: undefined } | { user?: undefined; error: Response }

/** 401 without session. Admin routes answer 404 to non-admins (plan/RouteMap). */
export function requireUser(request: Request, role?: Role): Guard {
  const user = currentUser(request)
  if (!user) return { error: problem(401, 'UNAUTHENTICATED', 'Your session ended') }
  if (role === 'ADMIN' && !user.roles.includes('ADMIN')) return { error: problem(404, 'NOT_FOUND', 'Not found') }
  if (role && !user.roles.includes(role)) return { error: problem(403, 'FORBIDDEN', 'You do not have access') }
  return { user }
}

export function publicUser(u: User): User {
  return { ...u }
}

export function paginate<T>(items: T[], page: number, pageSize: number) {
  const p = Math.max(1, page)
  return { items: items.slice((p - 1) * pageSize, p * pageSize), page: p, pageSize, total: items.length }
}

export function audit(actor: User, action: string, target: string, reason: string) {
  db.audit.unshift({ id: `A-${Date.now()}`, at: new Date().toISOString(), actor: `${actor.firstName} ${actor.lastName[0]}.`, action, target, reason })
}
