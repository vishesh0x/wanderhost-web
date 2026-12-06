import { forwardRef, useEffect, useState, type ComponentProps } from 'react'
import { z } from 'zod'
import { Icon, TextField } from '@/components/ui'
import { cn } from '@/lib/cn'

/** Only allow a path on this site as a return address. Blocks //evil.com and full URLs. */
export function safeReturn(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null
  return value
}

export function withReturn(path: string, returnTo: string | null): string {
  return returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path
}

/* Password rules: 8 or more characters, a number, a letter. */
export const PASSWORD_RULES = [
  { key: 'len', label: 'At least 8 characters', test: (v: string) => v.length >= 8 },
  { key: 'num', label: 'One number', test: (v: string) => /\d/.test(v) },
  { key: 'letter', label: 'One letter', test: (v: string) => /[A-Za-z]/.test(v) },
] as const

export const passwordSchema = z
  .string()
  .min(1, 'Enter a password.')
  .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'Use at least 8 characters, one number and one letter.')

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your email.')
  .email('Enter an email like name@example.com.')

/** Password input with a show and hide button. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<ComponentProps<typeof TextField>, 'type' | 'suffix'>>(function PasswordField(props, ref) {
  const [show, setShow] = useState(false)
  return (
    <TextField
      ref={ref}
      {...props}
      type={show ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      suffix={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          className="flex min-h-11 items-center rounded-md px-3 text-[14px] font-semibold underline underline-offset-4 hover:bg-stone"
        >
          {show ? 'Hide' : 'Show'}
          <span className="sr-only"> password</span>
        </button>
      }
      className={cn('pr-20', props.className)}
    />
  )
})

/** Live rules list under a password field. A check and a cross, never colour alone. */
export function PasswordRules({ value, id }: { value: string; id?: string }) {
  return (
    <ul id={id} className="-mt-1 flex flex-col gap-0.5" aria-label="Password rules">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(value)
        return (
          <li key={r.key} className={cn('flex items-center gap-2 text-[13px]', ok ? 'font-medium text-success' : 'text-muted')}>
            <Icon name={ok ? 'check' : 'x'} size={14} />
            {r.label}
            <span className="sr-only">{ok ? ', done' : ', not done yet'}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Counts down from `from` seconds. Restarts when `from` changes to a new run. */
export function useCountdown(initial = 0) {
  const [left, setLeft] = useState(initial)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((x) => x - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  return [left, setLeft] as const
}

export function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
