import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import type { Booking, Quote } from '@/lib/types'
import { api, isApiError, newIdempotencyKey, type ApiError } from '@/api/client'
import { qk, useQuote, useStay } from '@/api/public'
import { useCreateBooking, usePaymentResult } from '@/api/guest'
import { useAuth } from '@/auth/AuthContext'
import { tripSearch, useTripQuery, guestTotal } from '@/lib/searchState'
import { dateRange, guestsLabel, inr, plural } from '@/lib/format'
import { policyText } from '@/lib/pricing'
import { Banner, Button, ButtonLink, Checkbox, Icon, PhotoBox, RadioCard, ReceiptLines, Skeleton, TextArea, TextField, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import {
  CheckoutSection,
  ConflictBanner,
  DatesModal,
  GuestsModal,
  HoldTimer,
  PaymentStepModal,
  PriceChangedPanel,
  SummaryPanel,
  TripRow,
  type Suggestion,
} from '@/components/guest/CheckoutParts'
import { formatCard, formatExpiry, rulesLine } from '@/components/guest/helpers'

const HOLD_MS = 10 * 60_000

type CheckoutBanner =
  | { kind: 'declined' }
  | { kind: 'conflict'; suggestions: Suggestion[] }
  | { kind: 'unverified' }
  | { kind: 'suspended' }
  | { kind: 'notComplete' }
  | { kind: 'error'; text: string }

type FieldKey = 'message' | 'phone' | 'card' | 'name' | 'expiry' | 'cvc' | 'upi' | 'accept'
const FIELD_ORDER: FieldKey[] = ['message', 'phone', 'card', 'name', 'expiry', 'cvc', 'upi', 'accept']
const fieldId = (k: FieldKey) => `co-${k}`

function formatPhone(d: string) {
  return d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d
}

function cleanPhone(v: string) {
  let d = v.replace(/\D/g, '')
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2)
  return d.slice(0, 10)
}

export default function CheckoutPage() {
  const { stayId = '' } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const { trip, update } = useTripQuery()
  const { checkIn, checkOut, guests } = trip
  const guestN = guestTotal(guests)

  const stayQ = useStay(stayId)
  const quoteQ = useQuote(stayId, checkIn, checkOut, guestN)
  const quote = quoteQ.data
  const stay = stayQ.data?.stay
  const host = stayQ.data?.host

  const create = useCreateBooking()
  const payResult = usePaymentResult()
  const keyRef = useRef(newIdempotencyKey())
  const sigRef = useRef<string | null>(null)

  /* ---------------- form state ---------------- */
  const [message, setMessage] = useState('')
  const [phone, setPhone] = useState(() => cleanPhone(user?.phone ?? ''))
  const [method, setMethod] = useState<'CARD' | 'UPI'>('CARD')
  const [card, setCard] = useState('')
  const [cardName, setCardName] = useState(() => (user ? `${user.firstName} ${user.lastName}` : ''))
  const [expiry, setExpiry] = useState('')
  const [cvc, setCvc] = useState('')
  const [upi, setUpi] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})

  /* ---------------- flow state ---------------- */
  const [banner, setBanner] = useState<CheckoutBanner | null>(null)
  const [priceChange, setPriceChange] = useState<{ old: number; next: number; local?: boolean } | null>(null)
  const [step, setStep] = useState<Booking | null>(null)
  const [stepError, setStepError] = useState<string | null>(null)
  const [datesOpen, setDatesOpen] = useState(false)
  const [guestsOpen, setGuestsOpen] = useState(false)
  const [resending, setResending] = useState(false)

  const busy = create.isPending || payResult.isPending

  /* ---------------- hold timer ---------------- */
  const holdKey = `wh.hold.${stayId}|${checkIn}|${checkOut}|${guestN}`
  const [holdEnd, setHoldEnd] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [checking, setChecking] = useState(false)
  const renewing = useRef(false)

  const startHold = useCallback(
    (key: string) => {
      const stored = Number(sessionStorage.getItem(key))
      const end = stored > Date.now() ? stored : Date.now() + HOLD_MS
      try {
        sessionStorage.setItem(key, String(end))
      } catch {
        /* storage can be off */
      }
      setNow(Date.now())
      setHoldEnd(end)
    },
    [],
  )

  useEffect(() => {
    if (!quote || quoteQ.isPlaceholderData) {
      setHoldEnd(null)
      return
    }
    startHold(holdKey)
  }, [holdKey, quote?.id, quoteQ.isPlaceholderData]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (holdEnd === null) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [holdEnd])

  const holdMs = holdEnd === null ? null : Math.max(0, holdEnd - now)

  const renewHold = useCallback(async () => {
    if (renewing.current) return
    renewing.current = true
    setChecking(true)
    const old = qc.getQueryData<Quote>(qk.quote(stayId, checkIn, checkOut, guestN))
    try {
      const fresh = await api<Quote>(`/stays/${stayId}/quote`, { query: { checkIn, checkOut, guests: guestN } })
      try {
        sessionStorage.removeItem(holdKey)
      } catch {
        /* ignore */
      }
      startHold(holdKey)
      if (old && old.total !== fresh.total) {
        qc.setQueryData(qk.quote(stayId, checkIn, checkOut, guestN), fresh)
        setPriceChange({ old: old.total, next: fresh.total, local: true })
      } else {
        toast.info('Your hold ended, so we checked again. The dates are still free. We placed a new 10-minute hold.')
      }
    } catch (e) {
      if (isApiError(e, 'DATES_TAKEN')) setBanner({ kind: 'conflict', suggestions: (e.problem.suggestions as Suggestion[]) ?? [] })
      else setBanner({ kind: 'error', text: isApiError(e) ? e.message : 'We could not check your dates. Try again.' })
    } finally {
      setChecking(false)
      renewing.current = false
    }
  }, [qc, stayId, checkIn, checkOut, guestN, holdKey, startHold, toast])

  useEffect(() => {
    if (holdMs === 0 && !busy && !step && !checking) void renewHold()
  }, [holdMs, busy, step, checking, renewHold])

  /* ---------------- leave warning while payment runs ---------------- */
  useEffect(() => {
    if (!busy) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [busy])

  /* ---------------- banner into view ---------------- */
  const alertRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (banner || priceChange) alertRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [banner, priceChange])

  /* ---------------- derived ---------------- */
  const quoteErr = quoteQ.error
  const quoteConflict = isApiError(quoteErr, 'DATES_TAKEN') ? ((quoteErr.problem.suggestions as Suggestion[]) ?? []) : null
  const quoteRuleError = isApiError(quoteErr) && quoteErr.status >= 400 && quoteErr.status < 500 && !quoteConflict ? quoteErr : null
  const conflict = banner?.kind === 'conflict' ? banner.suggestions : quoteConflict

  const backToStay = `/stays/${stayId}${tripSearch(trip)}`
  const similar = `/search${tripSearch({ location: stay?.region ?? '', checkIn, checkOut, guests })}`

  const instant = stay?.availability.instantBook ?? quote?.instantBook ?? true
  const hostFirst = host?.firstName ?? 'the host'
  const updating = quoteQ.isFetching && !!quote
  const canSubmit = !!quote && !quoteQ.isPlaceholderData && !quoteQ.isFetching && !conflict && !priceChange && !checking && !busy

  const sameDates = useMemo(() => ({ checkIn, checkOut }), [checkIn, checkOut])

  function setDates(s: { checkIn: string; checkOut: string }) {
    setBanner(null)
    setPriceChange(null)
    update({ checkIn: s.checkIn, checkOut: s.checkOut })
  }

  /* ---------------- validation ---------------- */
  function validate() {
    const e: Partial<Record<FieldKey, string>> = {}
    if (!instant && !message.trim()) e.message = `Write a message to ${hostFirst}. Requests need one.`
    if (!/^[6-9]\d{9}$/.test(phone)) e.phone = 'Type a 10-digit mobile number.'
    if (method === 'CARD') {
      if (card.replace(/\D/g, '').length !== 16) e.card = 'Type the 16 digits on your card.'
      if (cardName.trim().length < 2) e.name = 'Type the name on your card.'
      const m = /^(\d{2})\/(\d{2})$/.exec(expiry)
      if (!m || +m[1] < 1 || +m[1] > 12) e.expiry = 'Use the form MM/YY, for example 08/29.'
      else {
        const end = new Date(2000 + +m[2], +m[1], 1)
        if (end <= new Date()) e.expiry = 'This card has expired. Use another card.'
      }
      if (!/^\d{3,4}$/.test(cvc)) e.cvc = 'Type the 3 or 4 digits on the back.'
    } else if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upi.trim())) {
      e.upi = 'Type your UPI ID, for example name@bank.'
    }
    if (!accepted) e.accept = 'Accept the rules to continue.'
    return e
  }

  function focusFirst(errs: Partial<Record<FieldKey, string>>) {
    const first = FIELD_ORDER.find((k) => errs[k])
    if (!first) return
    requestAnimationFrame(() => {
      const el = document.getElementById(fieldId(first))
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el?.focus({ preventScroll: true })
    })
  }

  /* ---------------- submit ---------------- */
  async function submit(accept = false, expected?: number) {
    if (busy || !quote || !checkIn || !checkOut) return
    const errs = validate()
    setErrors(errs)
    if (Object.keys(errs).length) {
      focusFirst(errs)
      return
    }
    setBanner(null)
    const digits = card.replace(/\D/g, '')
    // One key for one intent. A new key only when the guest changes what they pay or book.
    const sig = JSON.stringify([stayId, checkIn, checkOut, guests, message.trim(), method, method === 'CARD' ? digits : upi.trim()])
    if (sigRef.current !== null && sigRef.current !== sig) keyRef.current = newIdempotencyKey()
    sigRef.current = sig
    try {
      const b = await create.mutateAsync({
        key: keyRef.current,
        body: {
          stayId,
          checkIn,
          checkOut,
          guests,
          message: message.trim() || undefined,
          phone: `+91 ${formatPhone(phone)}`,
          method,
          cardNumber: method === 'CARD' ? digits : undefined,
          upiId: method === 'UPI' ? upi.trim() : undefined,
          expectedTotal: expected ?? quote.total,
          acceptNewTotal: accept || undefined,
        },
      })
      if (b.payment.status === 'REQUIRES_ACTION') {
        setStepError(null)
        setStep(b)
      } else {
        nav(`/trips/${b.id}/confirmation`, { replace: true })
      }
    } catch (e) {
      handleError(e as ApiError)
    }
  }

  function handleError(e: unknown) {
    if (isApiError(e, 'CARD_DECLINED')) setBanner({ kind: 'declined' })
    else if (isApiError(e, 'DATES_TAKEN')) setBanner({ kind: 'conflict', suggestions: (e.problem.suggestions as Suggestion[]) ?? [] })
    else if (isApiError(e, 'PRICE_CHANGED')) setPriceChange({ old: Number(e.problem.oldTotal), next: Number(e.problem.newTotal) })
    else if (isApiError(e, 'EMAIL_NOT_VERIFIED')) setBanner({ kind: 'unverified' })
    else if (isApiError(e, 'ACCOUNT_SUSPENDED')) setBanner({ kind: 'suspended' })
    else if (isApiError(e) && e.status === 422 && Object.keys(e.fieldErrors).length) {
      const errs: Partial<Record<FieldKey, string>> = {}
      for (const [k, v] of Object.entries(e.fieldErrors)) if ((FIELD_ORDER as string[]).includes(k)) errs[k as FieldKey] = v
      setErrors(errs)
      focusFirst(errs)
    } else if (isApiError(e, 'NETWORK')) setBanner({ kind: 'error', text: 'We could not reach WanderHost. Check your connection. We keep your details. Try again.' })
    else if (isApiError(e)) setBanner({ kind: 'error', text: `Something broke on our side. Try again in a minute.${e.problem.traceId ? ` If it happens again, give support this code: ${e.problem.traceId}.` : ''}` })
    else setBanner({ kind: 'error', text: 'Something broke on our side. Try again in a minute.' })
  }

  async function approveStep() {
    if (!step) return
    setStepError(null)
    try {
      await payResult.mutateAsync({ id: step.id, approved: true })
      setStep(null)
      nav(`/trips/${step.id}/confirmation`, { replace: true })
    } catch (e) {
      setStepError(isApiError(e) ? e.message : 'We could not finish the payment. Try again.')
    }
  }

  async function cancelStep() {
    if (!step) return
    const id = step.id
    setStep(null)
    try {
      await payResult.mutateAsync({ id, approved: false })
    } catch {
      /* the hold ends by itself */
    }
    // The old booking is closed. A new try is a new intent, so it gets a new key.
    keyRef.current = newIdempotencyKey()
    sigRef.current = null
    setBanner({ kind: 'notComplete' })
  }

  function acceptPrice() {
    if (!priceChange) return
    if (priceChange.local) {
      setPriceChange(null)
      return
    }
    const next = priceChange.next
    setPriceChange(null)
    void submit(true, next)
  }

  async function resendLink() {
    setResending(true)
    try {
      await api('/auth/resend-verification', { method: 'POST' })
      toast.success(`We sent a new link to ${user?.email}.`)
    } catch {
      toast.error('We could not send the link. Try again in a minute.')
    } finally {
      setResending(false)
    }
  }

  /* ---------------- render ---------------- */
  if (stayQ.error) return <QueryError error={stayQ.error} retry={stayQ.refetch} notFound={{ title: 'We cannot find this stay', text: 'The link may be old. Search for a stay.' }} />
  if (!checkIn || !checkOut)
    return (
      <div className="mx-auto max-w-[1160px] px-4 py-10 sm:px-8">
        <h1 className="text-title-1">Confirm and pay</h1>
        <div className="mt-8 max-w-xl">
          <Banner tone="warning" title="Pick your dates first." action={<ButtonLink to={`/stays/${stayId}${tripSearch({ guests })}`} variant="secondary" size="sm">Back to the stay</ButtonLink>}>
            We need check-in and check-out days to show the price.
          </Banner>
        </div>
      </div>
    )
  if (quoteErr && !quoteConflict && !quoteRuleError) return <QueryError error={quoteErr} retry={quoteQ.refetch} />
  if (stayQ.isLoading || !stay) return <CheckoutSkeleton />

  const total = quote?.total
  const nights = quote?.nights
  const ctaLabel = instant ? `Confirm and pay${total ? ' ' + inr(total) : ''}` : 'Request to book'
  const hasBlockingState = !!conflict || !!quoteRuleError

  return (
    <div className="mx-auto max-w-[1160px] px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="text-title-1">Confirm and pay</h1>
      {!instant ? (
        <p className="mt-3 max-w-xl text-[16px] text-ink-2">
          {hostFirst} reads each request. You get an answer in 24 hours. We do not charge you until {hostFirst} accepts.
        </p>
      ) : null}

      <div className="mt-8 grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {/* Mobile summary: the full panel shows from lg up */}
          <div className="mb-6 rounded-md bg-stone p-4 lg:hidden">
            <div className="flex items-center gap-3">
              <PhotoBox photo={stay.photos[0]} ratio="aspect-square" showCaption={false} className="w-16 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">{stay.title}</p>
                <p className="text-[13px] text-ink-2">
                  {dateRange(checkIn, checkOut)}
                  {nights ? `, ${plural(nights, 'night')}` : ''}
                </p>
              </div>
              {total ? <p className="text-number text-[24px] leading-none">{inr(total)}</p> : null}
            </div>
            {quote ? (
              <details className="mt-3 border-t border-line/70 pt-3">
                <summary className="flex min-h-9 cursor-pointer items-center text-[14px] font-semibold">See the price lines</summary>
                <ReceiptLines lines={quote.lines} total={quote.total} dim={updating} className="mt-3" />
              </details>
            ) : (
              <Skeleton className="mt-3 h-5 w-1/2" />
            )}
            <HoldTimer holdMs={holdMs} checking={checking} className="mt-3" />
          </div>

          <div ref={alertRef} className="scroll-mt-24 space-y-4 empty:hidden">
            {conflict ? (
              <ConflictBanner checkIn={checkIn} checkOut={checkOut} suggestions={conflict} onPick={(s) => setDates(s)} onChangeDates={() => setDatesOpen(true)} searchTo={similar} />
            ) : null}
            {quoteRuleError ? (
              <Banner
                tone="error"
                live
                title={quoteRuleError.message + '.'}
                action={
                  <Button variant="secondary" size="sm" onClick={() => setDatesOpen(true)}>
                    Change dates
                  </Button>
                }
              >
                Change your dates or guests, or go back to the stay.{' '}
                <Link to={backToStay} className="font-semibold underline underline-offset-4">
                  Back to the stay
                </Link>
              </Banner>
            ) : null}
            {priceChange ? <PriceChangedPanel oldTotal={priceChange.old} newTotal={priceChange.next} busy={busy} onAccept={acceptPrice} onBack={() => (priceChange.local ? setPriceChange(null) : nav(backToStay))} /> : null}
            {banner?.kind === 'declined' ? (
              <Banner
                tone="error"
                live
                title="Your bank declined the payment."
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setMethod('CARD')
                        setCard('')
                        setBanner(null)
                        requestAnimationFrame(() => document.getElementById(fieldId('card'))?.focus())
                      }}
                    >
                      Use another card
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setMethod('UPI')
                        setBanner(null)
                        requestAnimationFrame(() => document.getElementById(fieldId('upi'))?.focus())
                      }}
                    >
                      Pay with UPI
                    </Button>
                  </div>
                }
              >
                Use another card or UPI. We did not charge you. We still hold your dates{holdMs !== null && holdMs > 0 ? ` for ${plural(Math.ceil(holdMs / 60_000), 'minute')}` : ''}.
              </Banner>
            ) : null}
            {banner?.kind === 'notComplete' ? (
              <Banner tone="warning" live title="Payment not complete.">
                We did not charge you. Your hold stays. Try again.
              </Banner>
            ) : null}
            {banner?.kind === 'unverified' ? (
              <Banner
                tone="warning"
                live
                title="Verify your email to book."
                action={
                  <Button size="sm" variant="secondary" loading={resending} onClick={resendLink}>
                    Send link again
                  </Button>
                }
              >
                We sent a link to {user?.email}. Open it, then come back here. Your details stay on this page.
              </Banner>
            ) : null}
            {banner?.kind === 'suspended' ? (
              <Banner tone="error" live title="Your account is suspended.">
                You cannot book now. Write to support@wanderhost.in.
              </Banner>
            ) : null}
            {banner?.kind === 'error' ? (
              <Banner tone="error" live>
                {banner.text}
              </Banner>
            ) : null}
          </div>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
            className={hasBlockingState ? 'mt-2' : undefined}
          >
            <CheckoutSection n={1} title="Your trip" id="co-trip">
              <TripRow
                label="Dates"
                value={`${dateRange(checkIn, checkOut)}${nights ? `, ${plural(nights, 'night')}` : ''}`}
                onChange={() => setDatesOpen(true)}
                changeLabel="Change dates"
              />
              <TripRow label="Guests" value={guestsLabel(guests)} onChange={() => setGuestsOpen(true)} changeLabel="Change guests" />
            </CheckoutSection>

            <CheckoutSection n={2} title={`Message ${hostFirst}`} id="co-message-title">
              <div className="space-y-5">
                <TextArea
                  id={fieldId('message')}
                  label="Message"
                  optional={instant}
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  error={errors.message}
                  hint={!instant ? `Tell ${hostFirst} who comes and why. ${hostFirst} needs this to accept.` : `Say when you arrive, or ask ${hostFirst} a question.`}
                  maxLength={1000}
                />
                <TextField
                  id={fieldId('phone')}
                  label="Phone number"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  prefix="+91"
                  className="pl-14!"
                  value={formatPhone(phone)}
                  onChange={(e) => setPhone(cleanPhone(e.target.value))}
                  error={errors.phone}
                  hint={`${hostFirst} gets this number after you book.`}
                />
              </div>
            </CheckoutSection>

            <CheckoutSection n={3} title="Pay" id="co-pay">
              <Banner tone="warning" className="mb-4" title="This is a project demo.">
                No money moves. Do not enter a real card. Use 4242 4242 4242 4242.
              </Banner>
              <fieldset>
                <legend className="sr-only">Payment method</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <RadioCard name="method" value="CARD" checked={method === 'CARD'} onChange={() => setMethod('CARD')} icon={<Icon name="money" size={20} />} title="Card" description="Visa, Mastercard, RuPay" />
                  <RadioCard name="method" value="UPI" checked={method === 'UPI'} onChange={() => setMethod('UPI')} icon={<Icon name="phone" size={20} />} title="UPI" description="Approve in your UPI app" />
                </div>
              </fieldset>

              {method === 'CARD' ? (
                <div className="mt-6 grid gap-5 sm:grid-cols-6">
                  <TextField
                    id={fieldId('card')}
                    label="Card number"
                    wrapperClassName="sm:col-span-6"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="1234 5678 9012 3456"
                    className="tabular"
                    value={card}
                    onChange={(e) => setCard(formatCard(e.target.value))}
                    error={errors.card}
                  />
                  <TextField
                    id={fieldId('name')}
                    label="Name on card"
                    wrapperClassName="sm:col-span-6"
                    autoComplete="cc-name"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    error={errors.name}
                  />
                  <TextField
                    id={fieldId('expiry')}
                    label="Expiry, MM/YY"
                    wrapperClassName="sm:col-span-3"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/YY"
                    className="tabular"
                    value={expiry}
                    onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                    error={errors.expiry}
                  />
                  <TextField
                    id={fieldId('cvc')}
                    label="CVC"
                    wrapperClassName="sm:col-span-3"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    type="password"
                    maxLength={4}
                    placeholder="123"
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value.replace(/\D/g, ''))}
                    error={errors.cvc}
                  />
                </div>
              ) : (
                <div className="mt-6">
                  <TextField
                    id={fieldId('upi')}
                    label="UPI ID"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="name@bank"
                    value={upi}
                    onChange={(e) => setUpi(e.target.value)}
                    error={errors.upi}
                    hint="We send an approval request to your UPI app."
                  />
                </div>
              )}

              <details className="mt-5 text-[13px] text-ink-2">
                <summary className="inline-flex min-h-9 cursor-pointer items-center font-semibold text-ink">Demo cards</summary>
                <p className="mt-1 max-w-prose">
                  4242 4242 4242 4242 works. A card that ends in 0002 is declined. A card that ends in 3220 asks for the bank step. A card that ends in 0119 shows a price change. UPI always asks for approval. Use any future expiry and any CVC.
                </p>
              </details>
            </CheckoutSection>

            <CheckoutSection n={4} title="Rules" id="co-rules">
              <p className="max-w-prose text-[15px] leading-relaxed text-ink">{policyText(stay.cancellation, checkIn)}</p>
              <p className="mt-3 max-w-prose text-[15px] leading-relaxed text-ink-2">{rulesLine(stay.rules)}</p>
              <Checkbox
                id={fieldId('accept')}
                className="mt-4"
                checked={accepted}
                onChange={(e) => {
                  setAccepted(e.target.checked)
                  if (e.target.checked) setErrors((x) => ({ ...x, accept: undefined }))
                }}
                label="I accept the house rules and the cancellation policy."
                error={errors.accept}
              />
            </CheckoutSection>

            <div className="border-t border-hairline pt-8">
              <Button type="submit" size="lg" block loading={busy} loadingText="Processing" disabled={!canSubmit && !busy} icon={instant ? 'lock' : undefined} aria-describedby="co-note">
                {updating ? 'Updating the price' : ctaLabel}
              </Button>
              <p id="co-note" className="mt-3 text-[14px] text-ink-2">
                {busy
                  ? 'We are processing your payment. Do not close this page.'
                  : instant
                    ? 'We charge your card now. The booking is confirmed at once.'
                    : `We hold the money now. We charge it only if ${hostFirst} accepts in 24 hours.`}
              </p>
            </div>
          </form>
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-6">
            <SummaryPanel stay={stay} checkIn={checkIn} checkOut={checkOut} guests={guests} quote={quote} updating={updating} holdMs={holdMs} checking={checking} unavailable={!!conflict} />
          </div>
        </div>
      </div>

      <DatesModal open={datesOpen} onClose={() => setDatesOpen(false)} stay={stay} value={sameDates} onSave={(v) => (setDatesOpen(false), setDates(v))} />
      <GuestsModal
        open={guestsOpen}
        onClose={() => setGuestsOpen(false)}
        stay={stay}
        value={guests}
        onSave={(g) => {
          setGuestsOpen(false)
          setBanner(null)
          setPriceChange(null)
          update({ guests: g })
        }}
      />
      <PaymentStepModal
        open={!!step}
        method={step?.payment.method ?? 'CARD'}
        upiId={step?.payment.upiId}
        total={step?.quote.total ?? total ?? 0}
        busy={payResult.isPending}
        error={stepError}
        onApprove={approveStep}
        onCancel={cancelStep}
      />
    </div>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-10 sm:px-8" aria-busy="true" aria-label="Loading checkout">
      <Skeleton className="h-16 w-3/4 max-w-xl" />
      <div className="mt-10 grid gap-16 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Skeleton className="h-28" />
          <Skeleton className="h-52" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="hidden h-[520px] lg:block" />
      </div>
    </div>
  )
}
