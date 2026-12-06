import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useAdminDispute, useAskDispute, useResolveDispute, type AdminDisputeDetail } from '@/api/admin'
import { Banner, Button, Icon, KeyValue, Modal, PhotoBox, RadioCard, ReceiptLines, Skeleton, Status, TextArea, TextField, disputeStatus, useToast } from '@/components/ui'
import { CATEGORY_LABELS, DecisionPanel, SectionTitle, deadlineText, duration, stamp } from '@/components/admin/parts'
import { QueryError } from '@/pages/system/QueryState'
import { dateRange, inr, num } from '@/lib/format'

type Kind = 'FULL' | 'PARTIAL' | 'NONE'

export default function AdminDisputeDetailPage() {
  const { id = '' } = useParams()
  const q = useAdminDispute(id)
  if (q.isLoading) {
    return (
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]" aria-busy="true" aria-label="Loading dispute">
        <div className="flex flex-col gap-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-20 w-3/4" /><Skeleton className="h-48" /></div>
        <Skeleton className="h-96" />
      </div>
    )
  }
  if (q.error || !q.data) return <QueryError error={q.error} retry={() => void q.refetch()} notFound={{ title: 'We cannot find this dispute', text: 'Go back to the dispute list.' }} />
  return <Detail d={q.data} />
}

const ROLE: Record<string, string> = { GUEST: 'guest', HOST: 'host', ADMIN: 'admin' }

function Detail({ d }: { d: AdminDisputeDetail }) {
  const { dispute, booking, stay, money } = d
  const toast = useToast()
  const resolve = useResolveDispute(dispute.id)
  const ask = useAskDispute(dispute.id)
  const done = dispute.status === 'RESOLVED' || dispute.status === 'CLOSED'
  const s = disputeStatus[dispute.status]

  const [kind, setKind] = useState<Kind>('PARTIAL')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [askOpen, setAskOpen] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)

  // Start the part refund at the claim, never over what the guest paid.
  useEffect(() => {
    if (!amount && dispute.amount > 0) setAmount(String(Math.min(dispute.amount, money.paid)))
  }, [dispute.amount, money.paid]) // eslint-disable-line react-hooks/exhaustive-deps

  const amountNum = Number(amount)
  const refund = kind === 'FULL' ? money.paid : kind === 'PARTIAL' && Number.isFinite(amountNum) ? amountNum : 0
  const label = kind === 'NONE' ? 'Close with no refund' : `Refund ${inr(refund)} and close`

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (kind === 'PARTIAL' && (!Number.isInteger(amountNum) || amountNum < 1 || amountNum > money.paid)) er.amount = `Enter a whole amount from ${inr(1)} to ${inr(money.paid)}.`
    if (!note.trim()) er.note = 'Write a note. Both sides read it, and it goes to the audit log.'
    setErrors(er)
    if (er.amount) return void amountRef.current?.focus()
    if (er.note) return void noteRef.current?.focus()
    resolve.mutate(
      { kind, amount: kind === 'PARTIAL' ? amountNum : 0, note: note.trim() },
      {
        onSuccess: () => toast.success(kind === 'NONE' ? `${dispute.id} is closed. No refund.` : `${dispute.id} is resolved. We start a ${inr(refund)} refund job.`),
        onError: (err) => {
          if (isApiError(err) && err.status === 422) setErrors({ amount: err.fieldErrors.amount ?? '', note: err.fieldErrors.note ?? '' })
          else if (isApiError(err, 'RESOLVED')) toast.error('Someone resolved this dispute already. The page shows the result.')
          else toast.error('We could not save the decision. Try again in a minute.')
        },
      },
    )
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-10">
        <div>
          <Link to="/admin/disputes" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline underline-offset-4">
            <Icon name="chevL" size={16} />
            All disputes
          </Link>
          <div className="mb-2 flex flex-wrap items-center gap-x-4">
            <Status tone={s.tone}>
              {dispute.status === 'AWAITING_PARTY' && d.waitingOn ? `Waiting for ${d.waitingOn}` : s.label}
            </Status>
            {!done ? <span className="text-[14px] text-ink-2">{duration(Date.now() - new Date(dispute.openedAt).getTime())} old</span> : null}
          </div>
          <h1 className="text-title-1 text-balance">{dispute.id}: {CATEGORY_LABELS[dispute.category].toLowerCase()}</h1>
          <p className="mt-3 max-w-2xl text-[16px] text-ink-2">
            Booking <span className="tabular">{booking.id}</span>, {stay.title}, {dateRange(booking.checkIn, booking.checkOut)}. Guest {d.guest.name}, host {d.host.name}.
          </p>
          {dispute.status === 'AWAITING_PARTY' && dispute.deadline ? (
            <Banner tone="warning" className="mt-4" icon>
              We wait for the {d.waitingOn ?? 'other side'}. The deadline is {deadlineText(dispute.deadline)}.
            </Banner>
          ) : null}
        </div>

        <section aria-labelledby="st-h" className="flex flex-col gap-1">
          <SectionTitle id="st-h">Statements</SectionTitle>
          {dispute.statements.length === 0 ? (
            <p className="py-3 text-ink-2">No statement yet.</p>
          ) : (
            <ol>
              {dispute.statements.map((st, i) => (
                <li key={i} className="border-b border-hairline py-4">
                  <p className="text-[14px]">
                    <strong className="font-bold">{st.name}, {ROLE[st.by]}</strong>{' '}
                    <span className="text-muted tabular">{stamp(st.at)}</span>
                  </p>
                  <p className="mt-1 max-w-prose text-[16px] leading-relaxed">{st.text}</p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="ev-h" className="flex flex-col gap-3">
          <SectionTitle id="ev-h">Evidence</SectionTitle>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {d.evidence.map((p) => (
              <li key={p.id}><PhotoBox photo={p} /></li>
            ))}
          </ul>
          <p className="text-[13px] text-muted">The demo shows blocks in place of the files.</p>
        </section>

        <section aria-labelledby="led-h" className="flex flex-col gap-3">
          <SectionTitle id="led-h">Payment ledger</SectionTitle>
          <ReceiptLines lines={d.ledger} total={money.paid} totalLabel="Guest paid" className="max-w-lg" />
          <KeyValue
            className="max-w-lg"
            rows={[
              { k: 'Refunded so far', v: inr(money.refunded) },
              { k: 'Booking status', v: booking.status.toLowerCase().replace(/_/g, ' ') },
            ]}
          />
        </section>

        <section aria-labelledby="pol-h" className="flex flex-col gap-2">
          <SectionTitle id="pol-h">Policy that applies: {d.policy.name}</SectionTitle>
          <p className="max-w-prose text-[15px] text-ink-2">{d.policy.text}</p>
        </section>
      </div>

      <DecisionPanel title={done ? 'Decision' : 'Money'}>
        <KeyValue
          className="mb-5"
          rows={[
            { k: 'Guest paid', v: inr(money.paid) },
            { k: 'Paid out to host', v: money.payout && money.payoutStatus !== 'ON_HOLD' ? inr(money.payout) : `${inr(0)}, on hold` },
            { k: 'Policy', v: d.policy.name },
          ]}
        />

        {done ? (
          <div className="flex flex-col gap-3">
            <Status tone="success">Resolved</Status>
            <p className="text-[17px] font-bold">
              {dispute.resolution?.kind === 'NONE' ? 'No refund' : `${dispute.resolution?.kind === 'FULL' ? 'Full refund' : 'Part refund'} ${inr(dispute.resolution?.amount ?? 0)} to the guest`}
            </p>
            <p className="text-[15px] text-ink-2">{dispute.resolution?.note}</p>
            {booking.refund ? (
              <p className="text-[14px] text-muted">
                Refund job: {booking.refund.status === 'REFUNDED' ? 'done' : booking.refund.status === 'FAILED' ? 'failed. Retry it from the overview' : 'in progress'}.
              </p>
            ) : null}
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-[17px] font-bold">Decision</legend>
              <RadioCard name="kind" value="FULL" checked={kind === 'FULL'} onChange={() => setKind('FULL')} title="Full refund" description={`${inr(money.paid)} to the guest`} />
              <RadioCard name="kind" value="PARTIAL" checked={kind === 'PARTIAL'} onChange={() => setKind('PARTIAL')} title="Part refund" />
              <RadioCard name="kind" value="NONE" checked={kind === 'NONE'} onChange={() => setKind('NONE')} title="No refund" />
            </fieldset>

            {kind === 'PARTIAL' ? (
              <TextField
                ref={amountRef}
                label="Amount to refund"
                prefix="₹"
                inputMode="numeric"
                autoComplete="off"
                value={amount ? num(Number(amount)) : ''}
                error={errors.amount}
                hint={dispute.amount > 0 ? `The claim is ${inr(dispute.amount)}. The most you can refund is ${inr(money.paid)}.` : `The most you can refund is ${inr(money.paid)}.`}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              />
            ) : null}

            <TextArea
              ref={noteRef}
              label="Note to both sides"
              hint="Both sides read this note. It goes to the audit log."
              rows={4}
              value={note}
              error={errors.note}
              onChange={(e) => setNote(e.target.value)}
            />

            <div className="flex flex-col gap-3">
              <Button type="submit" size="lg" block loading={resolve.isPending} loadingText="Saving">{label}</Button>
              <Button variant="secondary" block onClick={() => setAskOpen(true)}>Ask for more information</Button>
            </div>
          </form>
        )}
      </DecisionPanel>

      <AskModal
        open={askOpen}
        onClose={() => setAskOpen(false)}
        guest={d.guest.name}
        host={d.host.name}
        busy={ask.isPending}
        onSend={(party, message, fail) =>
          ask.mutate(
            { party, message },
            {
              onSuccess: () => {
                toast.success(`We asked the ${party === 'HOST' ? 'host' : 'guest'}. The deadline is 72 hours from now.`)
                setAskOpen(false)
              },
              onError: (err) => (isApiError(err) && err.status === 422 ? fail(err.fieldErrors.message ?? err.message) : toast.error('We could not send the question. Try again in a minute.')),
            },
          )
        }
      />
    </div>
  )
}

function AskModal({ open, onClose, guest, host, busy, onSend }: { open: boolean; onClose: () => void; guest: string; host: string; busy: boolean; onSend: (party: 'GUEST' | 'HOST', message: string, fail: (m: string) => void) => void }) {
  const [party, setParty] = useState<'GUEST' | 'HOST'>('HOST')
  const [message, setMessage] = useState('')
  const [err, setErr] = useState<string | undefined>()
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (open) {
      setMessage('')
      setErr(undefined)
    }
  }, [open])
  return (
    <Modal open={open} onClose={onClose} title="Ask for more information" description="The dispute waits for the answer. The deadline is 72 hours." size="sm" locked={busy}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!message.trim()) {
            setErr('Write what you need. For example: send the repair bill.')
            ref.current?.focus()
            return
          }
          onSend(party, message.trim(), setErr)
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[14px] font-semibold">Ask</legend>
          <RadioCard name="party" value="HOST" checked={party === 'HOST'} onChange={() => setParty('HOST')} title={`The host, ${host}`} />
          <RadioCard name="party" value="GUEST" checked={party === 'GUEST'} onChange={() => setParty('GUEST')} title={`The guest, ${guest}`} />
        </fieldset>
        <TextArea ref={ref} label="Your question" rows={3} value={message} error={err} onChange={(e) => setMessage(e.target.value)} placeholder="Send the repair bill or photos by the deadline." />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy} loadingText="Sending">Send question</Button>
        </div>
      </form>
    </Modal>
  )
}
