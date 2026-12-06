import { Navigate } from 'react-router'
import { useHostListings } from '@/api/host'
import { ButtonLink, EmptyState, Skeleton } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'

/** /host/calendar: open the calendar of the first listing that can have bookings. */
export default function HostCalendarIndex() {
  const q = useHostListings('all', '')
  if (q.error) return <QueryError error={q.error} retry={q.refetch} />
  if (q.isLoading || !q.data) return <Skeleton aria-label="Loading" className="h-96" />
  const usable = q.data.items.filter((l) => l.status !== 'DRAFT')
  const pick = usable.find((l) => l.status === 'PUBLISHED') ?? usable[0]
  if (pick) return <Navigate to={`/host/listings/${pick.id}/calendar`} replace />
  return (
    <EmptyState
      title="No calendar yet"
      action={
        <ButtonLink to={q.data.items.length ? '/host/listings' : '/host/listings/new'} icon={q.data.items.length ? undefined : 'plus'}>
          {q.data.items.length ? 'Open your listings' : 'Create your first listing'}
        </ButtonLink>
      }
    >
      A calendar opens when you have a listing past the draft step. Finish a draft and send it for review.
    </EmptyState>
  )
}
