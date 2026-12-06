import { Link, useSearchParams } from 'react-router'
import { useAdminDisputes } from '@/api/admin'
import { EmptyState, PageTitle, SelectField, Skeleton, Status, Tabs, disputeStatus } from '@/components/ui'
import { CATEGORY_LABELS, TableWrap, ageShort, hoursSince, tdCls, thCls } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { inr } from '@/lib/format'

type Tab = 'open' | 'resolved' | 'all'

export default function AdminDisputesPage() {
  const [sp, setSp] = useSearchParams()
  const status = (sp.get('status') as Tab) || 'open'
  const sort = (sp.get('sort') as 'age' | 'newest') || 'age'
  const list = useAdminDisputes({ status, sort })

  function set(next: Record<string, string>) {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(next)) {
      if (v) n.set(k, v)
      else n.delete(k)
    }
    setSp(n, { replace: true })
  }

  if (list.error && !list.data) return <QueryError error={list.error} retry={() => void list.refetch()} />
  const c = list.data?.counts

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageTitle title="Disputes">Oldest first. Answer each one within 24 hours.</PageTitle>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <Tabs<Tab>
          label="Dispute status"
          value={status}
          onChange={(v) => set({ status: v === 'open' ? '' : v })}
          className="min-w-0 flex-1"
          tabs={[
            { value: 'open', label: 'Open', count: c?.open },
            { value: 'resolved', label: 'Resolved', count: c?.resolved },
            { value: 'all', label: 'All', count: c?.all },
          ]}
        />
        <SelectField label="Sort" wrapperClassName="sm:w-48" value={sort} onChange={(e) => set({ sort: e.target.value === 'age' ? '' : e.target.value })}>
          <option value="age">Oldest first</option>
          <option value="newest">Newest first</option>
        </SelectField>
      </div>

      <div aria-live="polite" aria-busy={list.isFetching} className="min-w-0">
        {!list.data ? (
          <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : list.data.items.length === 0 ? (
          <EmptyState title="No items to review.">{status === 'open' ? 'Every dispute is resolved.' : 'No dispute is in this tab.'}</EmptyState>
        ) : (
          <TableWrap label="Disputes">
            <table className="w-full min-w-[860px] border-collapse">
              <caption className="sr-only">Disputes, {sort === 'age' ? 'oldest first' : 'newest first'}</caption>
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className={thCls}>Reference</th>
                  <th scope="col" className={thCls}>Booking</th>
                  <th scope="col" className={thCls}>Opened by</th>
                  <th scope="col" className={thCls}>Problem</th>
                  <th scope="col" className={`${thCls} text-right`}>Booking total</th>
                  <th scope="col" className={thCls}>Age</th>
                  <th scope="col" className={thCls}>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((d) => {
                  const open = d.status === 'OPEN' || d.status === 'AWAITING_PARTY'
                  const late = open && hoursSince(d.openedAt) > 24
                  const s = disputeStatus[d.status]
                  return (
                    <tr key={d.id} className="border-b border-hairline">
                      <th scope="row" className={`${tdCls} text-left`}>
                        <Link to={`/admin/disputes/${d.id}`} className="font-bold underline underline-offset-4">{d.id}</Link>
                      </th>
                      <td className={tdCls}>
                        <span className="tabular">{d.bookingId}</span>
                        <span className="block text-[14px] text-muted">{d.stayTitle}</span>
                      </td>
                      <td className={tdCls}>
                        {d.openedByName}
                        <span className="block text-[14px] text-muted">{d.openedBy === 'GUEST' ? 'Guest' : 'Host'}</span>
                      </td>
                      <td className={tdCls}>{CATEGORY_LABELS[d.category]}</td>
                      <td className={`${tdCls} text-right tabular`}>{inr(d.bookingTotal)}</td>
                      <td className={`${tdCls} whitespace-nowrap font-semibold tabular ${late ? 'text-warning' : ''}`}>
                        {ageShort(d.openedAt)}
                        {late ? <span className="sr-only">, over the 24 hour target</span> : null}
                      </td>
                      <td className={tdCls}><Status tone={s.tone}>{s.label}</Status></td>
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
