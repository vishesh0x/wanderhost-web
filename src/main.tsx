import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { isApiError, setApiReady } from '@/api/client'
import { ToastProvider } from '@/components/ui'
import { router } from '@/app/router'
import '@fontsource-variable/anybody/standard.css'
import '@fontsource-variable/schibsted-grotesk/index.css'
import '@fontsource/jetbrains-mono/400.css'
import '@/styles/index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Do not retry client errors; retry network and 5xx once.
      retry: (count, err) => (isApiError(err) && err.status >= 400 && err.status < 500 ? false : count < 1),
    },
  },
})

/**
 * Mock API (MSW) runs unless VITE_USE_MOCKS=false. Then the app calls the
 * Spring Boot API at /api. The app does not wait for the mock API to start:
 * it renders at once, and each API call waits for the mock (see setApiReady).
 */
async function enableMocks() {
  if (import.meta.env.VITE_USE_MOCKS === 'false') return
  const { worker } = await import('@/mocks/browser')
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true, serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` } })
}
setApiReady(enableMocks())

// React adds its own head tags per page; drop the static ones from the HTML file.
document.querySelectorAll('[data-prerender]').forEach((el) => el.remove())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
