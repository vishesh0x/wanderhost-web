import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useAccount, useChangePassword, useDeleteAccount, useUpdateAccount, type AccountSettings } from '@/api/guest'
import { api, isApiError } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'
import { cn } from '@/lib/cn'
import { date as fmtDate, plural } from '@/lib/format'
import { Avatar, Banner, Button, ButtonLink, Icon, Modal, Skeleton, Status, Switch, TextField, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'

const ROLE_LABEL = { GUEST: 'Guest', HOST: 'Host', ADMIN: 'Admin' } as const

function phoneDigits(v?: string) {
  let d = (v ?? '').replace(/\D/g, '')
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2)
  return d.slice(0, 10)
}
const fmtPhone = (d: string) => (d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d)

export default function AccountPage() {
  const q = useAccount()
  if (q.error) return <QueryError error={q.error} retry={q.refetch} />
  if (!q.data)
    return (
      <div className="mx-auto max-w-[1080px] px-4 pt-10 sm:px-8" aria-busy="true" aria-label="Loading account">
        <Skeleton className="h-16 w-64" />
        <div className="mt-10 grid gap-10 lg:grid-cols-[220px_1fr]">
          <Skeleton className="hidden h-40 lg:block" />
          <div className="space-y-6">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        </div>
      </div>
    )
  const { user, settings, upcomingTrips } = q.data
  return (
    <div className="mx-auto max-w-[1080px] px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
      <h1 className="text-title-1">Account</h1>
      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Account sections" className="hidden self-start lg:sticky lg:top-6 lg:block">
          <ul className="flex flex-col gap-1">
            {[
              ['profile', 'Profile'],
              ['security', 'Log-in and security'],
              ['notifications', 'Emails and texts'],
              ['delete', 'Delete account'],
            ].map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="flex min-h-11 items-center rounded-md px-3.5 text-[15px] font-semibold hover:bg-stone">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 max-w-[720px]">
          <ProfileSection user={user} />
          <SecuritySection />
          <NotificationsSection settings={settings} />
          <DeleteSection upcoming={upcomingTrips} />
        </div>
      </div>
    </div>
  )
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-6 border-t border-hairline py-10 first:border-t-0 first:pt-0">
      <h2 id={`${id}-h`} className="text-title-2 mb-6">
        {title}
      </h2>
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
function ProfileSection({ user }: { user: NonNullable<ReturnType<typeof useAccount>['data']>['user'] }) {
  const update = useUpdateAccount()
  const toast = useToast()
  const [first, setFirst] = useState(user.firstName)
  const [last, setLast] = useState(user.lastName)
  const [phone, setPhone] = useState(phoneDigits(user.phone))
  const [errors, setErrors] = useState<{ first?: string; last?: string; phone?: string }>({})
  const [resending, setResending] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const dirty = first.trim() !== user.firstName || last.trim() !== user.lastName || phone !== phoneDigits(user.phone)

  function reset() {
    setFirst(user.firstName)
    setLast(user.lastName)
    setPhone(phoneDigits(user.phone))
    setErrors({})
    setServerError(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!first.trim()) errs.first = 'Type your first name.'
    if (!last.trim()) errs.last = 'Type your last name.'
    if (phone && !/^[6-9]\d{9}$/.test(phone)) errs.phone = 'Type a 10-digit mobile number, or leave it empty.'
    setErrors(errs)
    const firstErr = (['first', 'last', 'phone'] as const).find((k) => errs[k])
    if (firstErr) return void document.getElementById(`acc-${firstErr}`)?.focus()
    setServerError(null)
    try {
      await update.mutateAsync({ firstName: first.trim(), lastName: last.trim(), phone: phone ? `+91 ${fmtPhone(phone)}` : '' })
      toast.success('Saved. Your profile is up to date.')
    } catch (err) {
      setServerError(isApiError(err) ? err.message : 'We could not save. Check your connection and try again.')
    }
  }

  async function resend() {
    setResending(true)
    try {
      await api('/auth/resend-verification', { method: 'POST' })
      toast.success(`We sent a new link to ${user.email}.`)
    } catch {
      toast.error('We could not send the link. Try again in a minute.')
    } finally {
      setResending(false)
    }
  }

  return (
    <Block id="profile" title="Profile">
      <div className="flex items-center gap-5">
        <Avatar first={first || user.firstName} last={last || user.lastName} size={88} tint={user.avatarTint} />
        <div>
          <p className="text-[20px] font-bold leading-tight">
            {user.firstName} {user.lastName}
          </p>
          <p className="mt-1 text-[14px] text-ink-2">Joined {fmtDate(user.joinedAt)}</p>
        </div>
      </div>

      <form onSubmit={save} noValidate className="mt-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField id="acc-first" label="First name" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} error={errors.first} />
          <TextField id="acc-last" label="Last name" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} error={errors.last} />
          <div>
            <TextField label="Email" value={user.email} readOnly hint={user.emailVerified ? undefined : 'We use this email for log-in and bookings.'} />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {user.emailVerified ? (
                <Status tone="success">Verified</Status>
              ) : (
                <>
                  <Status tone="warning">Not verified</Status>
                  <Button variant="link" onClick={resend} loading={resending} className="text-[14px]">
                    Send link again
                  </Button>
                </>
              )}
            </div>
          </div>
          <TextField
            id="acc-phone"
            label="Phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            prefix="+91"
            className="pl-14!"
            value={fmtPhone(phone)}
            onChange={(e) => setPhone(phoneDigits(e.target.value))}
            error={errors.phone}
            hint="Hosts get your number after you book."
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-ink-2">Roles:</span>
          {user.roles.map((r) => (
            <Status key={r} tone="neutral" className="mr-2">
              {ROLE_LABEL[r]}
            </Status>
          ))}
        </div>

        {serverError ? (
          <Banner tone="error" live className="mt-5">
            {serverError}
          </Banner>
        ) : null}

        <div className="mt-6 flex items-center gap-5">
          <Button type="submit" loading={update.isPending} loadingText="Saving" disabled={!dirty}>
            Save changes
          </Button>
          <Button variant="link" onClick={reset} disabled={!dirty || update.isPending}>
            Cancel
          </Button>
        </div>
      </form>
    </Block>
  )
}

/* ------------------------------------------------------------------ */
function PasswordRule({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className={cn('flex items-center gap-2 text-[13px]', ok ? 'text-success' : 'text-muted')}>
      <Icon name={ok ? 'check' : 'dot'} size={ok ? 14 : 10} />
      <span>
        {children}
        <span className="sr-only">{ok ? ', done' : ', not done yet'}</span>
      </span>
    </li>
  )
}

function SecuritySection() {
  const change = useChangePassword()
  const toast = useToast()
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState<{ cur?: string; next?: string; again?: string }>({})
  const [touched, setTouched] = useState(false)

  const rules = { len: next.length >= 8, letter: /[A-Za-z]/.test(next), digit: /\d/.test(next) }
  const strong = rules.len && rules.letter && rules.digit

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const errs: typeof errors = {}
    if (!cur) errs.cur = 'Type your current password.'
    if (!strong) errs.next = 'Use 8 or more characters, with a letter and a number.'
    if (again !== next) errs.again = 'The two passwords are not the same.'
    setErrors(errs)
    const first = (['cur', 'next', 'again'] as const).find((k) => errs[k])
    if (first) return void document.getElementById(`pw-${first}`)?.focus()
    try {
      await change.mutateAsync({ current: cur, next })
      toast.success('Password changed. Use the new password the next time you log in.')
      setCur('')
      setNext('')
      setAgain('')
      setTouched(false)
    } catch (err) {
      if (isApiError(err) && err.fieldErrors.current) {
        setErrors({ cur: err.fieldErrors.current })
        document.getElementById('pw-cur')?.focus()
      } else toast.error('We could not change your password. Try again.')
    }
  }

  return (
    <Block id="security" title="Log-in and security">
      <form onSubmit={submit} noValidate className="max-w-md space-y-5">
        <h3 className="text-[18px] font-bold">Change your password</h3>
        <TextField id="pw-cur" label="Current password" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} error={errors.cur} />
        <div>
          <TextField
            id="pw-next"
            label="New password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => (setNext(e.target.value), setTouched(true))}
            error={errors.next}
          />
          <ul className="mt-2 space-y-1" aria-label="Password rules" aria-live="polite">
            <PasswordRule ok={rules.len}>8 or more characters</PasswordRule>
            <PasswordRule ok={rules.letter}>One letter</PasswordRule>
            <PasswordRule ok={rules.digit}>One number</PasswordRule>
          </ul>
        </div>
        <TextField id="pw-again" label="Confirm the new password" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={errors.again} />
        <Button type="submit" variant="secondary" loading={change.isPending} loadingText="Saving" disabled={!touched && !cur}>
          Change password
        </Button>
      </form>
    </Block>
  )
}

/* ------------------------------------------------------------------ */
function NotificationsSection({ settings }: { settings: AccountSettings }) {
  const update = useUpdateAccount()
  const toast = useToast()
  const [s, setS] = useState(settings)
  const saved = useRef(settings)

  useEffect(() => {
    saved.current = settings
    setS(settings)
  }, [settings])

  async function set(patch: Partial<AccountSettings>) {
    const next = { ...s, ...patch }
    setS(next)
    try {
      await update.mutateAsync({ settings: next })
      toast.success('Saved.')
    } catch {
      setS(saved.current)
      toast.error('We could not save. Check your connection and try again.')
    }
  }

  return (
    <Block id="notifications" title="Emails and texts">
      <div className="divide-y divide-hairline border-y border-hairline">
        <Switch label="Email about my trips" description="Booking, payment and host replies. We always send the receipt." checked={s.emailTrips} onChange={(v) => set({ emailTrips: v })} />
        <Switch label="Email about offers" description="Ideas for stays. At most one email a week." checked={s.emailOffers} onChange={(v) => set({ emailOffers: v })} />
        <Switch label="Text messages about my trips" description="Check-in steps and urgent changes." checked={s.smsTrips} onChange={(v) => set({ smsTrips: v })} />
      </div>
    </Block>
  )
}

/* ------------------------------------------------------------------ */
function DeleteSection({ upcoming }: { upcoming: number }) {
  const del = useDeleteAccount()
  const { logout } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blocked = upcoming > 0

  async function confirm() {
    setError(null)
    try {
      await del.mutateAsync()
      setOpen(false)
      await logout()
      toast.success('Your account is deleted.')
      nav('/', { replace: true })
    } catch (e) {
      setError(isApiError(e, 'HAS_UPCOMING_TRIPS') ? 'You have an upcoming trip. Cancel it or finish it first.' : 'We could not delete your account. Try again.')
    }
  }

  return (
    <Block id="delete" title="Delete your account">
      {blocked ? (
        <div id="delete-reason" className="max-w-prose">
          <p className="text-[16px] text-ink-2">
            You cannot delete your account while you have {upcoming === 1 ? 'an upcoming trip' : `${plural(upcoming, 'upcoming trip')}`}. Cancel or finish {upcoming === 1 ? 'the trip' : 'the trips'} first.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Button variant="secondary" disabled aria-describedby="delete-reason">
              Delete account
            </Button>
            <ButtonLink to="/trips" variant="ghost">
              Open my trips
            </ButtonLink>
          </div>
        </div>
      ) : (
        <div className="max-w-prose">
          <p className="text-[16px] text-ink-2">We remove your profile, your messages and your saved details. We keep receipts for tax law. You cannot undo this.</p>
          <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
            Delete account
          </Button>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        locked={del.isPending}
        size="sm"
        title="Delete your account?"
        description="This removes your profile and your saved details. You cannot undo this."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={del.isPending}>
              Keep my account
            </Button>
            <Button variant="danger" onClick={confirm} loading={del.isPending} loadingText="Deleting">
              Delete account
            </Button>
          </>
        }
      >
        {error ? (
          <Banner tone="error" live>
            {error}
          </Banner>
        ) : (
          <p className="text-[15px] text-ink-2">We log you out and send a last email to confirm.</p>
        )}
      </Modal>
    </Block>
  )
}
