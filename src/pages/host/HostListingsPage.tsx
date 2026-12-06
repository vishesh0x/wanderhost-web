import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useDeleteListing, useHostListings, useListingAction, type ListingRow } from '@/api/host'
import { Banner, Button, ButtonLink, EmptyState, ListingStatusTag, Modal, PageTitle, PhotoBox, Skeleton, Tabs, TextField, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { date, inr, plural, today, toDay } from '@/lib/format'

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'review', label: 'In review' },
  { value: 'work', label: 'Needs work' },
  { value: 'paused', label: 'Paused' },
] as const
type Tab = (typeof TABS)[number]['value']

type Confirm = { kind: 'unlist' | 'relist' | 'delete'; row: ListingRow } | null

export default function HostListingsPage() {
  const [sp, setSp] = useSearchParams()
  const status = (TABS.find((t) => t.value === sp.get('status'))?.value ?? 'all') as Tab
  const [text, setText] = useState(sp.get('q') ?? '')
  const [q, setQ] = useState(text)
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 250)
    return () => clearTimeout(t)
  }, [text])

  const list = useHostListings(status, q)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const action = useListingAction()
  const del = useDeleteListing()
  const toast = useToast()

  function setStatus(v: Tab) {
    const n = new URLSearchParams(sp)
    if (v === 'all') n.delete('status')
    else n.set('status', v)
    setSp(n, { replace: true })
  }

  function run() {
    if (!confirm) return
    const { kind, row } = confirm
    const done = () => setConfirm(null)
    const fail = (e: unknown) => {
      done()
      toast.error(isApiError(e) ? (e.problem.detail ?? e.message) : 'We could not do this. Try again.')
    }
    if (kind === 'delete')
      del.mutate(row.id, { onSuccess: () => (done(), toast.success('Draft deleted.')), onError: fail })
    else
      action.mutate(
        { id: row.id, action: kind },
        { onSuccess: () => (done(), toast.success(kind === 'unlist' ? `${row.title} is paused. Guests cannot book it.` : `${row.title} is live again.`)), onError: fail },
      )
  }

  if (list.error) return <QueryError error={list.error} retry={list.refetch} />
  const counts = list.data?.counts
  const pending = action.isPending || del.isPending

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title="Listings"
        action={
          <ButtonLink to="/host/listings/new" icon="plus">
            New listing
          </ButtonLink>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <Tabs
          label="Listing status"
          value={status}
          onChange={setStatus}
          tabs={TABS.map((t) => ({ value: t.value, label: t.label, count: counts?.[t.value] }))}
          className="flex-1"
        />
        <TextField
          label="Search by title"
          hideLabel
          type="search"
          placeholder="Search by title"
          value={text}
          onChange={(e) => setText(e.target.value)}
          wrapperClassName="lg:w-72"
          className="h-11"
        />
      </div>

      {list.isLoading || !list.data ? (
        <div aria-busy="true" aria-label="Loading listings" className="flex flex-col gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : list.data.items.length === 0 ? (
        counts?.all === 0 ? (
          <EmptyState title="Create your first listing" action={<ButtonLink to="/host/listings/new" icon="plus">New listing</ButtonLink>}>
            It takes about 20 minutes. You can stop and come back. We save every step.
          </EmptyState>
        ) : (
          <EmptyState
            title="No listing matches."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setText('')
                  setStatus('all')
                }}
              >
                Clear filters
              </Button>
            }
          >
            {q ? `No title has “${q}” in this tab.` : 'No listing has this status.'} Clear the filters to see all your listings.
          </EmptyState>
        )
      ) : (
        <div>
          <div role="row" className="hidden grid-cols-[minmax(0,1fr)_150px_96px_150px_90px] gap-4 border-b border-ink px-3 pb-2 text-[14px] font-medium text-muted lg:grid">
            <span>Listing</span>
            <span>Status</span>
            <span className="text-right">Base rate</span>
            <span>Next guest</span>
            <span>Last edit</span>
          </div>
          <ul>
            {list.data.items.map((l) => (
              <Row key={l.id} l={l} onConfirm={(kind) => setConfirm({ kind, row: l })} />
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        locked={pending}
        size="sm"
        title={confirm?.kind === 'delete' ? 'Delete this draft?' : confirm?.kind === 'unlist' ? 'Pause this listing?' : 'Make this listing live?'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={pending}>
              Keep it
            </Button>
            <Button variant={confirm?.kind === 'delete' ? 'danger' : 'primary'} onClick={run} loading={pending} loadingText="Working">
              {confirm?.kind === 'delete' ? 'Delete draft' : confirm?.kind === 'unlist' ? 'Pause listing' : 'Go live'}
            </Button>
          </>
        }
      >
        <p className="text-[16px] text-ink-2">
          {confirm?.kind === 'delete'
            ? `${confirm.row.title} and all its steps go away. You cannot undo this.`
            : confirm?.kind === 'unlist'
              ? `Guests cannot find or book ${confirm.row.title}. Bookings that exist stay. You can go live again at any time.`
              : confirm
                ? `Guests can find and book ${confirm.row.title} again.`
                : ''}
        </p>
        {confirm?.kind === 'unlist' && confirm.row.openRequests ? (
          <Banner tone="warning" className="mt-4">
            {plural(confirm.row.openRequests, 'request')} for this listing still waits. Answer {confirm.row.openRequests === 1 ? 'it' : 'them'} first.
          </Banner>
        ) : null}
      </Modal>
    </div>
  )
}

function lastEdit(iso: string) {
  const day = toDay(new Date(iso))
  return day === today() ? 'Today' : date(day, { year: false })
}

function Row({ l, onConfirm }: { l: ListingRow; onConfirm: (k: 'unlist' | 'relist' | 'delete') => void }) {
  const editStep = l.status === 'DRAFT' || l.status === 'CHANGES_REQUESTED' ? l.firstProblemStep : 1
  const locked = l.status === 'SUSPENDED' || l.status === 'REJECTED'
  return (
    <li className="grid gap-x-4 gap-y-3 border-b border-hairline px-3 py-5 lg:grid-cols-[minmax(0,1fr)_150px_96px_150px_90px] lg:items-start">
      <div className="flex min-w-0 gap-4">
        <PhotoBox photo={l.photo} showCaption={false} className="w-[72px] shrink-0 self-start" />
        <div className="min-w-0">
          <Link to={`/host/listings/${l.id}/edit/${editStep}`} className="font-semibold leading-snug text-ink underline underline-offset-4 decoration-1 hover:decoration-2">
            {l.title}
          </Link>
          {l.adminNotes.length ? (
            <p className="mt-1 text-[14px] text-warning">
              Admin left {plural(l.adminNotes.length, 'note')}: {l.adminNotes.map((n) => n.text.split('.')[0].toLowerCase()).join(', ')}.
            </p>
          ) : l.status === 'DRAFT' ? (
            <p className="mt-1 text-[14px] text-ink-2">
              Step {l.step} of 8{l.missing ? `, ${plural(l.missing, 'item')} missing` : ''}
            </p>
          ) : null}
          <div className="-ml-2 mt-1.5 flex flex-wrap items-center">
            {!locked ? (
              <ButtonLink to={`/host/listings/${l.id}/edit/${editStep}`} variant="ghost" size="sm">
                Edit
              </ButtonLink>
            ) : null}
            {l.status !== 'DRAFT' ? (
              <ButtonLink to={`/host/listings/${l.id}/calendar`} variant="ghost" size="sm">
                Calendar
              </ButtonLink>
            ) : null}
            <ButtonLink to={`/host/listings/${l.id}/preview`} variant="ghost" size="sm">
              Preview
            </ButtonLink>
            {l.status === 'PUBLISHED' ? (
              <Button variant="ghost" size="sm" onClick={() => onConfirm('unlist')}>
                Pause
              </Button>
            ) : null}
            {l.status === 'UNLISTED' ? (
              <Button variant="ghost" size="sm" onClick={() => onConfirm('relist')}>
                Go live
              </Button>
            ) : null}
            {l.status === 'DRAFT' ? (
              <Button variant="ghost" size="sm" onClick={() => onConfirm('delete')} className="text-error">
                Delete draft
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <Cell label="Status">
        <ListingStatusTag status={l.status} />
      </Cell>
      <Cell label="Base rate" right>
        {l.nightly > 0 ? <span className="tabular font-semibold">{inr(l.nightly)}</span> : <span className="text-muted">Not set</span>}
      </Cell>
      <Cell label="Next guest">
        {l.nextBooking ? (
          <Link to={`/host/reservations/${l.nextBooking.id}`} className="underline underline-offset-4">
            {l.nextBooking.kind === 'request' ? 'Request' : l.nextBooking.guest}, {date(l.nextBooking.checkIn, { year: false })}
          </Link>
        ) : (
          <span className="text-ink-2">None</span>
        )}
      </Cell>
      <Cell label="Last edit">{lastEdit(l.updatedAt)}</Cell>
    </li>
  )
}

function Cell({ label, children, right }: { label: string; children: React.ReactNode; right?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 text-[15px] lg:block ${right ? 'lg:text-right' : ''}`}>
      <span className="text-[13px] text-muted lg:hidden">{label}</span>
      <span>{children}</span>
    </div>
  )
}
