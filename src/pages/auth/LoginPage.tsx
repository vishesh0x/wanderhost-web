import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { DemoAccounts, roleHome, useAuth } from '@/auth/AuthContext'
import { isApiError } from '@/api/client'
import { Banner, Button, Checkbox, TextField } from '@/components/ui'
import { PasswordField, emailSchema, safeReturn, useCountdown, withReturn } from '@/components/auth/bits'

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
  remember: z.boolean(),
})
type Form = z.infer<typeof schema>

export default function LoginPage() {
  const { user, login } = useAuth()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const returnTo = safeReturn(sp.get('returnTo'))
  const [failed, setFailed] = useState<string | null>(null)
  const [left, setLeft] = useCountdown(0)
  const [busy, setBusy] = useState(false)

  const f = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', remember: true },
    shouldFocusError: true,
  })


  // Already logged in: go on at once.
  if (user && !busy) return <Navigate to={returnTo ?? roleHome(user)} replace />

  const locked = left > 0

  async function onSubmit(v: Form) {
    if (locked) return
    setFailed(null)
    setBusy(true)
    try {
      const u = await login(v.email.trim(), v.password, v.remember)
      nav(returnTo ?? roleHome(u), { replace: true })
    } catch (e) {
      setBusy(false)
      if (isApiError(e, 'LOCKED')) {
        setLeft(Number(e.problem.retryAfter) || 30)
        setFailed(null)
      } else if (isApiError(e, 'BAD_CREDENTIALS')) {
        setFailed('Email or password is not correct.')
        f.setValue('password', '')
        f.setFocus('password')
      } else if (isApiError(e, 'NETWORK')) {
        setFailed('We could not reach WanderHost. Check your connection, then log in again.')
      } else {
        setFailed('Something broke on our side. Try again in a minute.')
      }
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-title-2">Log in</h1>
        <p className="mt-2 text-[16px] text-ink-2">Log in to book, see your trips and message hosts.</p>
      </div>

      {returnTo ? <Banner tone="info" icon={false}>After you log in, you go back to where you were.</Banner> : null}
      {failed ? <Banner tone="error" live>{failed}</Banner> : null}
      {locked ? (
        <Banner tone="error">
          <span role="status" className="sr-only">Too many tries.</span>
          Too many tries. Wait {left === 1 ? '1 second' : `${left} seconds`}, then log in again.
        </Banner>
      ) : null}

      <form onSubmit={f.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={f.formState.errors.email?.message}
          {...f.register('email')}
        />
        <PasswordField label="Password" autoComplete="current-password" error={f.formState.errors.password?.message} {...f.register('password')} />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Checkbox label="Keep me logged in" {...f.register('remember')} />
          <Link to="/forgot-password" className="flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" block loading={busy} loadingText="Logging in" disabled={locked}>
          {locked ? `Wait ${left === 1 ? '1 second' : `${left} seconds`}.` : 'Log in'}
        </Button>
      </form>

      <p className="border-t border-hairline pt-5 text-[15px]">
        New to WanderHost?{' '}
        <Link to={withReturn('/signup', returnTo)} className="font-semibold underline underline-offset-4">
          Create an account
        </Link>
      </p>

      <DemoAccounts
        onPick={(email) => {
          f.setValue('email', email, { shouldValidate: true })
          f.setValue('password', 'wanderhost', { shouldValidate: true })
          f.setFocus('password')
        }}
      />
    </div>
  )
}
