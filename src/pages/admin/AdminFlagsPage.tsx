import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useAdminFlags, useFlagAction, type AdminFlagRow, type FlagAction } from '@/api/admin'
import { Button, EmptyState, PageTitle, PhotoBox, Skeleton, Tabs, useToast } from '@/components/ui'
import { ReasonModal, stamp } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { plural } from '@/lib/format'

type Type = 'ALL' | 'LISTING' | 'REVIEW' | 'PHOTO' | 'USER'
const TYPE_LABEL = { LISTING: 'Listing', REVIEW: 'Review', PHOTO: 'Photo', USER: 'User' } as const

export default function AdminFlagsPage() {
  const [sp, setSp] = useSearchParams()
  const type = (sp.get('type') as Type) || 'ALL'
  const list = useAdminFlags(type)
  const act = useFlagAction()
  const toast = useToast()
  const [target, setTarget] = useState<{ row: AdminFlagRow; action: FlagAction } | null>(null)
  const [err, setErr] = useState<string | null>(null)

  if (list.error && !list.data) return <QueryError error={list.error} retry={() => void list.refetch()} />
  const c = list.data?.counts

  const copy = (row: AdminFlagRow, a: FlagAction) => {
    const t = row.flag.type
    const name = row.flag.targetLabel
    switch (a) {
      case 'KEEP': return { title: `Keep: ${name}`, text: 'The flag closes. The item stays.', button: 'Keep item', done: 'The flag is closed. The item stays.' }
      case 'HIDE':
        return t === 'USER'
          ? { title: `Suspend ${name}`, text: 'The user can log in and read, but cannot book, list or review.', button: 'Suspend user', done: 'The user is suspended.' }
          : t === 'LISTING'
            ? { title: `Hide ${name}`, text: 'A live listing goes offline. The host gets an email.', button: 'Hide listing', done: 'The listing is hidden. The host gets an email.' }
            : { title: `Hide ${name}`, text: 'Guests no longer see it. The owner gets an email.', button: `Hide ${TYPE_LABEL[t].toLowerCase()}`, done: 'The item is hidden. The owner gets an email.' }
      case 'WARN': return { title: `Warn ${row.owner || 'the owner'}`, text: 'We send a warning email. Nothing else changes.', button: 'Send warning', done: 'The warning email is sent.' }
      default: return { title: `Send to dispute: ${name}`, text: 'An admin handles this flag with the dispute team.', button: 'Send to dispute', done: 'The flag is now with the dispute team.' }
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageTitle title="Flags">Oldest first. Check each flag within 24 hours.</PageTitle>

      <Tabs<Type>
        label="Flag type"
        value={type}
        onChange={(v) => setSp(v === 'ALL' ? {} : { type: v }, { replace: true })}
        tabs={[
          { value: 'ALL', label: 'All', count: c?.ALL },
          { value: 'LISTING', label: 'Listings', count: c?.LISTING },
          { value: 'REVIEW', label: 'Reviews', count: c?.REVIEW },
          { value: 'PHOTO', label: 'Photos', count: c?.PHOTO },
          { value: 'USER', label: 'Users', count: c?.USER },
        ]}
      />

      <div aria-live="polite" aria-busy={list.isFetching} className="min-w-0">
        {!list.data ? (
          <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : list.data.items.length === 0 ? (
          <EmptyState title="No items to review.">No open flag in this tab.</EmptyState>
        ) : (
          <ul className="border-t border-hairline">
            {list.data.items.map((r) => {
              const f = r.flag
              return (
                <li key={f.id} className="grid gap-4 border-b border-hairline py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] lg:gap-8">
                  <div className="flex min-w-0 gap-4">
                    {r.photo ? <PhotoBox photo={r.photo} showCaption={false} className="hidden w-24 shrink-0 self-start xs:block" /> : null}
                    <div className="min-w-0">
                      <p className="text-[14px] text-muted">{TYPE_LABEL[f.type]}</p>
                      <h2 className="text-[17px] font-bold leading-snug">
                        {r.quote ? `“${r.quote}”` : f.targetLabel}
                      </h2>
                      <p className="text-[14px] text-muted">{r.context}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-[15px]">{f.reason}</p>
                    <p className="text-[14px] text-muted">Reported by {f.reporter}, {stamp(f.createdAt)}</p>
                    <p className={f.reports >= 2 ? 'text-[14px] font-semibold text-warning' : 'text-[14px] text-muted'}>{plural(f.reports, 'report')}</p>
                  </div>
                  <div className="flex flex-col gap-1 lg:items-end" role="group" aria-label={`Actions for ${f.targetLabel}`}>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => { setErr(null); setTarget({ row: r, action: 'KEEP' }) }}>Keep</Button>
                      <Button size="sm" variant="secondary" onClick={() => { setErr(null); setTarget({ row: r, action: 'HIDE' }) }}>{f.type === 'USER' ? 'Suspend' : 'Hide'}</Button>
                    </div>
                    <div className="flex flex-wrap gap-x-1">
                      <Button size="sm" variant="ghost" className="min-h-11! underline underline-offset-4" onClick={() => { setErr(null); setTarget({ row: r, action: 'WARN' }) }}>Warn user</Button>
                      <Button size="sm" variant="ghost" className="min-h-11! underline underline-offset-4" onClick={() => { setErr(null); setTarget({ row: r, action: 'SEND_TO_DISPUTE' }) }}>Send to dispute</Button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {target ? (
        <ReasonModal
          open
          onClose={() => setTarget(null)}
          title={copy(target.row, target.action).title}
          description={copy(target.row, target.action).text}
          confirmLabel={copy(target.row, target.action).button}
          danger={target.action === 'HIDE'}
          busy={act.isPending}
          error={err}
          onConfirm={(reason) =>
            act.mutate(
              { id: target.row.flag.id, action: target.action, reason },
              {
                onSuccess: () => {
                  toast.success(copy(target.row, target.action).done)
                  setTarget(null)
                },
                onError: (e) => {
                  if (isApiError(e) && (e.status === 422 || e.status === 409)) setErr(e.fieldErrors.reason ?? e.message)
                  else toast.error('We could not save this action. Try again in a minute.')
                },
              },
            )
          }
        />
      ) : null}
    </div>
  )
}
