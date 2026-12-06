import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, isApiError } from '@/api/client'
import { Banner, Button, ButtonLink, Spinner, useToast } from '@/components/ui'
import { PasswordField, PasswordRules, passwordSchema } from '@/components/auth/bits'

const schema = z
  .object({ password: passwordSchema, confirm: z.string().min(1, 'Type the password again.') })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The two passwords are not the same.' })
type Form = z.infer<typeof schema>

export default function ResetPasswordPage() {
  const [sp] = useSearchParams()
  const token = sp.get('token') ?? ''
  const check = useQuery({
    queryKey: ['reset-token', token],
    queryFn: () => api<{ ok: true }>('/auth/token-status', { query: { token }, skipAuthHandler: true }),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const [spent, setSpent] = useState<'expired' | 'used' | null>(null)


  if (check.isPending) {
    return (
      <div className="flex flex-col items-start gap-4" role="status">
        <Spinner size={28} />
        <h1 className="text-title-2">Checking your link</h1>
      </div>
    )
  }

  const bad = spent ?? (isApiError(check.error, 'TOKEN_USED') ? 'used' : isApiError(check.error, 'TOKEN_EXPIRED') ? 'expired' : null)
  if (bad) return <Spent kind={bad} />
  if (check.isError) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-title-2">We could not check this link</h1>
        <Banner tone="error" live>{isApiError(check.error, 'NETWORK') ? 'We could not reach WanderHost. Check your connection.' : 'Something broke on our side. Try again in a minute.'}</Banner>
        <Button size="lg" block onClick={() => void check.refetch()}>Try again</Button>
      </div>
    )
  }
  return <ResetForm token={token} onSpent={setSpent} />
}

function Spent({ kind }: { kind: 'expired' | 'used' }) {
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])
  return (
    <div className="flex flex-col gap-5">
      <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">{kind === 'expired' ? 'This link has expired' : 'You already used this link'}</h1>
      <p className="text-[16px] text-ink-2">
        {kind === 'expired' ? 'Reset links work for 1 hour. We can send you a new one.' : 'Your password is changed. Log in with the new password, or ask for a new link.'}
      </p>
      {kind === 'expired' ? (
        <ButtonLink to="/forgot-password" size="lg" block>Send a new link</ButtonLink>
      ) : (
        <>
          <ButtonLink to="/login" size="lg" block>Log in</ButtonLink>
          <Link to="/forgot-password" className="text-[15px] font-semibold underline underline-offset-4">Send a new link</Link>
        </>
      )}
    </div>
  )
}

function ResetForm({ token, onSpent }: { token: string; onSpent: (k: 'expired' | 'used') => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const f = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' }, shouldFocusError: true })
  const pw = f.watch('password')

  async function onSubmit(v: Form) {
    setBusy(true)
    setError(null)
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password: v.password }, skipAuthHandler: true })
      toast.success('Your password is changed. Log in with the new password.')
      nav('/login', { replace: true })
    } catch (e) {
      setBusy(false)
      if (isApiError(e, 'TOKEN_EXPIRED')) onSpent('expired')
      else if (isApiError(e, 'TOKEN_USED')) onSpent('used')
      else setError(isApiError(e, 'NETWORK') ? 'We could not reach WanderHost. Check your connection. What you typed is still here.' : 'Something broke on our side. Try again in a minute.')
    }
  }

  const err = f.formState.errors
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-title-2">Choose a new password</h1>
      {error ? <Banner tone="error" live>{error}</Banner> : null}
      <form onSubmit={f.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <PasswordField label="New password" autoComplete="new-password" aria-describedby="reset-rules" error={err.password?.message} {...f.register('password')} />
          <PasswordRules id="reset-rules" value={pw} />
        </div>
        <PasswordField label="Type it again" autoComplete="new-password" error={err.confirm?.message} {...f.register('confirm')} />
        <Button type="submit" size="lg" block loading={busy} loadingText="Saving">Save password</Button>
      </form>
      <p className="text-[14px] text-muted">After you save, we log you out on all other devices.</p>
    </div>
  )
}
