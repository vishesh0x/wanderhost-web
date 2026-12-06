import { useState } from 'react'
import { Link } from 'react-router'
import { isApiError } from '@/api/client'
import { useAdminOverview, useRetryRefund, type DoFirstItem, type QueueInfo } from '@/api/admin'
import { ButtonLink, Button, EmptyState, PageTitle, Skeleton, Stat, useToast } from '@/components/ui'
import { ReasonModal, deadlineText, duration } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { inr, plural, time, todayLong } from '@/lib/format'

const HOUR = 3_600_000

/** "Oldest: 3 days, over target" or "No items to review." */
function queueNote(q: QueueInfo, now: number): { text: string; over: boolean } {
  if (q.count === 0 || !q.oldestAt) return { text: 'No items to review.', over: false }
  const age = now - new Date(q.oldestAt).getTime()
  const over = q.targetHours === null ? true : age > q.targetHours * HOUR
  return { text: `Oldest: ${duration(age)}${over ? ', over target' : ''}`, over }
}

export default function AdminOverviewPage() {
  const q = useAdminOverview()
  const [retry, setRetry] = useState<Extract<DoFirstItem, { kind: 'REFUND' }> | null>(null)
  const [retryError, setRetryError] = useState<string | null>(null)
  const retryRefund = useRetryRefund()
  const toast = useToast()

  if (q.error) return <QueryError error={q.error} retry={() => void q.refetch()} />

  const o = q.data
  const nowDate = o ? new Date(o.now) : new Date()
  const now = nowDate.getTime()
  const listings = o ? queueNote(o.listings, now) : null
  const disputes = o ? queueNote(o.disputes, now) : null
  const flags = o ? queueNote(o.flags, now) : null
  const refunds = o
    ? o.refunds.count === 0
      ? { text: 'No items to review.', over: false }
      : { text: `Tried ${plural(o.refunds.attempts, 'time')}, over target`, over: true }
    : null

  return (
    <div className="flex flex-col gap-10">
      <PageTitle eyebrow={`${todayLong(nowDate)}, ${time(nowDate.toISOString())}`} title="Queues" />

      <section aria-label="Queue counts" className="border-y border-hairline py-6">
        {o && listings && disputes && flags && refunds ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            <Stat
              label={<Link to="/admin/listings" className="underline-offset-4 hover:underline">Listings to check</Link>}
              value={o.listings.count}
              note={listings.text}
              noteTone={listings.over ? 'warning' : undefined}
            />
            <Stat
              label={<Link to="/admin/disputes" className="underline-offset-4 hover:underline">Open disputes</Link>}
              value={o.disputes.count}
              note={disputes.text}
              noteTone={disputes.over ? 'warning' : undefined}
            />
            <Stat
              label={<Link to="/admin/flags" className="underline-offset-4 hover:underline">Flags</Link>}
              value={o.flags.count}
              note={flags.text}
              noteTone={flags.over ? 'warning' : undefined}
            />
            <Stat label="Failed refunds" value={o.refunds.count} note={refunds.text} noteTone={refunds.over ? 'warning' : undefined} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4" aria-busy="true" aria-label="Loading queue counts">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="first">
        <h2 id="first" className="text-title-2 mb-4">Do these first</h2>
        {!o ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : o.doFirst.length === 0 ? (
          <EmptyState title="No items to review.">Every queue is under its target. Open a queue to check new items.</EmptyState>
        ) : (
          <ul className="border-t border-hairline">
            {o.doFirst.map((item) => (
              <li key={itemKey(item)} className="flex flex-col gap-3 border-b border-hairline py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-snug">{itemTitle(item)}</h3>
                  <p className="text-[15px] text-ink-2">{itemText(item, now)}</p>
                </div>
                {item.kind === 'REFUND' ? (
                  <Button variant="secondary" className="self-start sm:self-center" onClick={() => { setRetryError(null); setRetry(item) }}>
                    Retry refund
                  </Button>
                ) : item.kind === 'DISPUTE' ? (
                  <ButtonLink to={`/admin/disputes/${item.disputeId}`} variant="secondary" className="self-start sm:self-center">
                    Open dispute
                  </ButtonLink>
                ) : (
                  <ButtonLink to={`/admin/listings/${item.stayId}`} variant="secondary" className="self-start sm:self-center">
                    Open listing
                  </ButtonLink>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ReasonModal
        open={!!retry}
        onClose={() => setRetry(null)}
        title={retry ? `Retry refund for ${retry.bookingId}` : 'Retry refund'}
        description={retry ? `We send ${inr(retry.amount)} to ${retry.guestName} again. The refund shows as pending first.` : undefined}
        confirmLabel="Retry refund"
        loadingText="Retrying"
        busy={retryRefund.isPending}
        error={retryError}
        onConfirm={(reason) => {
          if (!retry) return
          retryRefund.mutate(
            { bookingId: retry.bookingId, reason },
            {
              onSuccess: () => {
                toast.success(`Refund for ${retry.bookingId} is pending. It should finish in a few seconds.`)
                setRetry(null)
              },
              onError: (e) => (isApiError(e) && e.status === 422 ? setRetryError(e.fieldErrors.reason ?? e.message) : toast.error('We could not retry the refund. Try again in a minute.')),
            },
          )
        }}
      />
    </div>
  )
}

function itemKey(i: DoFirstItem) {
  return i.kind === 'REFUND' ? `r-${i.bookingId}` : i.kind === 'DISPUTE' ? `d-${i.disputeId}` : `l-${i.stayId}`
}

function itemTitle(i: DoFirstItem) {
  if (i.kind === 'REFUND') return `Refund failed for ${i.bookingId}`
  if (i.kind === 'DISPUTE') return i.deadline ? `Dispute ${i.disputeId} near its deadline` : `Dispute ${i.disputeId} is over target`
  return `Listing ${i.title}`
}

function itemText(i: DoFirstItem, now: number) {
  if (i.kind === 'REFUND') return `Provider error ${plural(i.attempts, 'time')}. Guest ${i.guestName} waits for ${inr(i.amount)}.`
  if (i.kind === 'DISPUTE') {
    if (i.deadline) {
      const who = i.waitingOn === 'host' ? 'Host' : i.waitingOn === 'guest' ? 'Guest' : 'The other side'
      return `${who} must answer by ${deadlineText(i.deadline, new Date(now))}.`
    }
    return `Open for ${duration(now - new Date(i.ageAt).getTime())}. The target is 24 hours.`
  }
  return `${i.reason}.`
}
