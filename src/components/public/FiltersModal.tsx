import { useEffect, useState } from 'react'
import { cn } from '@/lib/cn'
import { inr, num, plural } from '@/lib/format'
import type { TripQuery } from '@/lib/searchState'
import { useSearch } from '@/api/public'
import { Button, Checkbox, Modal, Switch } from '@/components/ui'
import { AMENITY_OPTIONS, TYPE_OPTIONS, emptyFilters, toApiParams, type Filters } from './searchFilters'

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return d
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-hairline py-6 first:pt-0 last:border-b-0">
      <h3 className="mb-4 text-[17px] font-semibold">{title}</h3>
      {children}
    </section>
  )
}

export function ChoiceButton({ pressed, onClick, children, className }: { pressed: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex min-h-11 items-center justify-center whitespace-nowrap rounded-md border px-4 text-[15px] font-semibold transition-colors duration-150',
        pressed ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Histogram({ data, min, max }: { data: { from: number; to: number; count: number }[]; min?: number; max?: number }) {
  const top = Math.max(1, ...data.map((d) => d.count))
  return (
    <div className="flex h-20 items-end gap-[3px]" role="img" aria-label={`Price spread: ${data.map((d) => `${d.count} stays from ${inr(d.from)}`).join(', ')}`}>
      {data.map((d) => {
        const inside = (!min || d.to > min) && (!max || d.from < max)
        return <span key={d.from} className={cn('flex-1 rounded-t-[2px] transition-colors duration-150', inside ? 'bg-ink' : 'bg-line/60')} style={{ height: `${Math.max(4, (d.count / top) * 100)}%` }} />
      })}
    </div>
  )
}

export function FiltersModal({
  open,
  onClose,
  value,
  onApply,
  trip,
  nights,
}: {
  open: boolean
  onClose: () => void
  value: Filters
  onApply: (f: Filters) => void
  trip: TripQuery
  nights: number | null
}) {
  const [draft, setDraft] = useState<Filters>(value)
  useEffect(() => {
    if (open) setDraft(value)
  }, [open, value])
  const debounced = useDebounced(draft)
  const q = useSearch(toApiParams(trip, debounced))
  const set = (p: Partial<Filters>) => setDraft((d) => ({ ...d, ...p }))
  const toggle = (k: 'type' | 'amenity', v: string) => set({ [k]: draft[k].includes(v) ? draft[k].filter((x) => x !== v) : [...draft[k], v] } as Partial<Filters>)
  const count = q.data?.total
  const pendingCount = q.isFetching || debounced !== draft
  const maxNote = q.data?.histogram.length ? q.data.histogram[q.data.histogram.length - 1].to : undefined

  const numInput = (key: 'minPrice' | 'maxPrice', label: string) => (
    <label className="flex flex-1 flex-col gap-1.5 text-[14px] font-semibold">
      {label}
      <span className="relative">
        <span aria-hidden="true" className="absolute inset-y-0 left-3.5 flex items-center text-muted">₹</span>
        <input
          inputMode="numeric"
          value={draft[key] ? num(draft[key]!) : ''}
          placeholder={key === 'minPrice' ? '0' : maxNote ? `${num(maxNote)}+` : 'No limit'}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, ''))
            set({ [key]: n > 0 ? n : undefined })
          }}
          className="tabular h-12 w-full rounded-md border border-line bg-white pl-8 pr-3 text-[16px] font-normal focus:border-ink"
        />
      </span>
    </label>
  )

  const step = (key: 'bedrooms' | 'beds' | 'baths', label: string) => (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2">
      <span id={`f-${key}`} className="text-[15px] font-semibold">{label}</span>
      <div role="group" aria-labelledby={`f-${key}`} className="flex gap-2">
        {[undefined, 1, 2, 3, 4].map((n) => (
          <ChoiceButton key={n ?? 'any'} pressed={draft[key] === n} onClick={() => set({ [key]: n })} className="min-w-12 px-3">
            {n === undefined ? 'Any' : n === 4 ? '4+' : n}
          </ChoiceButton>
        ))}
      </div>
    </div>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Filters"
      size="md"
      footer={
        <>
          <Button variant="link" className="sm:mr-auto" onClick={() => setDraft(emptyFilters)}>
            Clear all
          </Button>
          <Button
            size="lg"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
          >
            {count === undefined ? 'Show stays' : `Show ${plural(count, 'stay')}`}
            <span aria-live="polite" className="sr-only">{pendingCount ? 'Updating count' : ''}</span>
          </Button>
        </>
      }
    >
      <Section title={nights ? 'Price a night, before fees' : 'Price a night'}>
        <div className={cn('transition-opacity duration-200', pendingCount && 'opacity-60')}>
          {q.data ? <Histogram data={q.data.histogram} min={draft.minPrice} max={draft.maxPrice} /> : <div className="skeleton h-20 rounded-sm" />}
        </div>
        <div className="mt-4 flex gap-3">
          {numInput('minPrice', 'Lowest')}
          {numInput('maxPrice', 'Highest')}
        </div>
        {draft.minPrice && draft.maxPrice && draft.minPrice > draft.maxPrice ? <p role="alert" className="mt-2 text-[13px] font-medium text-error">The lowest price is above the highest. Change one of them.</p> : null}
      </Section>
      <Section title="Type of place">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TYPE_OPTIONS.map((t) => (
            <ChoiceButton key={t.value} pressed={draft.type.includes(t.value)} onClick={() => toggle('type', t.value)}>
              {t.label}
            </ChoiceButton>
          ))}
        </div>
      </Section>
      <Section title="Rooms and beds">
        {step('bedrooms', 'Bedrooms')}
        {step('beds', 'Beds')}
        {step('baths', 'Baths')}
      </Section>
      <Section title="Amenities">
        <div className="grid gap-x-6 sm:grid-cols-2">
          {AMENITY_OPTIONS.map((a) => (
            <Checkbox key={a} label={a} checked={draft.amenity.includes(a)} onChange={() => toggle('amenity', a)} />
          ))}
        </div>
      </Section>
      <Section title="Booking">
        <div className="divide-y divide-hairline">
          <Switch checked={draft.instant} onChange={(v) => set({ instant: v })} label="Instant book" description="Book without waiting for the host." />
          <Switch checked={draft.freeCancel} onChange={(v) => set({ freeCancel: v })} label="Free cancellation" description="Flexible and moderate policies. Full refund before the date shown on each stay." />
        </div>
      </Section>
    </Modal>
  )
}
