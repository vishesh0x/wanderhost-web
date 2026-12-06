import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { cn } from '@/lib/cn'
import type { GuestCount } from '@/lib/types'
import { date as fmtDate } from '@/lib/format'
import { guestsLabel, tripSearch, type TripQuery } from '@/lib/searchState'
import { useDestinations } from '@/api/public'
import { Button, Icon, Popover, RangeCalendar, Stepper } from '@/components/ui'

/**
 * Search bar: Where (autocomplete), Check in, Check out, Guests.
 * "Search stays" goes to /search with the query in the URL.
 */
export function SearchBar({
  initial,
  onDone,
  className,
  autoFocus,
  stacked,
}: {
  initial: TripQuery
  onDone?: () => void
  className?: string
  autoFocus?: boolean
  /** One field per row, panels open in the flow. For the search modal. */
  stacked?: boolean
}) {
  const nav = useNavigate()
  const [location, setLocation] = useState(initial.location)
  const [range, setRange] = useState<{ checkIn?: string; checkOut?: string }>({ checkIn: initial.checkIn, checkOut: initial.checkOut })
  const [guests, setGuests] = useState<GuestCount>(initial.guests)
  const [datesOpen, setDatesOpen] = useState(false)

  function submit(e?: React.FormEvent) {
    e?.preventDefault()
    nav(`/search${tripSearch({ location: location.trim(), checkIn: range.checkIn, checkOut: range.checkOut, guests })}`)
    onDone?.()
  }

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Search stays"
      className={cn(
        'grid grid-cols-1 rounded-md border border-ink bg-white',
        !stacked && 'sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_auto]',
        className,
      )}
    >
      <WhereField value={location} onChange={setLocation} autoFocus={autoFocus} inline={stacked} />
      <Popover
        open={datesOpen}
        onOpenChange={setDatesOpen}
        label="Pick dates"
        inline={stacked}
        wrapperClassName={stacked ? undefined : 'sm:col-span-2 lg:col-span-2'}
        className="w-[min(92vw,720px)] p-5"
        trigger={({ toggle, open, id }) => (
          <div className={cn('grid grid-cols-2 border-t border-hairline', !stacked && 'h-full lg:border-t-0')}>
            <SegButton label="Check in" value={range.checkIn ? fmtDate(range.checkIn) : 'Add date'} empty={!range.checkIn} onClick={toggle} expanded={open} controls={id} className={stacked ? undefined : 'lg:border-l'} />
            <SegButton label="Check out" value={range.checkOut ? fmtDate(range.checkOut) : 'Add date'} empty={!range.checkOut} onClick={toggle} expanded={open} controls={id} className="border-l" />
          </div>
        )}
      >
        {(close) => (
          <div>
            <RangeCalendar value={range} onChange={(v) => { setRange(v); if (v.checkIn && v.checkOut) setTimeout(close, 180) }} />
            <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
              <Button variant="link" onClick={() => setRange({})}>Clear dates</Button>
              <Button size="sm" onClick={close}>Done</Button>
            </div>
          </div>
        )}
      </Popover>
      <div className={cn('flex flex-col items-stretch border-t border-hairline', !stacked && 'sm:col-span-2 lg:col-span-1 lg:border-t-0 lg:border-l')}>
        <Popover
          label="Guests"
          inline={stacked}
          wrapperClassName={stacked ? undefined : 'flex flex-1 flex-col'}
          align="right"
          className="w-[min(92vw,360px)] px-5 py-2"
          trigger={({ toggle, open, id }) => (
            <SegButton label="Guests" value={guestsLabel(guests)} onClick={toggle} expanded={open} controls={id} className="flex-1" />
          )}
        >
          <GuestPicker value={guests} onChange={setGuests} />
        </Popover>
      </div>
      <div className={cn('flex items-center border-t border-hairline p-1.5', !stacked && 'sm:col-span-2 lg:col-span-1 lg:border-t-0')}>
        <Button type="submit" size="lg" icon="search" className={cn('w-full', !stacked && 'lg:w-auto')}>
          Search stays
        </Button>
      </div>
    </form>
  )
}

function SegButton({ label, value, empty, onClick, expanded, controls, className }: { label: string; value: string; empty?: boolean; onClick: () => void; expanded: boolean; controls: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      aria-haspopup="dialog"
      className={cn('flex min-h-14 w-full flex-col justify-center border-hairline px-4 py-2 text-left transition-colors hover:bg-stone/60', className)}
    >
      <span className="text-[12px] font-semibold text-ink-2">{label}</span>
      <span className={cn('truncate text-[15px] font-medium', empty ? 'text-muted' : 'text-ink')}>{value}</span>
    </button>
  )
}

function WhereField({ value, onChange, autoFocus, inline }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; inline?: boolean }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const { data = [] } = useDestinations(value)
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const ev = inline ? 'click' : 'mousedown'
    document.addEventListener(ev, h)
    return () => document.removeEventListener(ev, h)
  }, [inline])
  const list = data.filter((d) => d.name.toLowerCase() !== value.toLowerCase())
  return (
    <div ref={box} className="relative flex min-h-14 flex-col justify-center px-4 py-2 transition-colors focus-within:bg-stone/40 hover:bg-stone/60">
      <label htmlFor={id} className="text-[12px] font-semibold text-ink-2">
        Where
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open && list.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder="City or area"
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !list.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % list.length) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + list.length) % list.length) }
          if (e.key === 'Enter' && active >= 0) { e.preventDefault(); onChange(list[active].name); setOpen(false) }
          if (e.key === 'Escape') setOpen(false)
        }}
        className="w-full bg-transparent text-[15px] font-medium text-ink placeholder:text-muted focus:outline-none"
      />
      {open && list.length > 0 ? (
        <ul id={`${id}-list`} role="listbox" className={cn(inline ? 'animate-fade-up -mx-4 mt-2 border-t border-hairline bg-white p-1.5' : 'animate-scale-in absolute left-0 top-full z-40 mt-1 w-full min-w-64 rounded-md border border-hairline bg-white p-1.5 shadow-[0_16px_40px_-8px_rgba(28,37,65,0.25)]')}>
          {list.map((d, i) => (
            <li
              key={d.name}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(d.name)
                setOpen(false)
              }}
              className={cn('flex cursor-pointer items-center gap-3 rounded px-3 py-2.5 text-[15px]', i === active ? 'bg-stone' : 'hover:bg-stone')}
            >
              <Icon name="map" size={16} className="text-ink-2" />
              {d.name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

export function GuestPicker({ value, onChange, max }: { value: GuestCount; onChange: (g: GuestCount) => void; max?: number }) {
  const count = value.adults + value.children
  const cap = max ?? 16
  return (
    <div className="divide-y divide-hairline">
      <Stepper label="Adults" description="Age 13 or more" value={value.adults} min={1} max={value.adults + Math.max(0, cap - count)} onChange={(v) => onChange({ ...value, adults: v })} maxNote={max ? `This stay allows ${max} guests.` : undefined} />
      <Stepper label="Children" description="Age 2 to 12" value={value.children} max={value.children + Math.max(0, cap - count)} onChange={(v) => onChange({ ...value, children: v })} />
      <Stepper label="Infants" description="Under 2. They do not count as guests." value={value.infants} max={5} onChange={(v) => onChange({ ...value, infants: v })} />
      <Stepper label="Pets" description="Check the house rules first." value={value.pets} max={3} onChange={(v) => onChange({ ...value, pets: v })} />
    </div>
  )
}
