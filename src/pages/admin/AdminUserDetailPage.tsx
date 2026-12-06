import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { isApiError } from '@/api/client'
import { auditLabel, useAdminUser, useUserAction, type AdminUserDetail, type UserAction } from '@/api/admin'
import { BookingStatusTag, EmptyState, Icon, ListingStatusTag, PhotoBox, RadioCard, Skeleton, Status, Tabs, Button, useToast } from '@/components/ui'
import { DecisionPanel, ReasonModal, SectionTitle, TableWrap, roleList, stamp, tdCls, thCls } from '@/components/admin/parts'
import { USER_STATUS } from './AdminUsersPage'
import { QueryError } from '@/pages/system/QueryState'
import { date, dateRange, inr, plural } from '@/lib/format'

type Tab = 'bookings' | 'listings' | 'reviews' | 'reports' | 'audit'

export default function AdminUserDetailPage() {
  const { id = '' } = useParams()
  const q = useAdminUser(id)
  if (q.isLoading) {
    return (
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true" aria-label="Loading user">
        <div className="flex flex-col gap-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-16 w-2/3" /><Skeleton className="h-40" /></div>
        <Skeleton className="h-80" />
      </div>
    )
  }
  if (q.error || !q.data) return <QueryError error={q.error} retry={() => void q.refetch()} notFound={{ title: 'We cannot find this user', text: 'The account may be deleted. Go back to the user list.' }} />
  return <Detail d={q.data} />
}

const ACTION_COPY: Record<UserAction, { title: string; text: string; button: string; danger?: boolean; done: string }> = {
  SUSPEND: { title: 'Suspend the account', text: 'The user can log in and read, but cannot book, list or review.', button: 'Suspend', danger: true, done: 'is suspended' },
  REINSTATE: { title: 'Reinstate the account', text: 'The user can book, list and review again.', button: 'Reinstate', done: 'is active again' },
  ADD_HOST: { title: 'Add the host role', text: 'The user can create listings.', button: 'Add host role to', done: 'is now a host' },
  REMOVE_HOST: { title: 'Remove the host role', text: 'Live listings go offline.', button: 'Remove host role from', danger: true, done: 'is no longer a host' },
  FORCE_PASSWORD_RESET: { title: 'Ask for a new password', text: 'The user must set a new password at the next log-in.', button: 'Ask a new password from', done: 'must set a new password' },
  WARN: { title: 'Warn only', text: 'Send an email. No limits.', button: 'Send a warning to', done: 'got a warning email' },
}

function Detail({ d }: { d: AdminUserDetail }) {
  const u = d.user
  const name = `${u.firstName} ${u.lastName}`
  const toast = useToast()
  const act = useUserAction(u.id)
  const [tab, setTab] = useState<Tab>('bookings')
  const isHost = u.roles.includes('HOST')
  const isAdmin = u.roles.includes('ADMIN')

  const actions: UserAction[] = useMemo(() => {
    const a: UserAction[] = []
    if (u.status === 'SUSPENDED') a.push('REINSTATE')
    else if (!isAdmin) a.push('SUSPEND')
    if (isHost) { if (!isAdmin) a.push('REMOVE_HOST') } else a.push('ADD_HOST')
    a.push('FORCE_PASSWORD_RESET', 'WARN')
    return a
  }, [u.status, isHost, isAdmin])

  const [action, setAction] = useState<UserAction>(actions[0])
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const selected = actions.includes(action) ? action : actions[0]

  const happened = useMemo(() => {
    const items = [
      ...d.reports.map((f) => ({ at: f.createdAt, title: `Flag on ${f.targetLabel}: ${f.reason.toLowerCase()}`, sub: `Reporter: ${f.reporter}` })),
      ...d.audit.map((a) => ({ at: a.at, title: `${auditLabel(a.action)}`, sub: `${a.actor}: ${a.reason}` })),
    ]
    return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
  }, [d])

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-10">
        <div>
          <Link to="/admin/users" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline underline-offset-4">
            <Icon name="chevL" size={16} />
            All users
          </Link>
          <h1 className="text-title-1 text-balance break-words">{name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            <Status tone={USER_STATUS[u.status].tone}>{USER_STATUS[u.status].label}</Status>
            {d.recentFlags > 0 ? <Status tone="warning">{plural(d.recentFlags, 'flag')} in 7 days</Status> : null}
            {u.phone ? <Status tone="success">Phone verified</Status> : null}
            {u.idVerified ? <Status tone="success">ID verified</Status> : null}
          </div>
          <p className="mt-3 max-w-2xl break-words text-[16px] text-ink-2">
            {u.email}{u.phone ? `, ${u.phone}` : ''}. Joined {date(u.joinedAt)}. Roles: {roleList(u.roles).toLowerCase()}.
          </p>
        </div>

        <section aria-labelledby="what-h" className="flex flex-col gap-2">
          <SectionTitle id="what-h">What happened</SectionTitle>
          {happened.length === 0 ? (
            <p className="py-2 text-[15px] text-ink-2">Nothing yet. No flag and no admin action for this user.</p>
          ) : (
            <ul>
              {happened.map((h, i) => (
                <li key={i} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-4 border-b border-hairline py-3">
                  <span className="text-[14px] text-muted tabular">{stamp(h.at)}</span>
                  <span>
                    <span className="block font-bold">{h.title}</span>
                    <span className="block text-[14px] text-muted">{h.sub}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Records" className="flex flex-col gap-4">
          <Tabs<Tab>
            label="User records"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'bookings', label: 'Bookings', count: d.bookings.length },
              { value: 'listings', label: 'Listings', count: d.listings.length },
              { value: 'reviews', label: 'Reviews', count: d.reviews.length },
              { value: 'reports', label: 'Reports', count: d.reports.length },
              { value: 'audit', label: 'Audit', count: d.audit.length },
            ]}
          />
          <div role="tabpanel" aria-label={tab}>
            {tab === 'bookings' ? (
              d.bookings.length === 0 ? <EmptyState title="No bookings.">This user has not booked a stay.</EmptyState> : (
                <TableWrap label="Bookings">
                  <table className="w-full min-w-[620px] border-collapse">
                    <caption className="sr-only">Bookings of {name}</caption>
                    <thead><tr className="border-b-2 border-ink">
                      <th scope="col" className={thCls}>Booking</th><th scope="col" className={thCls}>Stay</th><th scope="col" className={thCls}>Dates</th><th scope="col" className={thCls}>Status</th><th scope="col" className={`${thCls} text-right`}>Total</th>
                    </tr></thead>
                    <tbody>
                      {d.bookings.map((b) => (
                        <tr key={b.id} className="border-b border-hairline">
                          <th scope="row" className={`${tdCls} text-left font-semibold tabular`}>{b.id}</th>
                          <td className={tdCls}>{b.stayTitle}</td>
                          <td className={`${tdCls} whitespace-nowrap`}>{dateRange(b.checkIn, b.checkOut)}</td>
                          <td className={tdCls}><BookingStatusTag status={b.status} /></td>
                          <td className={`${tdCls} text-right tabular`}>{inr(b.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )
            ) : null}
            {tab === 'listings' ? (
              d.listings.length === 0 ? <EmptyState title="No listings.">This user does not host a stay.</EmptyState> : (
                <ul>
                  {d.listings.map((l) => (
                    <li key={l.id} className="flex items-center gap-4 border-b border-hairline py-3">
                      <PhotoBox photo={l.photo} showCaption={false} ratio="aspect-[4/3]" className="w-20 shrink-0" />
                      <Link to={`/admin/listings/${l.id}`} className="min-w-0 flex-1 font-bold underline underline-offset-4">{l.title}</Link>
                      <ListingStatusTag status={l.status} />
                    </li>
                  ))}
                </ul>
              )
            ) : null}
            {tab === 'reviews' ? (
              d.reviews.length === 0 ? <EmptyState title="No reviews.">This user has not written a review.</EmptyState> : (
                <ul>
                  {d.reviews.map((r) => (
                    <li key={r.id} className="border-b border-hairline py-3">
                      <p className="text-[14px] text-muted">{r.stayTitle}, {date(r.date)}, {r.rating} of 5{r.status === 'HIDDEN' ? ', hidden' : ''}</p>
                      <p className="text-[15px]">{r.text}</p>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
            {tab === 'reports' ? (
              d.reports.length === 0 ? <EmptyState title="No reports.">Nobody flagged this user or their items.</EmptyState> : (
                <ul>
                  {d.reports.map((f) => (
                    <li key={f.id} className="border-b border-hairline py-3">
                      <p className="font-bold">{f.targetLabel}</p>
                      <p className="text-[15px] text-ink-2">{f.reason}. Reporter: {f.reporter}. {plural(f.reports, 'report')}, {stamp(f.createdAt)}.</p>
                    </li>
                  ))}
                </ul>
              )
            ) : null}
            {tab === 'audit' ? (
              d.audit.length === 0 ? <EmptyState title="No admin actions.">No admin acted on this account.</EmptyState> : (
                <TableWrap label="Audit history">
                  <table className="w-full min-w-[560px] border-collapse">
                    <caption className="sr-only">Admin actions on {name}</caption>
                    <thead><tr className="border-b-2 border-ink">
                      <th scope="col" className={thCls}>When</th><th scope="col" className={thCls}>Who</th><th scope="col" className={thCls}>Action</th><th scope="col" className={thCls}>Reason</th>
                    </tr></thead>
                    <tbody>
                      {d.audit.map((a) => (
                        <tr key={a.id} className="border-b border-hairline">
                          <th scope="row" className={`${tdCls} whitespace-nowrap text-left font-normal tabular`}>{stamp(a.at)}</th>
                          <td className={tdCls}>{a.actor}</td>
                          <td className={tdCls}>{auditLabel(a.action)}</td>
                          <td className={tdCls}>{a.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              )
            ) : null}
          </div>
        </section>
      </div>

      <DecisionPanel title="Act on this account">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setErr(null)
            setOpen(true)
          }}
          className="flex flex-col gap-5"
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Action</legend>
            {actions.map((a) => (
              <RadioCard key={a} name="user-action" value={a} checked={selected === a} onChange={() => setAction(a)} title={ACTION_COPY[a].title} description={ACTION_COPY[a].text} />
            ))}
          </fieldset>
          <Button type="submit" size="lg" block variant={ACTION_COPY[selected].danger ? 'danger' : 'primary'}>
            {ACTION_COPY[selected].button} {name}
          </Button>
          <p className="text-[13px] text-muted">Next, you write a reason. It goes to the audit log.</p>
        </form>
      </DecisionPanel>

      <ReasonModal
        open={open}
        onClose={() => setOpen(false)}
        title={`${ACTION_COPY[selected].title}: ${name}`}
        description={ACTION_COPY[selected].text}
        confirmLabel={`${ACTION_COPY[selected].button} ${name}`}
        danger={ACTION_COPY[selected].danger}
        busy={act.isPending}
        error={err}
        onConfirm={(reason) =>
          act.mutate(
            { action: selected, reason },
            {
              onSuccess: () => {
                toast.success(`${name} ${ACTION_COPY[selected].done}. The audit log has your reason.`)
                setOpen(false)
              },
              onError: (e) => {
                if (isApiError(e) && (e.status === 409 || e.status === 422)) setErr(e.fieldErrors.reason ?? e.message)
                else toast.error('We could not save this action. Try again in a minute.')
              },
            },
          )
        }
      />
    </div>
  )
}
