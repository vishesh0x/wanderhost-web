import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { date, dateWithDay, duration, time, toDay } from '@/lib/format'
import { Button, Modal, TextArea } from '@/components/ui'

/* ------------------------------------------------------------------ */
/* Tables: scroll sideways on small screens, real <table> markup.       */
/* ------------------------------------------------------------------ */

export function TableWrap({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className={cn('relative min-w-0 max-w-full overflow-x-auto rounded-sm border-b border-hairline', className)}>
      {children}
    </div>
  )
}

export const thCls = 'whitespace-nowrap px-3 py-3 text-left text-[14px] font-semibold text-ink-2 first:pl-0 last:pr-0'
export const tdCls = 'px-3 py-3.5 align-top text-[15px] first:pl-0 last:pr-0'

/* ------------------------------------------------------------------ */
/* Time                                                                 */
/* ------------------------------------------------------------------ */

const HOUR = 3_600_000

/** "35 min", "16 h", "3 d". Short, for table cells. */
export function ageShort(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - new Date(iso).getTime())
  const m = Math.round(ms / 60_000)
  if (m < 60) return `${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h`
  return `${Math.round(h / 24)} d`
}

export function hoursSince(iso: string, now = Date.now()): number {
  return (now - new Date(iso).getTime()) / HOUR
}

/** "Today 09:14", "Yesterday 18:02", "4 Dec 16:20" */
export function sentLabel(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const day = toDay(d)
  const today = toDay(now)
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  if (day === today) return `Today ${time(iso)}`
  if (day === toDay(y)) return `Yesterday ${time(iso)}`
  return `${date(day, { year: false })} ${time(iso)}`
}

/** "6 Dec 10:38" */
export function stamp(iso: string): string {
  return `${date(toDay(new Date(iso)), { year: false })} ${time(iso)}`
}

/** "7 Dec, 10:40" for a deadline. */
export function deadlineText(iso: string, now = new Date()): string {
  const day = toDay(new Date(iso))
  if (day === toDay(now)) return `${time(iso)} today`
  return `${time(iso)} on ${dateWithDay(day).replace(/ \d{4}$/, '')}`
}

export { duration }

/* ------------------------------------------------------------------ */
/* Section heading used on detail pages                                 */
/* ------------------------------------------------------------------ */

export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="text-title-3 border-b border-hairline pb-2">
      {children}
    </h2>
  )
}

/** Stone side panel for the decision on a detail page. */
export function DecisionPanel({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby="decision-title" className={cn('rounded-md bg-stone p-5 sm:p-6 lg:sticky lg:top-6', className)}>
      <h2 id="decision-title" className="text-title-3 mb-4">
        {title}
      </h2>
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Reason modal: every admin action needs a reason (audit log).         */
/* ------------------------------------------------------------------ */

export function ReasonModal({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  loadingText,
  danger,
  busy,
  error,
  label = 'Reason (required, goes to the audit log)',
  hint,
  children,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  confirmLabel: string
  loadingText?: string
  danger?: boolean
  busy?: boolean
  /** Error from the server. */
  error?: string | null
  label?: string
  hint?: ReactNode
  children?: ReactNode
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) {
      setReason('')
      setTouched(false)
    }
  }, [open])

  const missing = reason.trim().length === 0
  function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (missing) {
      ref.current?.focus()
      return
    }
    onConfirm(reason.trim())
  }

  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm" locked={busy}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {children}
        <TextArea
          ref={ref}
          id={`${id}-reason`}
          label={label}
          hint={hint}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={touched && missing ? 'Write a reason. It goes to the audit log.' : error || undefined}
          autoFocus
        />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy} loadingText={loadingText ?? 'Saving'}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

/** Dot plus text for a risk signal. */
export function Signal({ text }: { text: string }) {
  return (
    <span className="inline-flex items-start gap-2 text-[14px] font-medium text-warning">
      <span aria-hidden="true" className="mt-[7px] size-2 shrink-0 rounded-full bg-marigold" />
      {text}
    </span>
  )
}

export const CATEGORY_LABELS: Record<string, string> = {
  NOT_AS_DESCRIBED: 'Not as described',
  SAFETY: 'Safety',
  REFUND: 'Refund amount',
  HOST_CANCELLED: 'Host cancelled',
  OTHER: 'Other',
}

export function roleList(roles: string[]): string {
  return roles.map((r) => r.toLowerCase()).join(', ').replace(/^\w/, (c) => c.toUpperCase())
}
