import { useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useAuth } from '@/auth/AuthContext'
import { api, isApiError } from '@/api/client'
import { Banner, Button, ButtonLink, Icon, Spinner, useToast } from '@/components/ui'
import { mmss, safeReturn, useCountdown, withReturn } from '@/components/auth/bits'

/** Verify email. Token "expired" and "used" show those states in the demo. */
export default function VerifyEmailPage() {
  const [sp] = useSearchParams()
  const token = sp.get('token')
  const returnTo = safeReturn(sp.get('returnTo'))
  return token ? <Verify token={token} returnTo={returnTo} /> : <Waiting returnTo={returnTo} />
}

function useFocusOnMount<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => ref.current?.focus(), [dep])
  return ref
}

function Verify({ token, returnTo }: { token: string; returnTo: string | null }) {
  const { user, refresh } = useAuth()
  const q = useQuery({
    queryKey: ['verify-email', token],
    queryFn: async () => {
      const r = await api<{ ok: true }>('/auth/verify-email', { method: 'POST', body: { token }, skipAuthHandler: true })
      await refresh()
      return r
    },
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const state = q.isPending ? 'checking' : q.isSuccess ? 'ok' : isApiError(q.error, 'TOKEN_EXPIRED') ? 'expired' : isApiError(q.error, 'TOKEN_USED') ? 'used' : 'error'
  const head = useFocusOnMount<HTMLHeadingElement>(state)


  if (state === 'checking') {
    return (
      <div className="flex flex-col items-start gap-4" role="status">
        <Spinner size={28} />
        <h1 className="text-title-2">Checking your link</h1>
        <p className="text-[16px] text-ink-2">This takes a few seconds.</p>
      </div>
    )
  }

  if (state === 'ok') {
    return (
      <div className="flex flex-col gap-5">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-tint text-success"><Icon name="check" size={24} strokeWidth={2.2} /></span>
        <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">Your email is verified</h1>
        <p className="text-[16px] text-ink-2">You can now book stays and message hosts.</p>
        <ButtonLink to={returnTo ?? '/'} size="lg" block>{returnTo ? 'Continue' : 'Continue to your search'}</ButtonLink>
      </div>
    )
  }

  if (state === 'expired') return <Expired email={user?.email} head={head} />

  if (state === 'used') {
    return (
      <div className="flex flex-col gap-5">
        <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">You already used this link</h1>
        <p className="text-[16px] text-ink-2">Your email is verified. Log in to go on.</p>
        <ButtonLink to={user ? (returnTo ?? '/') : withReturn('/login', returnTo)} size="lg" block>{user ? 'Continue' : 'Log in'}</ButtonLink>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">We could not check this link</h1>
      <Banner tone="error" live>{isApiError(q.error, 'NETWORK') ? 'We could not reach WanderHost. Check your connection.' : 'Something broke on our side. Try again in a minute.'}</Banner>
      <Button size="lg" block onClick={() => void q.refetch()}>Try again</Button>
    </div>
  )
}

function useResend(email?: string) {
  const toast = useToast()
  return useMutation({
    mutationFn: () => api('/auth/resend-verification', { method: 'POST', body: { email }, skipAuthHandler: true }),
    onSuccess: () => toast.success(email ? `We sent a new link to ${email}.` : 'We sent a new link. It works for 24 hours.'),
    onError: () => toast.error('We could not send the link. Try again in a minute.'),
  })
}

function Expired({ email, head }: { email?: string; head: React.RefObject<HTMLHeadingElement | null> }) {
  const resend = useResend(email)
  return (
    <div className="flex flex-col gap-5">
      <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">This link has expired</h1>
      <p className="text-[16px] text-ink-2">Verify links work for 24 hours. We can send you a new one.</p>
      {resend.isSuccess ? (
        <Banner tone="success" live>We sent a new link{email ? ` to ${email}` : ''}. It works for 24 hours.</Banner>
      ) : (
        <Button size="lg" block loading={resend.isPending} loadingText="Sending" onClick={() => resend.mutate()}>
          Send a new link
        </Button>
      )}
      <Link to="/login" className="text-[15px] font-semibold underline underline-offset-4">Back to log in</Link>
    </div>
  )
}

/** No token: the "Check your email" page, for a user who opens /verify-email by hand. */
function Waiting({ returnTo }: { returnTo: string | null }) {
  const { user } = useAuth()
  const [left, setLeft] = useCountdown(0)
  const resend = useResend(user?.email)
  const head = useFocusOnMount<HTMLHeadingElement>('wait')


  return (
    <div className="flex flex-col gap-5">
      <h1 ref={head} tabIndex={-1} className="text-title-2 outline-none">Check your email</h1>
      <p className="text-[16px] text-ink-2">
        {user ? (
          <>We sent a link to <strong className="break-all text-ink">{user.email}</strong>. Open it to verify your email. The link works for 24 hours.</>
        ) : (
          <>We sent you a link. Open it to verify your email. The link works for 24 hours. <Link to={withReturn('/login', returnTo)} className="font-semibold underline underline-offset-4">Log in</Link> to send it again.</>
        )}
      </p>
      {user ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button
            variant="secondary"
            disabled={left > 0}
            loading={resend.isPending}
            loadingText="Sending"
            onClick={() => resend.mutate(undefined, { onSuccess: () => setLeft(45) })}
          >
            {left > 0 ? `Send again in ${mmss(left)}` : 'Send again'}
          </Button>
        </div>
      ) : null}
      <p className="text-[14px] text-muted">No email? Look in your spam folder.</p>
    </div>
  )
}
