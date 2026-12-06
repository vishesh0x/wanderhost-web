import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, isApiError } from '@/api/client'
import { Banner, Button, ButtonLink, TextField } from '@/components/ui'
import { emailSchema } from '@/components/auth/bits'

const schema = z.object({ email: emailSchema })
type Form = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const f = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: '' }, shouldFocusError: true })
  const msg = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (sent) msg.current?.focus()
  }, [sent])

  async function onSubmit(v: Form) {
    setBusy(true)
    setError(null)
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email: v.email.trim() }, skipAuthHandler: true })
      setSent(true)
    } catch (e) {
      setError(isApiError(e, 'NETWORK') ? 'We could not reach WanderHost. Check your connection, then try again.' : 'Something broke on our side. Try again in a minute.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-title-2">Reset your password</h1>
        <p className="mt-2 text-[16px] text-ink-2">Enter the email of your account. If the account exists, we send a link to reset the password.</p>
      </div>

      {sent ? (
        <div className="flex flex-col gap-4">
          <Banner tone="success" icon>
            <span ref={msg} tabIndex={-1} role="status" className="outline-none">
              If an account uses this email, we sent a link. The link works for 1 hour.
            </span>
          </Banner>
          <ButtonLink to="/reset-password?token=demo" size="lg" block>Open the demo link</ButtonLink>
          <p className="text-[14px] text-muted">The demo link opens the page that the link in the email opens. No email is sent in the demo.</p>
        </div>
      ) : (
        <form onSubmit={f.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
          {error ? <Banner tone="error" live>{error}</Banner> : null}
          <TextField
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            error={f.formState.errors.email?.message}
            {...f.register('email')}
          />
          <Button type="submit" size="lg" block loading={busy} loadingText="Sending">Send link</Button>
        </form>
      )}

      <p className="border-t border-hairline pt-5 text-[15px]">
        <Link to="/login" className="font-semibold underline underline-offset-4">Back to log in</Link>
      </p>
    </div>
  )
}
