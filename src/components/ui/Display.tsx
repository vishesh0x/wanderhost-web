import { useState, type ReactNode } from 'react'
import type { BookingStatus, DisputeStatus, ListingStatus, Photo as PhotoT, QuoteLine } from '@/lib/types'
import { cn } from '@/lib/cn'
import { inr, num, parseDay, weekday, monthName } from '@/lib/format'
import { Icon, type IconName } from './Icon'

/* ------------------------------------------------------------------ */
/* Status: a dot and a word, never a pill (brand/Components)           */
/* ------------------------------------------------------------------ */

export type Tone = 'success' | 'warning' | 'error' | 'neutral' | 'info' | 'ink'

const toneText: Record<Tone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-error',
  neutral: 'text-muted',
  info: 'text-ink',
  ink: 'text-ink',
}
const toneDot: Record<Tone, string> = {
  success: 'bg-success-dot',
  warning: 'bg-marigold',
  error: 'bg-error',
  neutral: 'bg-[#8E92A3]',
  info: 'bg-ink',
  ink: 'bg-ink',
}

export function Status({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-[14px] font-semibold whitespace-nowrap', toneText[tone], className)}>
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', toneDot[tone])} />
      {children}
    </span>
  )
}

export const bookingStatus: Record<BookingStatus, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Payment not done', tone: 'warning' },
  REQUESTED: { label: 'Waiting for host', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
  DECLINED: { label: 'Declined', tone: 'error' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  CANCELLED_BY_GUEST: { label: 'Cancelled by guest', tone: 'neutral' },
  CANCELLED_BY_HOST: { label: 'Cancelled by host', tone: 'error' },
}

export const listingStatus: Record<ListingStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  PENDING_REVIEW: { label: 'In review', tone: 'info' },
  CHANGES_REQUESTED: { label: 'Needs changes', tone: 'warning' },
  PUBLISHED: { label: 'Live', tone: 'success' },
  UNLISTED: { label: 'Paused', tone: 'neutral' },
  REJECTED: { label: 'Rejected', tone: 'error' },
  SUSPENDED: { label: 'Suspended', tone: 'error' },
}

export const disputeStatus: Record<DisputeStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Open', tone: 'warning' },
  AWAITING_PARTY: { label: 'Waiting for reply', tone: 'info' },
  RESOLVED: { label: 'Resolved', tone: 'success' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
}

export function BookingStatusTag({ status, className }: { status: BookingStatus; className?: string }) {
  const s = bookingStatus[status]
  return <Status tone={s.tone} className={className}>{s.label}</Status>
}

export function ListingStatusTag({ status, className }: { status: ListingStatus; className?: string }) {
  const s = listingStatus[status]
  return <Status tone={s.tone} className={className}>{s.label}</Status>
}

/* ------------------------------------------------------------------ */
/* Price: the total is always the big number                           */
/* ------------------------------------------------------------------ */

export function Money({ amount, className }: { amount: number; className?: string }) {
  return <span className={cn('tabular', className)}>{inr(amount)}</span>
}

/** ₹22,950 big, "for 3 nights, all in. ₹6,400 a night" small. */
export function AllInPrice({
  total,
  nights,
  nightly,
  size = 'md',
  align = 'left',
  className,
}: {
  total: number | null
  nights: number | null
  nightly: number
  size?: 'sm' | 'md' | 'lg' | 'xl'
  align?: 'left' | 'right'
  className?: string
}) {
  const big = { sm: 'text-[20px]', md: 'text-[24px]', lg: 'text-[32px]', xl: 'text-[40px]' }[size]
  return (
    <div className={cn('flex flex-col', align === 'right' && 'items-end text-right', className)}>
      {total !== null && nights ? (
        <>
          <span className={cn('text-number leading-none text-ink', big)}>{inr(total)}</span>
          <span className="mt-1 text-[13px] text-muted">
            for {nights} {nights === 1 ? 'night' : 'nights'}, all in. {inr(nightly)} a night
          </span>
        </>
      ) : (
        <>
          <span className={cn('text-number leading-none text-ink', big)}>
            {inr(nightly)}
          </span>
          <span className="mt-1 text-[13px] text-muted">a night before fees. Add dates for the total.</span>
        </>
      )}
    </div>
  )
}

/** Receipt lines with dotted leaders and a strong total row. */
export function ReceiptLines({
  lines,
  total,
  totalLabel = 'Total',
  dim,
  className,
  extra,
}: {
  lines: (QuoteLine | { label: ReactNode; amount: number; kind?: string })[]
  total?: number
  totalLabel?: ReactNode
  dim?: boolean
  className?: string
  extra?: ReactNode
}) {
  return (
    <div className={cn('transition-opacity duration-200', dim && 'opacity-45', className)}>
      <dl className="flex flex-col gap-2">
        {lines.map((l, i) => (
          <div key={i} className="flex items-baseline gap-2 text-[14px]">
            <dt className="text-ink-2">{l.label}</dt>
            <span aria-hidden="true" className="mb-1 min-w-4 flex-1 border-b border-dotted border-line" />
            <dd className={cn('tabular whitespace-nowrap', l.amount < 0 ? 'font-medium text-success' : 'text-ink')}>{inr(l.amount)}</dd>
          </div>
        ))}
      </dl>
      {extra}
      {total !== undefined ? (
        <div className="mt-4 flex items-end justify-between border-t-2 border-ink pt-3">
          <span className="text-[15px] font-semibold">{totalLabel}</span>
          <span className="text-number text-[30px] leading-none">{inr(total)}</span>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Date block                                                          */
/* ------------------------------------------------------------------ */

export function DateBlock({ label, date, time, className }: { label: string; date: string; time?: string; className?: string }) {
  const d = parseDay(date)
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="text-[13px] text-muted">{label}</span>
      <span className="font-display text-[22px] font-bold leading-tight">
        {d.getDate()} {monthName(d.getMonth())}
      </span>
      <span className="text-[14px] text-ink-2">
        {weekday(date)}
        {time ? `, ${time}` : ''}
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Photo: 3 px corners, caption under, stone block with the room name  */
/* ------------------------------------------------------------------ */

export function PhotoBox({
  photo,
  className,
  ratio = 'aspect-[4/3]',
  showCaption = true,
  sizes,
  priority,
}: {
  photo?: PhotoT
  className?: string
  ratio?: string
  showCaption?: boolean
  sizes?: string
  priority?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const showImg = photo?.url && !failed
  return (
    <div
      className={cn('relative overflow-hidden rounded-sm', ratio, className)}
      style={{ backgroundColor: photo?.tint ?? 'var(--color-stone-deep)' }}
    >
      {showImg ? (
        <img
          src={photo!.url}
          alt={photo!.caption}
          sizes={sizes}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          <svg aria-hidden="true" className="absolute inset-0 size-full opacity-[0.18]" preserveAspectRatio="none">
            <defs>
              <pattern id="wh-ph" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                <line x1="0" y1="0" x2="0" y2="22" stroke="#1C2541" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#wh-ph)" />
          </svg>
          {showCaption && photo ? (
            <span className="absolute bottom-2.5 left-3 right-3 truncate text-[11px] font-medium text-ink/75" role="img" aria-label={photo.caption}>
              {photo.caption}
            </span>
          ) : photo ? (
            <span className="sr-only">{photo.caption}</span>
          ) : null}
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Logo                                                                */
/* ------------------------------------------------------------------ */

export function Logo({ onInk, size = 23, className, sub }: { onInk?: boolean; size?: number; className?: string; sub?: string }) {
  const roofW = size * 1.9
  return (
    <span className={cn('inline-flex flex-col gap-0.5 leading-none', className)}>
      <svg aria-hidden="true" width={roofW} height={size * 0.35} viewBox="0 0 44 8" fill="none" stroke="#E8A33D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 7L22 1.5 42 7" />
      </svg>
      <span className={cn('font-display font-extrabold', onInk ? 'text-white' : 'text-ink')} style={{ fontSize: size }}>
        WanderHost
      </span>
      {sub ? <span className={cn('mt-1.5 text-[13px] font-normal', onInk ? 'text-side-muted' : 'text-muted')}>{sub}</span> : null}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Avatar                                                              */
/* ------------------------------------------------------------------ */

export function Avatar({ first, last, size = 44, tint, className }: { first: string; last?: string; size?: number; tint?: string; className?: string }) {
  const ini = (first[0] ?? '').toUpperCase() + (last?.[0] ?? '').toUpperCase()
  const dark = !tint || tint === '#1C2541'
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold', dark ? 'text-white' : 'text-ink', className)}
      style={{ width: size, height: size, background: tint ?? 'var(--color-ink)', fontSize: Math.round(size * 0.32) }}
    >
      {ini}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Rating                                                              */
/* ------------------------------------------------------------------ */

/** "★ 4.91 (128)" or "New" when the stay has under 3 reviews. Never 0 stars. */
export function Rating({ rating, count, className, showCount = true }: { rating: number | null; count: number; className?: string; showCount?: boolean }) {
  if (rating === null || count < 3) return <span className={cn('text-[14px] font-semibold text-ink', className)}>New</span>
  return (
    <span className={cn('inline-flex items-center gap-1 text-[14px]', className)}>
      <Icon name="star" size={14} className="fill-marigold text-marigold" />
      <span className="font-semibold tabular">{rating.toFixed(2)}</span>
      {showCount ? <span className="text-muted tabular">({num(count)})</span> : null}
      <span className="sr-only">
        {' '}
        out of 5, from {count} reviews
      </span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Banner, EmptyState, Skeleton                                        */
/* ------------------------------------------------------------------ */

const bannerTone: Record<'info' | 'success' | 'warning' | 'error', { cls: string; icon: IconName }> = {
  info: { cls: 'bg-info-tint text-ink', icon: 'info' },
  success: { cls: 'bg-success-tint text-success', icon: 'check' },
  warning: { cls: 'bg-warning-tint text-warning', icon: 'alert' },
  error: { cls: 'bg-error-tint text-error', icon: 'alert' },
}

export function Banner({
  tone = 'info',
  title,
  children,
  action,
  className,
  icon = true,
  live,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error'
  title?: ReactNode
  children?: ReactNode
  action?: ReactNode
  className?: string
  icon?: boolean
  live?: boolean
}) {
  const t = bannerTone[tone]
  return (
    <div
      role={live ? (tone === 'error' ? 'alert' : 'status') : undefined}
      className={cn('flex flex-col gap-3 rounded-md px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5', t.cls, className)}
    >
      <div className="flex items-start gap-3">
        {icon ? <Icon name={t.icon} size={18} className="mt-0.5" /> : null}
        <div className="text-[15px] leading-snug">
          {title ? <strong className="font-semibold">{title} </strong> : null}
          <span className={tone === 'info' ? 'text-ink' : 'text-ink'}>{children}</span>
        </div>
      </div>
      {action ? <div className="shrink-0 sm:ml-4">{action}</div> : null}
    </div>
  )
}

export function EmptyState({ title, children, action, className, icon }: { title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string; icon?: IconName }) {
  return (
    <div className={cn('flex flex-col items-start gap-3 rounded-md bg-stone px-6 py-8 sm:px-8', className)}>
      {icon ? <Icon name={icon} size={24} className="text-ink-2" /> : null}
      <h3 className="text-title-3">{title}</h3>
      {children ? <div className="max-w-prose text-[15px] text-ink-2">{children}</div> : null}
      {action ? <div className="mt-1 flex flex-wrap gap-3">{action}</div> : null}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn('border-0 border-t border-hairline', className)} />
}

/** Label + value list rows, used in house rules, receipts and details. */
export function KeyValue({ rows, className, cols = 1 }: { rows: { k: ReactNode; v: ReactNode }[]; className?: string; cols?: 1 | 2 }) {
  return (
    <dl className={cn('grid gap-x-10', cols === 2 ? 'sm:grid-cols-2' : '', className)}>
      {rows.map((r, i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 border-b border-hairline py-2.5 text-[14px]">
          <dt className="text-ink-2">{r.k}</dt>
          <dd className="text-right font-semibold text-ink">{r.v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Big number tile for dashboards. */
export function Stat({ label, value, note, noteTone, className }: { label: ReactNode; value: ReactNode; note?: ReactNode; noteTone?: 'warning' | 'neutral'; className?: string }) {
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="text-[15px] text-ink-2">{label}</span>
      <span className="text-number mt-1 text-[clamp(2.25rem,3vw+1rem,3.25rem)] leading-none">{value}</span>
      {note ? <span className={cn('mt-2 text-[14px]', noteTone === 'warning' ? 'font-semibold text-warning' : 'text-ink-2')}>{note}</span> : null}
    </div>
  )
}

export function PageTitle({ eyebrow, title, action, children, className }: { eyebrow?: ReactNode; title: ReactNode; action?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1 text-[15px] text-ink-2">{eyebrow}</p> : null}
        <h1 className="text-title-1 text-balance">{title}</h1>
        {children ? <div className="mt-3 max-w-2xl text-[16px] text-ink-2">{children}</div> : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-3">{action}</div> : null}
    </header>
  )
}
