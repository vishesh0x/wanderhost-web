import { useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { addDays, date as fmtDate, monthName, nightsOf, toDay, today } from '@/lib/format'
import { IconButton } from './Button'

/**
 * Two-month date range picker (plan/SpecGuest: stay detail calendar).
 * - Blocked nights have a line through them and cannot start a stay.
 * - A check-out day can be a blocked day (the night before is free).
 * - Selected ends are marigold with ink text (never white on marigold).
 */

const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

export interface RangeValue {
  checkIn?: string
  checkOut?: string
}

interface Props {
  value: RangeValue
  onChange: (v: RangeValue) => void
  blocked?: string[]
  minNights?: number
  maxNights?: number
  /** First month shown, 'YYYY-MM-01'. Defaults to the month of check-in or today. */
  months?: 1 | 2
  className?: string
}

function monthStart(iso: string) {
  return iso.slice(0, 8) + '01'
}

function addMonths(iso: string, n: number) {
  const [y, m] = iso.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return toDay(d)
}

export function RangeCalendar({ value, onChange, blocked = [], minNights = 1, maxNights = 365, months = 2, className }: Props) {
  const [start, setStart] = useState(() => monthStart(value.checkIn ?? today()))
  const [hover, setHover] = useState<string | null>(null)
  const blockedSet = useMemo(() => new Set(blocked), [blocked])
  const t = today()

  const pickingOut = !!value.checkIn && !value.checkOut

  /** First blocked night after check-in: check-out cannot be later than it. */
  const limit = useMemo(() => {
    if (!value.checkIn || value.checkOut) return null
    for (let i = 1; i <= maxNights; i++) {
      const d = addDays(value.checkIn, i)
      if (blockedSet.has(d)) return d
    }
    return addDays(value.checkIn, maxNights)
  }, [value.checkIn, value.checkOut, blockedSet, maxNights])

  /** A day that can be check-out for the current check-in. */
  function validOut(d: string) {
    if (!pickingOut) return false
    const ci = value.checkIn!
    return d > ci && d >= addDays(ci, minNights) && (limit === null || d <= limit)
  }

  /** A day that can start a stay: not past, and its night is free. */
  function canStart(d: string) {
    return d >= t && !blockedSet.has(d)
  }

  function state(d: string) {
    const past = d < t
    const isBlocked = blockedSet.has(d)
    const { checkIn, checkOut } = value
    const end = checkOut ?? (pickingOut && hover && validOut(hover) ? hover : null)
    const inRange = !!checkIn && !!end && d > checkIn && d < end
    const isStart = d === checkIn
    const isEnd = d === checkOut || (pickingOut && d === hover && validOut(d))
    // Any free day can start a new stay, so the user can always change the
    // check-in without clearing first. While a check-in is set, valid
    // check-out days are also open, even a booked day (its night is not used).
    const disabled = pickingOut ? !(validOut(d) || canStart(d)) : !canStart(d)
    const tooShort = pickingOut && d > checkIn! && d < addDays(checkIn!, minNights) && !past
    return { past, isBlocked, inRange, isStart, isEnd, disabled, tooShort }
  }

  function select(d: string) {
    if (validOut(d)) return onChange({ checkIn: value.checkIn, checkOut: d })
    if (canStart(d)) return onChange({ checkIn: d, checkOut: undefined })
  }

  /** Text under the calendar: what to do next. */
  const noOutFits = pickingOut && limit !== null && limit < addDays(value.checkIn!, minNights)
  const hint = !value.checkIn
    ? 'Pick your check-in day.'
    : !value.checkOut
      ? noOutFits
        ? `No check-out fits after ${fmtDate(value.checkIn)}. The next night is booked and the minimum stay is ${minNights} nights. Pick another check-in day.`
        : `Pick your check-out day${minNights > 1 ? `. The minimum stay is ${minNights} nights` : ''}. Or pick another check-in day.`
      : null

  const monthList = Array.from({ length: months }, (_, i) => addMonths(start, i))
  const canPrev = start > monthStart(t)

  return (
    <div className={cn('relative', className)}>
      <div className="absolute right-0 -top-1 flex gap-1">
        <IconButton icon="chevL" label="Previous month" size={36} onClick={() => setStart(addMonths(start, -1))} disabled={!canPrev} />
        <IconButton icon="chevR" label="Next month" size={36} onClick={() => setStart(addMonths(start, 1))} />
      </div>
      <div className={cn('grid gap-8', months === 2 && 'md:grid-cols-2')}>
        {monthList.map((m, mi) => {
          const [y, mo] = m.split('-').map(Number)
          const first = new Date(y, mo - 1, 1)
          const lead = (first.getDay() + 6) % 7
          const days = new Date(y, mo, 0).getDate()
          const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toDay(new Date(y, mo - 1, i + 1)))]
          return (
            <div key={m} className={cn(mi === 1 && 'hidden md:block')}>
              <h4 className="mb-3 text-[15px] font-semibold" aria-live="polite">
                {monthName(mo - 1)} {y}
              </h4>
              <div role="grid" aria-label={`${monthName(mo - 1)} ${y}`} className="grid grid-cols-7 gap-y-1">
                {WEEK.map((w) => (
                  <div key={w} role="columnheader" className="pb-1 text-center text-[12px] font-medium text-muted">
                    {w}
                  </div>
                ))}
                {cells.map((d, i) => {
                  if (!d) return <div key={`e${i}`} />
                  const s = state(d)
                  const sel = s.isStart || s.isEnd
                  return (
                    <div key={d} className={cn('flex justify-center', s.inRange && 'bg-marigold-soft', s.isStart && value.checkOut && 'rounded-l-md bg-marigold-soft', s.isEnd && 'rounded-r-md bg-marigold-soft')}>
                      <button
                        type="button"
                        role="gridcell"
                        aria-selected={sel || s.inRange || undefined}
                        aria-label={`${fmtDate(d)}${s.isBlocked ? ', booked' : ''}${s.isStart ? ', check-in' : ''}${s.isEnd ? ', check-out' : ''}`}
                        disabled={s.disabled}
                        onClick={() => select(d)}
                        onMouseEnter={() => setHover(d)}
                        onMouseLeave={() => setHover(null)}
                        title={s.tooShort ? `The minimum stay is ${minNights} nights. Click to start a new stay here.` : undefined}
                        className={cn(
                          'flex h-10 w-full max-w-11 items-center justify-center rounded-md text-[14px] tabular transition-colors',
                          sel && 'bg-marigold font-bold text-ink',
                          !sel && !s.disabled && 'hover:bg-stone-deep',
                          s.disabled && !sel && 'cursor-not-allowed text-[#9A9CA8]',
                          s.tooShort && !sel && !s.disabled && 'text-ink-2',
                          s.isBlocked && !sel && 'line-through decoration-[#9A9CA8]',
                          d === t && !sel && 'font-bold underline decoration-marigold decoration-2 underline-offset-4',
                        )}
                      >
                        {Number(d.slice(8))}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {hint ? (
        <p aria-live="polite" className={cn('mt-4 text-[13px]', noOutFits ? 'font-medium text-warning' : 'text-ink-2')}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** True when every night of the range is free. */
export function rangeIsFree(checkIn: string, checkOut: string, blocked: string[]) {
  const set = new Set(blocked)
  return nightsOf(checkIn, checkOut).every((d) => !set.has(d))
}
