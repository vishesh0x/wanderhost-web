import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { isApiError } from '@/api/client'
import { useRegisterHost, useSendOtp, useVerifyOtp } from '@/api/host'
import { HOST_CANCEL_FEE } from '@/api/hostRules'
import { useAuth } from '@/auth/AuthContext'
import { Banner, Button, ButtonLink, Checkbox, EmptyState, RadioCard, TextField, useToast } from '@/components/ui'
import { cn } from '@/lib/cn'
import { inr } from '@/lib/format'
import { HOST_FEE_PCT } from '@/lib/pricing'

type Kind = 'BANK' | 'UPI'
interface Form {
  phone: string
  otp: string
  kind: Kind
  holder: string
  ifsc: string
  account: string
  account2: string
  upi: string
  accept: boolean
}
type Errs = Partial<Record<keyof Form, string>>

const STEP_LABELS = ['Your phone', 'Payout account', 'Host rules']
const HEADINGS = ['Confirm your phone number', 'Where should we send your money?', 'Read the host rules']

const phoneDigits = (s: string) => s.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')

function checkPhone(f: Form): Errs {
  const e: Errs = {}
  if (!/^[6-9]\d{9}$/.test(phoneDigits(f.phone))) e.phone = 'Enter a mobile number with 10 digits.'
  return e
}

function checkPayout(f: Form): Errs {
  const e: Errs = {}
  if (f.kind === 'UPI') {
    if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(f.upi.trim())) e.upi = 'Enter a UPI ID like name@bank.'
    return e
  }
  if (f.holder.trim().length < 2) e.holder = 'Enter the name on the account.'
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifsc.trim().toUpperCase())) e.ifsc = 'Enter an IFSC code like HDFC0001234.'
  if (!/^\d{9,18}$/.test(f.account.trim())) e.account = 'Enter 9 to 18 digits.'
  if (f.account2.trim() !== f.account.trim()) e.account2 = 'The account numbers are not the same.'
  return e
}

export default function BecomeHostPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [f, setF] = useState<Form>(() => ({
    phone: user?.phone?.replace(/^\+91\s?/, '') ?? '',
    otp: '',
    kind: 'BANK',
    holder: user ? `${user.firstName} ${user.lastName}` : '',
    ifsc: '',
    account: '',
    account2: '',
    upi: '',
    accept: false,
  }))
  const [errs, setErrs] = useState<Errs>({})
  const [sent, setSent] = useState(false)
  const [left, setLeft] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const sendOtp = useSendOtp()
  const verify = useVerifyOtp()
  const register = useRegisterHost()

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    setErrs((x) => ({ ...x, [k]: undefined }))
  }

  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [left])

  useEffect(() => {
    headingRef.current?.focus()
  }, [step])

  if (user?.roles.includes('HOST') && !register.isSuccess) {
    return (
      <div className="mx-auto max-w-[640px] px-4 py-14 sm:px-8">
        <EmptyState
          title="You are already a host."
          action={<ButtonLink to="/host">Go to your host dashboard</ButtonLink>}
        >
          Manage your listings, requests and payouts there.
        </EmptyState>
      </div>
    )
  }

  function send() {
    const e = checkPhone(f)
    if (e.phone) return setErrs(e)
    sendOtp.mutate(phoneDigits(f.phone), {
      onSuccess: () => {
        setSent(true)
        setLeft(30)
        set('otp', '')
        toast.info('We sent a 6-digit code by text message.')
      },
      onError: (err) => setErrs({ phone: isApiError(err) ? (err.fieldErrors.phone ?? err.message) : 'We could not send the code. Try again.' }),
    })
  }

  function next1() {
    const e = checkPhone(f)
    if (!sent) e.otp = 'Send the code first. Then enter the 6 digits.'
    else if (!/^\d{6}$/.test(f.otp)) e.otp = 'Enter the 6 digits from the text message.'
    if (Object.keys(e).length) return setErrs(e)
    verify.mutate(
      { phone: phoneDigits(f.phone), otp: f.otp },
      {
        onSuccess: () => setStep(1),
        onError: (err) => setErrs({ otp: isApiError(err) ? (err.fieldErrors.otp ?? err.message) : 'We could not check the code. Try again.' }),
      },
    )
  }

  function next2() {
    const e = checkPayout(f)
    if (Object.keys(e).length) {
      setErrs(e)
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setStep(2)
  }

  function submit() {
    if (!f.accept) return setErrs({ accept: 'Accept the host terms to continue.' })
    register.mutate(
      {
        phone: phoneDigits(f.phone),
        otp: f.otp,
        acceptTerms: f.accept,
        payout: f.kind === 'UPI' ? { kind: 'UPI', upi: f.upi.trim() } : { kind: 'BANK', holder: f.holder.trim(), ifsc: f.ifsc.trim().toUpperCase(), account: f.account.trim() },
      },
      {
        onSuccess: async () => {
          await refresh()
          toast.success('You are a host now. Add your first listing.')
          navigate('/host/listings/new', { replace: true })
        },
        onError: (err) => {
          if (isApiError(err, 'VALIDATION')) {
            const fe = err.fieldErrors
            if (fe.otp || fe.phone) {
              setStep(0)
              setErrs({ otp: fe.otp, phone: fe.phone })
            } else if (Object.keys(fe).some((k) => k.startsWith('payout'))) {
              setStep(1)
              setErrs({ upi: fe['payout.upi'], holder: fe['payout.holder'], ifsc: fe['payout.ifsc'], account: fe['payout.account'] })
            } else setErrs({ accept: fe.acceptTerms })
          } else toast.error(isApiError(err) ? (err.problem.detail ?? err.message) : 'We could not finish. Try again.')
        },
      },
    )
  }

  return (
    <div className="mx-auto max-w-[860px] px-4 pb-20 pt-8 sm:px-8 sm:pt-12">
      <ol aria-label="Progress" className="grid grid-cols-3 gap-3">
        {STEP_LABELS.map((l, i) => (
          <li key={l} aria-current={i === step ? 'step' : undefined} className="flex flex-col gap-2">
            <span aria-hidden="true" className={cn('h-[3px] rounded-full', i < step ? 'bg-ink' : i === step ? 'bg-marigold' : 'bg-stone-deep')} />
            <span className={cn('flex items-baseline gap-2 text-[15px]', i > step ? 'text-muted' : 'text-ink')}>
              <span className="font-display text-[22px] font-bold">{i + 1}</span>
              <span className={cn('font-semibold', i === step ? '' : 'hidden xs:inline')}>{l}</span>
              {i < step ? <span className="sr-only">, done</span> : null}
            </span>
          </li>
        ))}
      </ol>

      <h1 ref={headingRef} tabIndex={-1} className="text-title-1 mt-10 max-w-[14ch] text-balance outline-none sm:max-w-[18ch]">
        {HEADINGS[step]}
      </h1>

      {step === 0 ? (
        <form
          className="mt-8 flex max-w-[460px] flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            next1()
          }}
          noValidate
        >
          <p className="text-[17px] text-ink-2">We send a code by text message. Guests also use this number to reach you after they book.</p>
          <div className="flex items-end gap-3">
            <TextField
              wrapperClassName="flex-1"
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              prefix="+91"
              placeholder="98220 11290"
              value={f.phone}
              onChange={(e) => set('phone', e.target.value)}
              error={errs.phone}
              maxLength={14}
            />
            <Button variant="secondary" onClick={send} loading={sendOtp.isPending} loadingText="Sending" disabled={left > 0} className="mb-px h-12">
              {sent ? 'Send again' : 'Send code'}
            </Button>
          </div>
          {sent ? (
            <div className="flex flex-col gap-2">
              <TextField
                label="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={f.otp}
                onChange={(e) => set('otp', e.target.value.replace(/\D/g, ''))}
                error={errs.otp}
                hint="Demo: use any 6 digits. 000000 is always wrong."
                className="tabular tracking-[0.3em]"
              />
              <p className="text-[14px] text-ink-2" aria-live="polite">
                {left > 0 ? `Resend in ${left} s` : 'You can ask for a new code now.'}
              </p>
            </div>
          ) : errs.otp ? (
            <p role="alert" className="text-[13px] font-medium text-error">
              {errs.otp}
            </p>
          ) : null}
          <Footer>
            <span />
            <Button type="submit" size="lg" loading={verify.isPending} loadingText="Checking" iconRight="chevR">
              Next: payout account
            </Button>
          </Footer>
        </form>
      ) : null}

      {step === 1 ? (
        <form
          className="mt-8 flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            next2()
          }}
          noValidate
        >
          <p className="max-w-[640px] text-[17px] text-ink-2">We pay you 24 hours after each guest checks in. The account must be in your name.</p>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Payout type</legend>
            <RadioCard name="kind" value="BANK" checked={f.kind === 'BANK'} onChange={() => set('kind', 'BANK')} title="Bank account" description="IFSC and account number" />
            <RadioCard name="kind" value="UPI" checked={f.kind === 'UPI'} onChange={() => set('kind', 'UPI')} title="UPI ID" description="For example name@bank" />
          </fieldset>
          {f.kind === 'BANK' ? (
            <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
              <TextField label="Account holder name" autoComplete="name" value={f.holder} onChange={(e) => set('holder', e.target.value)} error={errs.holder} />
              <TextField label="IFSC code" autoCapitalize="characters" placeholder="HDFC0001234" value={f.ifsc} onChange={(e) => set('ifsc', e.target.value.toUpperCase())} error={errs.ifsc} maxLength={11} />
              <TextField label="Account number" inputMode="numeric" value={f.account} onChange={(e) => set('account', e.target.value.replace(/\D/g, ''))} error={errs.account} maxLength={18} autoComplete="off" className="tabular" />
              <TextField label="Type it again" inputMode="numeric" value={f.account2} onChange={(e) => set('account2', e.target.value.replace(/\D/g, ''))} error={errs.account2} maxLength={18} autoComplete="off" className="tabular" />
            </div>
          ) : (
            <div className="max-w-[460px]">
              <TextField label="UPI ID" placeholder="meera@okhdfcbank" autoCapitalize="none" value={f.upi} onChange={(e) => set('upi', e.target.value)} error={errs.upi} />
            </div>
          )}
          <Footer>
            <Button variant="secondary" size="lg" icon="chevL" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="submit" size="lg" iconRight="chevR">
              Next: host rules
            </Button>
          </Footer>
        </form>
      ) : null}

      {step === 2 ? (
        <form
          className="mt-8 flex flex-col gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          noValidate
        >
          <ul className="max-w-[680px] divide-y divide-hairline border-y border-hairline text-[16px]">
            {[
              'Answer each request within 24 hours. After that, the request ends.',
              'Describe your place as it is. Use your own photos.',
              `We keep ${HOST_FEE_PCT}% of your nights and fees as the host fee. We pay you 24 hours after check-in.`,
              `If you cancel a confirmed booking, you pay ${inr(HOST_CANCEL_FEE)} and the guest gets all the money back.`,
              'Follow the laws of your state, including tax rules.',
            ].map((t) => (
              <li key={t} className="py-3.5">
                {t}
              </li>
            ))}
          </ul>
          <Checkbox
            label={
              <>
                I accept the{' '}
                <Link to="/" className="font-semibold underline underline-offset-4">
                  host terms
                </Link>
                .
              </>
            }
            checked={f.accept}
            onChange={(e) => set('accept', e.target.checked)}
            error={errs.accept}
          />
          {register.isError && !isApiError(register.error, 'VALIDATION') ? (
            <Banner tone="error" live>
              We could not finish. Check your connection and try again.
            </Banner>
          ) : null}
          <Footer>
            <Button variant="secondary" size="lg" icon="chevL" onClick={() => setStep(1)} disabled={register.isPending}>
              Back
            </Button>
            <Button type="submit" size="lg" loading={register.isPending} loadingText="Creating your host account">
              Become a host
            </Button>
          </Footer>
        </form>
      ) : null}
    </div>
  )
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="mt-2 flex items-center justify-between gap-4 border-t border-hairline pt-6">{children}</div>
}
