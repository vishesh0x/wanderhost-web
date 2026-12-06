import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { roleHome, useAuth } from '@/auth/AuthContext'
import { api, isApiError } from '@/api/client'
import { Banner, Button, Checkbox, TextField, useToast } from '@/components/ui'
import { PasswordField, PasswordRules, emailSchema, mmss, passwordSchema, safeReturn, useCountdown, withReturn } from '@/components/auth/bits'
import { toDay } from '@/lib/format'

/** The latest birth date that makes the user 18 today. */
function latestBirth(): string {
  const d = new Date()
  d.setFullYear(d.getFullYear() - 18)
  return toDay(d)
}

const schema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name.'),
  lastName: z.string().trim().min(1, 'Enter your last name.'),
  email: emailSchema,
  password: passwordSchema,
  dateOfBirth: z
    .string()
    .min(1, 'Enter your date of birth.')
    .refine((v) => !Number.isNaN(Date.parse(v)) && v.length === 10, 'Enter a date like 14/08/1994.')
    .refine((v) => v <= latestBirth(), 'You must be 18 or older.'),
  terms: z.boolean().refine((v) => v, 'Accept the terms and the privacy policy to create an account.'),
})
type Form = z.infer<typeof schema>

export default function SignupPage() {
  const { user, signup, logout } = useAuth()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const returnTo = safeReturn(sp.get('returnTo'))
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [taken, setTaken] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const f = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', dateOfBirth: '', terms: false },
    shouldFocusError: true,
  })


  const password = f.watch('password')

  if (user && !busy && !sent) return <Navigate to={returnTo ?? roleHome(user)} replace />

  if (sent) {
    return (
      <CheckEmail
        email={sent}
        returnTo={returnTo}
        onChange={() => {
          void logout().then(() => {
            setSent(null)
            f.setFocus('email')
          })
        }}
        onDemo={() => nav(`/verify-email?token=demo${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`)}
      />
    )
  }

  async function onSubmit(v: Form) {
    setBusy(true)
    setTaken(false)
    setFormError(null)
    try {
      await signup({ firstName: v.firstName.trim(), lastName: v.lastName.trim(), email: v.email.trim(), password: v.password, dateOfBirth: v.dateOfBirth })
      setSent(v.email.trim())
    } catch (e) {
      if (isApiError(e, 'EMAIL_IN_USE')) {
        setTaken(true)
        f.setFocus('email')
      } else if (isApiError(e, 'NETWORK')) {
        setFormError('We could not reach WanderHost. Check your connection. What you typed is still here.')
      } else {
        setFormError('Something broke on our side. Try again in a minute. What you typed is still here.')
      }
    } finally {
      setBusy(false)
    }
  }

  const err = f.formState.errors
  const emailErr = taken ? (
    <>
      An account with this email exists.{' '}
      <Link to={withReturn('/login', returnTo)} className="underline underline-offset-4">Log in instead.</Link>
    </>
  ) : (
    err.email?.message
  )

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-title-2">Create your account</h1>
        <p className="mt-2 text-[16px] text-ink-2">You need an account to book. Hosts use the same account.</p>
      </div>

      {formError ? <Banner tone="error" live>{formError}</Banner> : null}

      <form onSubmit={f.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <div className="grid gap-5 xs:grid-cols-2">
          <TextField label="First name" autoComplete="given-name" error={err.firstName?.message} {...f.register('firstName')} />
          <TextField label="Last name" autoComplete="family-name" error={err.lastName?.message} {...f.register('lastName')} />
        </div>
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          error={emailErr}
          {...f.register('email', { onChange: () => setTaken(false) })}
        />
        <div className="flex flex-col gap-2">
          <PasswordField label="Password" autoComplete="new-password" aria-describedby="pw-rules" error={err.password?.message} {...f.register('password')} />
          <PasswordRules id="pw-rules" value={password} />
        </div>
        <TextField
          label="Date of birth"
          type="date"
          autoComplete="bday"
          max={latestBirth()}
          hint="You must be 18 or older."
          error={err.dateOfBirth?.message}
          {...f.register('dateOfBirth')}
        />
        <Checkbox
          label={
            <>
              I accept the{' '}
              <Link to="/terms" target="_blank" className="font-semibold underline underline-offset-4">terms of use</Link> and the{' '}
              <Link to="/privacy" target="_blank" className="font-semibold underline underline-offset-4">privacy policy</Link>.
            </>
          }
          error={err.terms?.message}
          {...f.register('terms')}
        />
        <Button type="submit" size="lg" block loading={busy} loadingText="Creating account">
          Create account
        </Button>
      </form>

      <p className="border-t border-hairline pt-5 text-[15px]">
        Have an account?{' '}
        <Link to={withReturn('/login', returnTo)} className="font-semibold underline underline-offset-4">
          Log in
        </Link>
      </p>
    </div>
  )
}

function CheckEmail({ email, returnTo, onDemo, onChange }: { email: string; returnTo: string | null; onDemo: () => void; onChange: () => void }) {
  const toast = useToast()
  const [left, setLeft] = useCountdown(45)
  const [sending, setSending] = useState(false)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])

  async function resend() {
    setSending(true)
    try {
      await api('/auth/resend-verification', { method: 'POST', body: { email } })
      setLeft(45)
      toast.success(`We sent a new link to ${email}.`)
    } catch {
      toast.error('We could not send the link. Try again in a minute.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-5" data-return={returnTo ?? undefined}>
      <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">Check your email</h1>
      <p className="text-[16px] text-ink-2">
        We sent a link to <strong className="break-all text-ink">{email}</strong>. Open it to verify your email. The link works for 24 hours.
      </p>
      <Button size="lg" block onClick={onDemo}>Open the demo link</Button>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="secondary" disabled={left > 0} loading={sending} loadingText="Sending" onClick={resend}>
          {left > 0 ? `Send again in ${mmss(left)}` : 'Send again'}
        </Button>
        <Button variant="link" className="min-h-11!" onClick={onChange}>Change email</Button>
      </div>
      <p className="text-[14px] text-muted">No email? Look in your spam folder. The demo link opens the page that the real link opens.</p>
    </div>
  )
}
