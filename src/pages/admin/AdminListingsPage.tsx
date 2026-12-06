import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useAdminListings, useClaimListing, type AdminListingRow } from '@/api/admin'
import { Button, EmptyState, PageTitle, SelectField, Skeleton, Tabs, TextField, useToast } from '@/components/ui'
import { Signal, TableWrap, ageShort, hoursSince, sentLabel, tdCls, thCls } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { cn } from '@/lib/cn'
import { time } from '@/lib/format'

type Tab = 'pending' | 'changes' | 'all'

export default function AdminListingsPage() {
  const [sp, setSp] = useSearchParams()
  const status = (sp.get('status') as Tab) || 'pending'
  const sort = (sp.get('sort') as 'age' | 'newest') || 'age'
  const [text, setText] = useState(sp.get('q') ?? '')
  const q = sp.get('q') ?? ''
  const nav = useNavigate()
  const toast = useToast()
  const claim = useClaimListing()
  const [busyId, setBusyId] = useState<string | null>(null)

  const list = useAdminListings({ status, q, sort })

  function set(next: Record<string, string>) {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(next)) (v ? n.set(k, v) : n.delete(k))
    setSp(n, { replace: true })
  }

  function doClaim(row: AdminListingRow) {
    setBusyId(row.id)
    claim.mutate(row.id, {
      onSuccess: (c) => {
        toast.success(`You have this listing until ${time(c.until)}.`)
        nav(`/admin/listings/${row.id}`)
      },
      onError: (e) => {
        setBusyId(null)
        toast.error(isApiError(e, 'CLAIMED') ? e.message : 'We could not claim this listing. Try again.')
      },
    })
  }

  if (list.error && !list.data) return <QueryError error={list.error} retry={() => void list.refetch()} />
  const c = list.data?.counts

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageTitle title="Listings to check">Oldest first. Decide each one within 24 hours.</PageTitle>

      <Tabs<Tab>
        label="Listing status"
        value={status}
        onChange={(v) => set({ status: v === 'pending' ? '' : v })}
        tabs={[
          { value: 'pending', label: 'Waiting', count: c?.pending },
          { value: 'changes', label: 'Sent back', count: c?.changes },
          { value: 'all', label: 'All', count: c?.all },
        ]}
      />

      <form
        role="search"
        className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]"
        onSubmit={(e) => {
          e.preventDefault()
          set({ q: text.trim() })
        }}
      >
        <TextField
          label="Search"
          type="search"
          placeholder="Listing, host or place"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            set({ q: e.target.value.trim() })
          }}
        />
        <SelectField label="Sort" value={sort} onChange={(e) => set({ sort: e.target.value === 'age' ? '' : e.target.value })}>
          <option value="age">Oldest first</option>
          <option value="newest">Newest first</option>
        </SelectField>
      </form>

      <div aria-live="polite" aria-busy={list.isFetching} className="min-w-0">
        {!list.data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState title={q ? 'No listings match.' : 'No items to review.'}>
            {q ? 'Clear the search to see all listings in this tab.' : 'No listing is in this tab now.'}
          </EmptyState>
        ) : (
          <TableWrap label="Listings to check">
            <table className="w-full min-w-[860px] border-collapse">
              <caption className="sr-only">Listings to check, sorted by {sort === 'age' ? 'oldest first' : 'newest first'}</caption>
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className={thCls}>Listing and host</th>
                  <th scope="col" className={thCls}>Kind</th>
                  <th scope="col" className={thCls}>Sent</th>
                  <th scope="col" className={thCls}>Waiting</th>
                  <th scope="col" className={thCls}>Signals</th>
                  <th scope="col" className={thCls}><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((r) => {
                  const late = r.status === 'PENDING_REVIEW' && hoursSince(r.submittedAt) > 24
                  const others = r.claimedBy && !r.claimedByMe
                  return (
                    <tr key={r.id} className="border-b border-hairline">
                      <th scope="row" className={cn(tdCls, 'text-left font-normal')}>
                        <Link to={`/admin/listings/${r.id}`} className="font-bold underline underline-offset-4">
                          {r.title}
                        </Link>
                        <span className="block text-[14px] text-muted">
                          {r.hostName}, {r.area}
                        </span>
                      </th>
                      <td className={tdCls}>{r.kind === 'REVISION' ? 'Change to a live listing' : 'New'}</td>
                      <td className={cn(tdCls, 'whitespace-nowrap tabular')}>{sentLabel(r.submittedAt)}</td>
                      <td className={cn(tdCls, 'whitespace-nowrap font-semibold tabular', late && 'text-warning')}>
                        {ageShort(r.submittedAt)}
                        {late ? <span className="sr-only">, over the 24 hour target</span> : null}
                      </td>
                      <td className={tdCls}>
                        {r.signals.length === 0 ? (
                          <span className="text-muted">None</span>
                        ) : (
                          <ul className="flex flex-col gap-1">
                            {r.signals.map((s) => (
                              <li key={s}><Signal text={s} /></li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className={cn(tdCls, 'text-right')}>
                        {r.status === 'PENDING_REVIEW' ? (
                          r.claimedByMe ? (
                            <Link to={`/admin/listings/${r.id}`} className="font-semibold underline underline-offset-4">
                              Open, yours until {time(r.claimedUntil!)}
                            </Link>
                          ) : others ? (
                            <span className="text-[14px] text-muted">Claimed by {r.claimedBy} until {time(r.claimedUntil!)}</span>
                          ) : (
                            <Button size="sm" variant="secondary" loading={busyId === r.id} loadingText="Claiming" onClick={() => doClaim(r)} aria-label={`Claim ${r.title}`}>
                              Claim
                            </Button>
                          )
                        ) : (
                          <Link to={`/admin/listings/${r.id}`} className="font-semibold underline underline-offset-4">Open</Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>
    </div>
  )
}
