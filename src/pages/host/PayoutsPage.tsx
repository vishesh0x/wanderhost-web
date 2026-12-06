import { useState } from 'react'
import { Link } from 'react-router'
import { usePayouts, type PayoutsData } from '@/api/host'
import { Button, EmptyState, Modal, PageTitle, Skeleton, Stat, Status } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { date, inr, plural } from '@/lib/format'

const STATUS = {
  PAID: { label: 'Paid', tone: 'success' },
  SCHEDULED: { label: 'Scheduled', tone: 'warning' },
  ON_HOLD: { label: 'On hold', tone: 'error' },
} as const

export default function PayoutsPage() {
  const q = usePayouts()
  if (q.error) return <QueryError error={q.error} retry={q.refetch} />
  return (
    <div className="flex flex-col gap-8">
      <PageTitle title="Payouts" />
      {q.isLoading || !q.data ? (
        <div aria-busy="true" aria-label="Loading payouts" className="flex flex-col gap-6">
          <Skeleton className="h-28" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <Body d={q.data} />
      )}
    </div>
  )
}

function Body({ d }: { d: PayoutsData }) {
  const [change, setChange] = useState(false)
  const hold = d.items.filter((i) => i.status === 'ON_HOLD')
  return (
    <>
      <section aria-label="Totals" className="grid grid-cols-1 gap-6 border-y border-hairline py-7 sm:grid-cols-3">
        <Stat label={`Paid in ${d.paidThisMonth.label}`} value={inr(d.paidThisMonth.amount)} note={plural(d.paidThisMonth.count, 'payout')} />
        <Stat
          label="On its way"
          value={inr(d.onItsWay.amount)}
          note={d.onItsWay.nextDate ? `${plural(d.onItsWay.count, 'payout')}. The next one reaches your bank on ${date(d.onItsWay.nextDate, { year: false })}` : 'Nothing on its way'}
        />
        <Stat
          label="On hold"
          value={inr(hold.reduce((a, h) => a + h.amount, 0))}
          note={hold.length ? `${plural(hold.length, 'payout')}. Our team checks this payout` : 'Nothing on hold'}
          noteTone={hold.length ? 'warning' : undefined}
        />
      </section>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        {d.items.length === 0 ? (
          <EmptyState title="No payouts yet">We pay you 24 hours after each guest checks in. Your first payout shows here after your first guest arrives.</EmptyState>
        ) : (
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left">
              <caption className="sr-only">Payouts, newest first</caption>
              <thead>
                <tr className="border-b border-ink text-[14px] font-medium text-muted">
                  <th scope="col" className="px-3 pb-2 font-medium">Date</th>
                  <th scope="col" className="hidden px-3 pb-2 font-medium sm:table-cell">Booking</th>
                  <th scope="col" className="px-3 pb-2 font-medium">Guest and stay</th>
                  <th scope="col" className="px-3 pb-2 text-right font-medium">Amount</th>
                  <th scope="col" className="px-3 pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((p) => (
                  <tr key={p.id} className="border-b border-hairline align-top text-[15px]">
                    <td className="px-3 py-3.5 whitespace-nowrap">{date(p.date, { year: false })}</td>
                    <td className="hidden px-3 py-3.5 sm:table-cell">
                      {p.linkable ? (
                        <Link to={`/host/reservations/${p.bookingId}`} className="tabular underline underline-offset-4">
                          {p.bookingId}
                        </Link>
                      ) : (
                        <span className="tabular text-ink-2">{p.bookingId}</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      {p.guestName}
                      <span className="block text-[14px] text-ink-2">{p.stayTitle}</span>
                    </td>
                    <td className="tabular px-3 py-3.5 text-right font-semibold">{inr(p.amount)}</td>
                    <td className="px-3 py-3.5">
                      <Status tone={STATUS[p.status].tone} className="text-[13px]">
                        {STATUS[p.status].label}
                      </Status>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <aside aria-label="Payout account" className="h-fit rounded-md bg-stone p-6">
          <h2 className="text-title-3">Payout account</h2>
          <p className="mt-3 font-bold">{d.account.kind === 'UPI' ? 'UPI' : d.account.bank}</p>
          <p className="text-[17px]">{d.account.kind === 'UPI' ? d.account.upi : `Account ending ${d.account.last4}`}</p>
          <p className="text-ink-2">{d.account.holder}</p>
          {d.account.verified ? <Status tone="success" className="mt-3 text-[13px]">Verified</Status> : null}
          <p className="mt-3 text-[14px] text-ink-2">We pay 24 hours after each check-in. Banks take 1 to 2 working days.</p>
          <Button variant="secondary" block className="mt-4" onClick={() => setChange(true)}>
            Change payout account
          </Button>
        </aside>
      </div>
      <Modal open={change} onClose={() => setChange(false)} size="sm" title="Change your payout account" footer={<Button onClick={() => setChange(false)}>Close</Button>}>
        <p className="text-[16px] text-ink-2">To protect your money, our support team changes the payout account for you. Send us the new details from the email address on your account. We confirm the change within 1 working day. Payouts that are on their way go to the old account.</p>
      </Modal>
    </>
  )
}
