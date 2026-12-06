import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isApiError } from '@/api/client'
import NotFoundPage from './NotFoundPage'
import NoAccessPage from './NoAccessPage'
import ServerErrorPage from './ServerErrorPage'
import OfflinePage from './OfflinePage'

/**
 * Maps a failed query to the right system state (plan/States, "System").
 * Use it in each page: `if (q.error) return <QueryError error={q.error} retry={q.refetch} />`
 */
export function QueryError({ error, retry, notFound, noAccess }: { error: unknown; retry?: () => void; notFound?: { title?: string; text?: string }; noAccess?: { title?: string; text?: string; backTo?: string; backLabel?: string } }) {
  if (isApiError(error)) {
    if (error.status === 404) return <NotFoundPage {...notFound} />
    if (error.status === 403) return <NoAccessPage {...noAccess} />
    if (error.code === 'NETWORK') return <OfflinePage onRetry={retry} />
    return <ServerErrorPage refId={error.problem.traceId} onRetry={retry} />
  }
  return <ServerErrorPage onRetry={retry} />
}

/** Catches render errors so one broken screen does not blank the app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[WanderHost] render error', error, info.componentStack)
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (this.state.error) return <ServerErrorPage onRetry={() => this.setState({ error: null })} />
    return this.props.children
  }
}
