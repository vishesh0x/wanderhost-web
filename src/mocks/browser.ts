import { setupWorker } from 'msw/browser'
import { http, HttpResponse, delay } from 'msw'
import { authHandlers } from './handlers/auth'
import { publicHandlers } from './handlers/public'
import { guestHandlers } from './handlers/guest'
import { hostHandlers } from './handlers/host'
import { adminHandlers } from './handlers/admin'
import { problem } from './util'

/**
 * Demo switches, for trying system states without a backend:
 *   ?demo=500      every API call answers 500 (Server error page)
 *   ?demo=slow     every API call takes 12 s (slow network text)
 */
const demoHandlers = [
  http.all('/api/*', async () => {
    const mode = new URLSearchParams(location.search).get('demo') ?? sessionStorage.getItem('wh.demo')
    if (mode === '500') return problem(500, 'INTERNAL', 'Something broke on our side')
    if (mode === 'slow') await delay(12_000)
    return undefined
  }),
]

export const worker = setupWorker(...demoHandlers, ...authHandlers, ...publicHandlers, ...guestHandlers, ...hostHandlers, ...adminHandlers, http.all('/api/*', () => HttpResponse.json({ title: 'No mock for this route', status: 501 }, { status: 501 })))
