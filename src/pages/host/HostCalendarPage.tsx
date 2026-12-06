import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { isApiError } from '@/api/client'
import { useCalendar, useHostListings, useSetAvailability, type AvailabilityResult, type CalendarDay } from '@/api/host'
import { Banner, Button, ButtonLink, IconButton, SelectField, Skeleton, TextArea, TextField, useToast } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { cn } from '@/lib/cn'
import { addDays, date as fmtDate, dateRange, inr, monthName, plural, today, weekday } from '@/lib/format'

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const HATCH = 'repeating-linear-gradient(135deg, transparent 0 6px, rgba(28,37,65,0.16) 6px 7px)'
const HATCH_LIGHT = 'repeating-linear-gradient(135deg, transparent 0 7px, rgba(28,37,65,0.09) 7px 8px)'

interface Sel {
  a: string
  b: string
  picking: boolean
}

function monthAdd(m: string, n: number) {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(y, mo - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** "15 and 16 Jan", "15 to 18 Jan". One text for each run of days. */
function runsText(days: string[]) {
  const runs: string[][] = []
  for (const d of days) {
    const last = runs[runs.length - 1]
    if (last && addDays(last[last.length - 1], 1) === d) last.push(d)
    else runs.push([d])
  }
  return runs
    .map((r) => (r.length === 1 ? fmtDate(r[0], { year: false }) : r.length === 2 ? `${fmtDate(r[0], { year: false }).split(' ')[0]} and ${fmtDate(r[1], { year: false })}` : dateRange(r[0], r[r.length - 1], { year: false })))
    .join(', ')
}

export default function HostCalendarPage() {
  const { id = '' } = useParams()
  const [sp, setSp] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const month = /^\d{4}-\d{2}$/.test(sp.get('month') ?? '') ? sp.get('month')! : today().slice(0, 7)
  const q = useCalendar(id, month)
  const listings = useHostListings('all', '')
  const save = useSetAvailability(id)
  const [sel, setSel] = useState<Sel | null>(null)
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [conflict, setConflict] = useState<(AvailabilityResult & { total: number }) | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  const days = q.data?.days
  const byDate = useMemo(() => new Map((days ?? []).map((d) => [d.date, d])), [days])
  const range = sel ? (sel.a <= sel.b ? { from: sel.a, to: sel.b } : { from: sel.b, to: sel.a }) : null
  const rangeDays = useMemo(() => {
    if (!range) return []
    const out: string[] = []
    for (let d = range.from; d <= range.to && out.length < 400; d = addDays(d, 1)) out.push(d)
    return out
  }, [range?.from, range?.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const known = rangeDays.map((d) => byDate.get(d)).filter((x): x is CalendarDay => !!x)
  const firstFree = known.find((d) => d.state === 'free' || d.state === 'blocked')

  // Fill the price field from the first day of the range.
  useEffect(() => {
    if (!range) return
    setPrice(firstFree ? String(firstFree.price) : '')
    setNote(firstFree?.note ?? '')
  }, [range?.from, range?.to, firstFree?.price]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sel && window.innerWidth < 1024) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [sel?.picking === false, sel?.a]) // eslint-disable-line react-hooks/exhaustive-deps

  function setMonth(m: string) {
    const n = new URLSearchParams(sp)
    n.set('month', m)
    setSp(n, { replace: true })
  }

  function pick(d: CalendarDay, shift: boolean) {
    if (d.state === 'past') return
    setConflict(null)
    setSel((s) => {
      if (s && (shift || s.picking)) return { ...s, b: d.date, picking: false }
      return { a: d.date, b: d.date, picking: true }
    })
  }

  const bookable = known.filter((d) => d.state !== 'booked' && d.state !== 'past')
  const allBlocked = bookable.length > 0 && bookable.every((d) => d.state === 'blocked')
  const bookedCount = known.filter((d) => d.state === 'booked').length

  function run(action: 'block' | 'unblock' | 'price') {
    if (!range) return
    const p = price.replace(/\D/g, '')
    save.mutate(
      { from: range.from, to: range.to, action, price: action === 'price' ? (p ? Number(p) : null) : undefined, note: note.trim() || undefined },
      {
        onSuccess: (r) => {
          setConflict(null)
          setSel(null)
          toast.success(
            action === 'price'
              ? p
                ? `Price saved: ${inr(Number(p))} a night for ${plural(r.changed, 'night')}.`
                : `Usual prices are back for ${plural(r.changed, 'night')}.`
              : action === 'block'
                ? `Blocked ${plural(r.changed, 'date')}.`
                : `Opened ${plural(r.changed, 'date')} for guests.`,
          )
        },
        onError: (e) => {
          if (isApiError(e, 'RANGE_HAS_BOOKING')) {
            setConflict(e.problem as unknown as AvailabilityResult & { total: number })
            setSel(null)
          } else if (isApiError(e, 'VALIDATION')) toast.error(Object.values(e.fieldErrors)[0] ?? e.message)
          else toast.error('We could not save. Check your connection and try again.')
        },
      },
    )
  }

  if (q.error)
    return (
      <QueryError
        error={q.error}
        retry={q.refetch}
        notFound={{ title: 'We cannot find this listing', text: 'Go to your listings to pick another.' }}
        noAccess={{ title: 'This listing is not yours', text: 'You can only open the calendar of your own listings.', backTo: '/host/listings', backLabel: 'Go to my listings' }}
      />
    )

  const [y, m] = month.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7
  const canPrev = month > today().slice(0, 7)
  const calendarListings = (listings.data?.items ?? []).filter((l) => l.status !== 'DRAFT')

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title-1">
            {monthName(m - 1)} {y}
          </h1>
        </div>
        <div className="flex gap-2">
          <IconButton icon="chevL" label="Previous month" size={44} className="border border-line" disabled={!canPrev} onClick={() => setMonth(monthAdd(month, -1))} />
          <IconButton icon="chevR" label="Next month" size={44} className="border border-line" onClick={() => setMonth(monthAdd(month, 1))} />
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <SelectField
          label="Listing"
          value={id}
          onChange={(e) => navigate(`/host/listings/${e.target.value}/calendar?month=${month}`)}
          wrapperClassName="w-full max-w-md"
          className="h-11"
        >
          {calendarListings.some((l) => l.id === id) ? null : <option value={id}>{q.data?.listing.title ?? 'This listing'}</option>}
          {calendarListings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </SelectField>
        {q.data ? (
          <p className="pb-3 text-[14px] text-ink-2">Shortest stay: {plural(q.data.listing.minNights, 'night')}</p>
        ) : null}
      </div>

      {q.data ? (
        <ol aria-label="Average price by month" className="grid grid-cols-3 gap-x-3 gap-y-2 sm:grid-cols-6 lg:grid-cols-12">
          {q.data.year.map((x) => {
            const cur = x.month === month
            const [yy, mm] = x.month.split('-').map(Number)
            return (
              <li key={x.month}>
                <button
                  type="button"
                  onClick={() => setMonth(x.month)}
                  aria-current={cur ? 'date' : undefined}
                  className={cn('block w-full border-t-[3px] pt-2 text-left transition-colors', cur ? 'border-marigold' : 'border-stone-deep hover:border-line')}
                >
                  <span className="block text-[14px] font-semibold">
                    {monthName(mm - 1).slice(0, 3)}
                    {mm === 1 ? <span className="ml-1 text-[12px] font-normal text-muted">{yy}</span> : null}
                  </span>
                  <span className="tabular block text-[13px] text-ink-2">{inr(x.avg)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : null}

      <ul aria-label="Legend" className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-2">
        <Legend swatch={<span className="size-5 rounded-[3px] border border-line bg-white" />}>Free</Legend>
        <Legend swatch={<span className="size-5 rounded-[3px] bg-ink" />}>Booked</Legend>
        <Legend swatch={<span className="size-5 rounded-[3px] border border-line bg-stone" style={{ backgroundImage: HATCH }} />}>Blocked by you</Legend>
        <Legend swatch={<span className="size-5 rounded-[3px] border border-hairline bg-white" style={{ backgroundImage: HATCH_LIGHT }} />}>Too short to book</Legend>
        <Legend swatch={<span className="size-5 rounded-[3px] bg-marigold-soft" />}>Selected</Legend>
      </ul>

      {conflict ? (
        <Banner
          tone="warning"
          live
          title={`We blocked ${conflict.changed} of ${conflict.total} dates.`}
          action={
            <div className="flex flex-wrap gap-2">
              <ButtonLink to={`/host/reservations/${conflict.bookings[0]?.id}`} variant="secondary" size="sm">
                Open the booking
              </ButtonLink>
              <Button variant="ghost" size="sm" onClick={() => setConflict(null)}>
                Close
              </Button>
            </div>
          }
        >
          {conflict.bookings.map((b) => `${runsText(conflict.skipped.filter((d) => d >= b.from && d <= b.to))} ${conflict.skipped.filter((d) => d >= b.from && d <= b.to).length === 1 ? 'has' : 'have'} a booking by ${b.guest}.`).join(' ')} To free them, one of you must cancel the booking.
        </Banner>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div>
          {q.isLoading || !q.data ? (
            <Skeleton aria-label="Loading the calendar" className="h-[480px]" />
          ) : (
            <>
              <div role="grid" aria-label={`${monthName(m - 1)} ${y}`} aria-busy={q.isFetching}>
                <div role="row" className="grid grid-cols-7">
                  {WEEK.map((w) => (
                    <div key={w} role="columnheader" className="border-b border-ink px-1.5 pb-2 text-[13px] font-medium text-muted sm:px-2.5 sm:text-[14px]">
                      {w}
                    </div>
                  ))}
                </div>
                <div role="row" className={cn('grid grid-cols-7 transition-opacity', q.isFetching && 'opacity-60')}>
                  {Array.from({ length: lead }).map((_, i) => (
                    <div key={`e${i}`} role="gridcell" className="min-h-[68px] border-b border-hairline sm:min-h-[92px]" />
                  ))}
                  {q.data.days.map((d, i) => (
                    <Day
                      key={d.date}
                      d={d}
                      prev={q.data.days[i - 1]}
                      weekStart={(lead + i) % 7 === 0}
                      selected={!!range && d.date >= range.from && d.date <= range.to}
                      onPick={pick}
                    />
                  ))}
                </div>
              </div>
              <p className="mt-3 text-[13px] text-muted">Select a first day and a last day, or hold Shift and select the last day. Select a booked day to open the booking.</p>
            </>
          )}
        </div>

        <div ref={panel} className="lg:sticky lg:top-8">
          {range ? (
            <section aria-labelledby="range-h" className="rounded-md bg-stone p-5 sm:p-6">
              <h2 id="range-h" className="text-title-3">
                {range.from === range.to ? fmtDate(range.from, { year: false }) : dateRange(range.from, range.to, { year: false })}
              </h2>
              <p className="mt-1 text-[14px] text-ink-2" aria-live="polite">
                {plural(rangeDays.length, 'night')}, {weekday(range.from)}
                {range.from !== range.to ? ` to ${weekday(range.to)}` : ''}.{' '}
                {sel?.picking
                  ? 'Select the last day.'
                  : bookedCount
                    ? `${plural(bookedCount, 'night')} booked. They stay booked.`
                    : allBlocked
                      ? 'All blocked.'
                      : 'All free.'}
              </p>
              <div className="mt-5 flex flex-col gap-4">
                <TextField
                  label="Price a night"
                  prefix="₹"
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
                  hint="Leave empty to use your usual rates."
                  className="tabular"
                />
                <TextArea label="Private note" optional rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only you see this" />
                <div className="flex flex-col gap-2.5">
                  <Button onClick={() => run('price')} loading={save.isPending && save.variables?.action === 'price'} loadingText="Saving" disabled={save.isPending || !!sel?.picking}>
                    Save price
                  </Button>
                  <Button variant="secondary" onClick={() => run(allBlocked ? 'unblock' : 'block')} loading={save.isPending && save.variables?.action !== 'price'} loadingText="Saving" disabled={save.isPending || !!sel?.picking}>
                    {allBlocked ? 'Open these dates' : 'Block these dates'}
                  </Button>
                  <Button variant="ghost" onClick={() => setSel(null)} disabled={save.isPending}>
                    Clear selection
                  </Button>
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-md bg-stone p-5 sm:p-6">
              <h2 className="text-title-3">Change prices or block dates</h2>
              <p className="mt-2 text-[15px] text-ink-2">Select one day or a range on the calendar. Then set a price or block the dates.</p>
              <p className="mt-4 text-[14px] text-ink-2">
                Need to change the usual rates? Open{' '}
                <Link to={`/host/listings/${id}/edit/5`} className="font-semibold underline underline-offset-4">
                  Pricing
                </Link>
                .
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function Legend({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className="flex">{swatch}</span>
      {children}
    </li>
  )
}

function Day({ d, prev, weekStart, selected, onPick }: { d: CalendarDay; prev?: CalendarDay; weekStart: boolean; selected: boolean; onPick: (d: CalendarDay, shift: boolean) => void }) {
  const dayNum = Number(d.date.slice(8))
  const base = 'relative flex min-h-[68px] flex-col items-start gap-0.5 border-b border-hairline p-1.5 text-left sm:min-h-[92px] sm:p-2.5'
  const label = `${fmtDate(d.date, { year: false })}, ${weekday(d.date)}`

  if (d.state === 'booked' && d.bookingId) {
    const showName = weekStart || dayNum === 1 || prev?.bookingId !== d.bookingId
    return (
      <Link
        role="gridcell"
        to={`/host/reservations/${d.bookingId}`}
        aria-label={`${label}, booked by ${d.guestName}. Open the booking.`}
        className={cn(base, 'bg-ink text-white no-underline outline-offset-[-3px] hover:bg-ink-hover')}
      >
        <span className="font-display text-[20px] font-bold leading-none sm:text-[24px]">{dayNum}</span>
        {showName ? <span className="max-w-full truncate text-[12px] font-semibold sm:text-[13px]">{d.guestName}</span> : null}
      </Link>
    )
  }

  const past = d.state === 'past'
  return (
    <button
      role="gridcell"
      type="button"
      disabled={past}
      aria-selected={selected}
      aria-label={`${label}, ${past ? 'past' : d.state === 'blocked' ? 'blocked by you' : d.tooShort ? 'too short to book' : 'free'}${past ? '' : `, ${inr(d.price)} a night`}${d.pending ? ', a request waits' : ''}`}
      onClick={(e) => onPick(d, e.shiftKey)}
      className={cn(
        base,
        'transition-colors outline-offset-[-3px] disabled:cursor-default',
        past ? 'bg-stone/50 text-muted' : selected ? 'bg-marigold-soft' : 'bg-white hover:bg-stone/60',
      )}
      style={!selected && !past ? { backgroundImage: d.state === 'blocked' ? HATCH : d.tooShort ? HATCH_LIGHT : undefined } : undefined}
    >
      <span className="font-display text-[20px] font-bold leading-none sm:text-[24px]">{dayNum}</span>
      {past ? null : d.state === 'blocked' ? (
        <span className="hidden text-[13px] font-medium text-ink-2 sm:inline">Blocked</span>
      ) : (
        <>
          <span className="tabular text-[12px] text-ink-2 sm:text-[13px]"><span className="sm:hidden">₹{String(+(d.price / 1000).toFixed(1))}k</span><span className="hidden sm:inline">{inr(d.price)}</span></span>
          {d.customPrice ? <span className="hidden text-[12px] font-semibold text-warning sm:block">Your price</span> : null}
          {d.pending ? <span className="text-[11px] font-semibold text-warning sm:text-[12px]">Req<span className="hidden sm:inline">uest</span></span> : d.tooShort ? <span className="hidden text-[12px] text-ink-2 sm:block">Too short</span> : null}
        </>
      )}
    </button>
  )
}
