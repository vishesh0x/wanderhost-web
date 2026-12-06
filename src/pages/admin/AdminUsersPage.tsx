import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAdminUsers } from '@/api/admin'
import { EmptyState, PageTitle, SelectField, Skeleton, Status, TextField, type Tone } from '@/components/ui'
import { TableWrap, roleList, tdCls, thCls } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { date } from '@/lib/format'
import type { UserStatus } from '@/lib/types'

export const USER_STATUS: Record<UserStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Active', tone: 'success' },
  UNVERIFIED: { label: 'Email not verified', tone: 'warning' },
  SUSPENDED: { label: 'Suspended', tone: 'error' },
  DELETED: { label: 'Deleted', tone: 'neutral' },
}

export default function AdminUsersPage() {
  const [sp, setSp] = useSearchParams()
  const role = sp.get('role') ?? ''
  const status = sp.get('status') ?? ''
  const q = sp.get('q') ?? ''
  const [text, setText] = useState(q)
  const list = useAdminUsers({ q, role, status })

  function set(next: Record<string, string>) {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(next)) (v ? n.set(k, v) : n.delete(k))
    setSp(n, { replace: true })
  }

  if (list.error && !list.data) return <QueryError error={list.error} retry={() => void list.refetch()} />

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageTitle title="Users" />

      <form role="search" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem_13rem]" onSubmit={(e) => e.preventDefault()}>
        <TextField
          label="Search"
          type="search"
          placeholder="Name or email"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            set({ q: e.target.value.trim() })
          }}
        />
        <SelectField label="Role" value={role} onChange={(e) => set({ role: e.target.value })}>
          <option value="">All</option>
          <option value="GUEST">Guest</option>
          <option value="HOST">Host</option>
          <option value="ADMIN">Admin</option>
        </SelectField>
        <SelectField label="Status" value={status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All</option>
          <option value="ACTIVE">Active</option>
          <option value="UNVERIFIED">Email not verified</option>
          <option value="SUSPENDED">Suspended</option>
        </SelectField>
      </form>

      <div aria-live="polite" aria-busy={list.isFetching} className="min-w-0">
        {!list.data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : list.data.items.length === 0 ? (
          <EmptyState title="No users match.">Clear the search or change the role and status filters.</EmptyState>
        ) : (
          <TableWrap label="Users">
            <table className="w-full min-w-[760px] border-collapse">
              <caption className="sr-only">{list.data.total} users</caption>
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className={thCls}>User</th>
                  <th scope="col" className={thCls}>Roles</th>
                  <th scope="col" className={thCls}>Status</th>
                  <th scope="col" className={thCls}>Joined</th>
                  <th scope="col" className={`${thCls} text-right`}>Bookings</th>
                  <th scope="col" className={`${thCls} text-right`}>Flags</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((u) => (
                  <tr key={u.id} className="border-b border-hairline">
                    <th scope="row" className={`${tdCls} text-left font-normal`}>
                      <Link to={`/admin/users/${u.id}`} className="font-bold underline underline-offset-4">
                        {u.firstName} {u.lastName}
                      </Link>
                      <span className="block break-all text-[14px] text-muted">{u.email}</span>
                    </th>
                    <td className={tdCls}>{roleList(u.roles)}</td>
                    <td className={tdCls}><Status tone={USER_STATUS[u.status].tone}>{USER_STATUS[u.status].label}</Status></td>
                    <td className={`${tdCls} whitespace-nowrap tabular`}>{date(u.joinedAt)}</td>
                    <td className={`${tdCls} text-right tabular`}>{u.bookings}</td>
                    <td className={`${tdCls} text-right tabular ${u.flags > 0 ? 'font-semibold text-warning' : ''}`}>{u.flags}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>
    </div>
  )
}
