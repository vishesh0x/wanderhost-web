import { useState } from 'react'
import { auditLabel, useAdminAudit } from '@/api/admin'
import { Button, EmptyState, PageTitle, SelectField, Skeleton, TextField, useToast } from '@/components/ui'
import { TableWrap, stamp, tdCls, thCls } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { today } from '@/lib/format'
import type { AuditEntry } from '@/lib/types'

function csvCell(v: string) {
  return `"${v.replace(/"/g, '""')}"`
}

/** Build the CSV in the browser and save it with a Blob. */
function downloadCsv(items: AuditEntry[]) {
  const head = ['Time', 'Actor', 'Action', 'Target', 'Reason']
  const rows = items.map((a) => [new Date(a.at).toISOString(), a.actor, auditLabel(a.action), a.target, a.reason])
  const text = [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
  // The BOM makes Excel read the file as UTF-8, so ₹ and accents stay correct.
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `wanderhost-audit-${today()}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function AdminAuditPage() {
  const [actor, setActor] = useState('')
  const [action, setAction] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const list = useAdminAudit({ actor, action, from, to })
  const toast = useToast()

  if (list.error && !list.data) return <QueryError error={list.error} retry={() => void list.refetch()} />
  const rangeBad = !!from && !!to && from > to

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageTitle
        title="Audit log"
        action={
          <Button
            variant="secondary"
            icon="upload"
            disabled={!list.data || list.data.items.length === 0}
            onClick={() => {
              if (!list.data) return
              downloadCsv(list.data.items)
              toast.success(`CSV saved with ${list.data.items.length} entries.`)
            }}
          >
            Export CSV
          </Button>
        }
      />

      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()} aria-label="Audit filters">
        <SelectField label="Who" value={actor} onChange={(e) => setActor(e.target.value)}>
          <option value="">All</option>
          {list.data?.actors.map((a) => <option key={a} value={a}>{a}</option>)}
        </SelectField>
        <SelectField label="Action" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All</option>
          {list.data?.actions.map((a) => <option key={a} value={a}>{auditLabel(a)}</option>)}
        </SelectField>
        <TextField label="From" type="date" max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} autoComplete="off" />
        <TextField
          label="To"
          type="date"
          min={from || undefined}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          autoComplete="off"
          error={rangeBad ? 'The end date is before the start date. Pick a later date.' : undefined}
        />
      </form>

      <div aria-live="polite" aria-busy={list.isFetching} className="min-w-0">
        {!list.data ? (
          <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : list.data.items.length === 0 ? (
          <EmptyState
            title="No entries match."
            action={<Button variant="secondary" onClick={() => { setActor(''); setAction(''); setFrom(''); setTo('') }}>Clear filters</Button>}
          >
            Change the filters to see more entries.
          </EmptyState>
        ) : (
          <TableWrap label="Audit log entries">
            <table className="w-full min-w-[820px] border-collapse">
              <caption className="sr-only">{list.data.items.length} audit entries, newest first</caption>
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className={thCls}>When</th>
                  <th scope="col" className={thCls}>Who</th>
                  <th scope="col" className={thCls}>Action</th>
                  <th scope="col" className={thCls}>Target</th>
                  <th scope="col" className={thCls}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((a) => (
                  <tr key={a.id} className="border-b border-hairline">
                    <th scope="row" className={`${tdCls} whitespace-nowrap text-left font-normal tabular`}>{stamp(a.at)}</th>
                    <td className={`${tdCls} whitespace-nowrap`}>{a.actor}</td>
                    <td className={`${tdCls} font-semibold`}>{auditLabel(a.action)}</td>
                    <td className={tdCls}>{a.target}</td>
                    <td className={`${tdCls} text-ink-2`}>{a.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      <p className="text-[14px] text-muted">Entries cannot be changed or deleted. We keep them for 7 years.</p>
    </div>
  )
}
