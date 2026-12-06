import type { Problem } from '@/lib/types'

/**
 * Small fetch wrapper for the Spring Boot API.
 * - Base path /api (Vite proxies it to :8080 in dev when mocks are off).
 * - Sends the JWT as a Bearer token.
 * - Reads RFC 7807 problem+json errors into ApiError, so screens can map
 *   `code` to a state (plan/States).
 */

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api'
const TOKEN_KEY = 'wh.token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null, remember = true) {
  try {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token)
  } catch {
    /* storage can be off in private mode */
  }
}

export class ApiError extends Error {
  status: number
  code: string
  problem: Problem
  constructor(problem: Problem) {
    super(problem.detail ?? problem.title)
    this.status = problem.status
    this.code = problem.code ?? `HTTP_${problem.status}`
    this.problem = problem
  }
  /** Field errors from Bean Validation, keyed by field name. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.problem.errors ?? []).map((e) => [e.field, e.message]))
  }
}

export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code)
}

type Listener = (e: ApiError) => void
const unauthorizedListeners = new Set<Listener>()
/** The auth layer listens here to show the "Session ended" modal on 401. */
export function onUnauthorized(fn: Listener) {
  unauthorizedListeners.add(fn)
  return () => unauthorizedListeners.delete(fn)
}

/* Slow requests: the free Render plan sleeps, and the first call can take 30–60 s. */
const SLOW_MS = 8000
let slowCount = 0
const slowListeners = new Set<(slow: boolean) => void>()
export function onSlowChange(fn: (slow: boolean) => void) {
  slowListeners.add(fn)
  return () => {
    slowListeners.delete(fn)
  }
}
function trackSlow<T>(p: Promise<T>): Promise<T> {
  let marked = false
  const timer = setTimeout(() => {
    marked = true
    if (++slowCount === 1) slowListeners.forEach((fn) => fn(true))
  }, SLOW_MS)
  return p.finally(() => {
    clearTimeout(timer)
    if (marked && --slowCount === 0) slowListeners.forEach((fn) => fn(false))
  })
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null | string[]>
  idempotencyKey?: string
  /** Do not fire the global 401 handler (log-in form itself). */
  skipAuthHandler?: boolean
}

export function buildQuery(query: RequestOptions['query']): string {
  if (!query) return ''
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x))
    else sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

/**
 * The app renders at once; API calls wait here until the mock API (MSW) is
 * ready. With the real backend this promise is already resolved.
 */
let ready: Promise<unknown> = Promise.resolve()
export function setApiReady(p: Promise<unknown>) {
  ready = p
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  await ready
  const { body, query, idempotencyKey, skipAuthHandler, headers, ...rest } = opts
  const h = new Headers(headers)
  h.set('Accept', 'application/json, application/problem+json')
  if (body !== undefined) h.set('Content-Type', 'application/json')
  const token = getToken()
  if (token) h.set('Authorization', `Bearer ${token}`)
  if (idempotencyKey) h.set('Idempotency-Key', idempotencyKey)

  let res: Response
  try {
    res = await trackSlow(
      fetch(`${API_BASE}${path}${buildQuery(query)}`, {
        ...rest,
        headers: h,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    )
  } catch {
    throw new ApiError({ title: 'Network error', status: 0, code: 'NETWORK', detail: 'We could not reach WanderHost. Check your connection.' })
  }

  if (res.status === 204) return undefined as T
  const text = await res.text()
  const data = text ? safeJson(text) : undefined

  if (!res.ok) {
    const problem: Problem =
      data && typeof data === 'object' && 'status' in (data as object)
        ? (data as Problem)
        : { title: res.statusText || 'Error', status: res.status, code: `HTTP_${res.status}` }
    if (!problem.traceId) problem.traceId = res.headers.get('X-Trace-Id') ?? undefined
    const err = new ApiError(problem)
    if (res.status === 401 && !skipAuthHandler) unauthorizedListeners.forEach((fn) => fn(err))
    throw err
  }
  return data as T
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** A new key for each user intent. Reuse it for retries of the same intent. */
export function newIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
