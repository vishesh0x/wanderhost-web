
import { Seo } from '@/seo/Seo'
import { useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { dateRange, plural } from '@/lib/format'
import { useTripQuery } from '@/lib/searchState'
import { useSearch } from '@/api/public'
import { Button, Checkbox, EmptyState, Icon, Modal, Popover, RangeCalendar } from '@/components/ui'
import { QueryError } from '@/pages/system/QueryState'
import { StayRow, StayRowSkeleton } from '@/components/public/StayCard'
import { SearchMap } from '@/components/public/SearchMap'
import { ChoiceButton, FiltersModal } from '@/components/public/FiltersModal'
import { TYPE_OPTIONS, countFilters, emptyFilters, readFilters, readPage, readSort, toApiParams, writeFilters, type Filters, type Sort } from '@/components/public/searchFilters'

const typeLabel = (v: string) => TYPE_OPTIONS.find((t) => t.value === v)?.label ?? v

function ToggleButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <ChoiceButton pressed={pressed} onClick={onClick} className="shrink-0">
      {children}
    </ChoiceButton>
  )
}

function PopButton({ label, active, children }: { label: string; active: boolean; children: (close: () => void) => React.ReactNode }) {
  return (
    <Popover
      label={label}
      className="w-72 p-4"
      trigger={({ toggle, open, id }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-haspopup="dialog"
          className={cn('flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-4 text-[15px] font-semibold transition-colors duration-150', active ? 'border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]' : 'border-line hover:border-ink')}
        >
          {label}
          <Icon name="chevD" size={14} className={cn('transition-transform duration-150', open && 'rotate-180')} />
        </button>
      )}
    >
      {children}
    </Popover>
  )
}

function PriceForm({ filters, onApply }: { filters: Filters; onApply: (p: Partial<Filters>) => void }) {
  const [min, setMin] = useState(filters.minPrice ? String(filters.minPrice) : '')
  const [max, setMax] = useState(filters.maxPrice ? String(filters.maxPrice) : '')
  const n = (s: string) => Number(s.replace(/\D/g, '')) || undefined
  const bad = !!n(min) && !!n(max) && n(min)! > n(max)!
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!bad) onApply({ minPrice: n(min), maxPrice: n(max) }) }}>
      <p className="text-[14px] text-ink-2">Price a night, before fees.</p>
      <div className="flex gap-2">
        {([['Lowest', min, setMin], ['Highest', max, setMax]] as const).map(([label, v, set]) => (
          <label key={label} className="flex flex-1 flex-col gap-1 text-[13px] font-semibold">
            {label}
            <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value)} placeholder="₹" className="tabular h-11 w-full rounded-md border border-line px-3 text-[15px] font-normal focus:border-ink" />
          </label>
        ))}
      </div>
      {bad ? <p role="alert" className="text-[13px] font-medium text-error">The lowest price is above the highest. Change one of them.</p> : null}
      <div className="flex items-center justify-between">
        <Button variant="link" onClick={() => onApply({ minPrice: undefined, maxPrice: undefined })}>Clear</Button>
        <Button size="sm" type="submit" disabled={bad}>Apply</Button>
      </div>
    </form>
  )
}

export default function SearchPage() {
  const { trip, update, params, setParams } = useTripQuery()
  const filters = useMemo(() => readFilters(params), [params])
  const sort = readSort(params)
  const page = readPage(params)
  const bbox = params.get('bbox')
  const apiParams = toApiParams(trip, filters, { sort, page, bbox })
  const q = useSearch(apiParams)

  const [filtersOpen, setFiltersOpen] = useState(false)
  const [datesOpen, setDatesOpen] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const top = useRef<HTMLDivElement>(null)

  const nights = q.data?.nights ?? null
  const place = trip.location || 'India'
  const filterCount = countFilters(filters, bbox)
  const dim = q.isFetching && !q.isPending

  const patch = (fn: (sp: URLSearchParams) => void) =>
    setParams(
      (prev) => {
        const sp = new URLSearchParams(prev)
        fn(sp)
        sp.delete('page')
        return sp
      },
      { replace: true },
    )
  const applyFilters = (f: Filters) => patch((sp) => void writeFilters(f, sp))
  const setFilter = (p: Partial<Filters>) => applyFilters({ ...filters, ...p })
  const setPage = (n: number) => {
    setParams((prev) => {
      const sp = new URLSearchParams(prev)
      if (n <= 1) sp.delete('page')
      else sp.set('page', String(n))
      return sp
    })
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const chips: { key: string; label: string; remove: () => void }[] = []
  if (filters.minPrice || filters.maxPrice)
    chips.push({
      key: 'price',
      label: filters.minPrice && filters.maxPrice ? `₹${filters.minPrice.toLocaleString('en-IN')} to ₹${filters.maxPrice.toLocaleString('en-IN')} a night` : filters.minPrice ? `From ₹${filters.minPrice.toLocaleString('en-IN')} a night` : `Up to ₹${filters.maxPrice!.toLocaleString('en-IN')} a night`,
      remove: () => setFilter({ minPrice: undefined, maxPrice: undefined }),
    })
  filters.type.forEach((t) => chips.push({ key: `t-${t}`, label: typeLabel(t), remove: () => setFilter({ type: filters.type.filter((x) => x !== t) }) }))
  if (filters.bedrooms) chips.push({ key: 'bd', label: `${filters.bedrooms}+ bedrooms`, remove: () => setFilter({ bedrooms: undefined }) })
  if (filters.beds) chips.push({ key: 'bs', label: `${filters.beds}+ beds`, remove: () => setFilter({ beds: undefined }) })
  if (filters.baths) chips.push({ key: 'ba', label: `${filters.baths}+ baths`, remove: () => setFilter({ baths: undefined }) })
  filters.amenity.forEach((a) => chips.push({ key: `a-${a}`, label: a, remove: () => setFilter({ amenity: filters.amenity.filter((x) => x !== a) }) }))
  if (filters.instant) chips.push({ key: 'in', label: 'Instant book', remove: () => setFilter({ instant: false }) })
  if (filters.freeCancel) chips.push({ key: 'fc', label: 'Free cancellation', remove: () => setFilter({ freeCancel: false }) })
  if (bbox) chips.push({ key: 'bbox', label: 'Map area', remove: () => patch((sp) => void sp.delete('bbox')) })

  function removeBlocker(key: string) {
    if (key === 'instant') setFilter({ instant: false })
    else if (key === 'freeCancel') setFilter({ freeCancel: false })
    else if (key === 'type') setFilter({ type: [] })
    else if (key.startsWith('amenity:')) setFilter({ amenity: filters.amenity.filter((a) => a !== key.slice(8)) })
  }

  if (q.error && !q.data) return <QueryError error={q.error} retry={() => q.refetch()} />

  const data = q.data
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const tripCarry = { checkIn: trip.checkIn, checkOut: trip.checkOut, guests: trip.guests }
  const price = filters.minPrice || filters.maxPrice

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
      <Seo path="/search" title={trip.location ? `Stays in ${trip.location}` : 'Stays across India'} description={`Sample stays in ${place}. Every total includes the cleaning fee, service fee and GST.`} />
      <div ref={top} className="scroll-mt-20" />
      {/* Filter bar */}
      <div className="-mx-4 border-b border-hairline px-4 py-3 sm:-mx-8 sm:px-8">
        <div className="flex items-center gap-3">
          <div role="group" aria-label="Filters" className="-mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-haspopup="dialog"
              className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-md border px-4 text-[15px] font-semibold transition-colors duration-150', filterCount ? 'border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]' : 'border-line hover:border-ink')}
            >
              <Icon name="filter" size={16} />
              All filters{filterCount ? <span className="tabular"> ({filterCount})</span> : null}
            </button>
            <PopButton label="Price" active={!!price}>
              {(close) => (
                <PriceForm filters={filters} onApply={(p) => { setFilter(p); close() }} />
              )}
            </PopButton>
            <PopButton label="Type of place" active={filters.type.length > 0}>
              {() => (
                <div className="flex flex-col px-1">
                  {TYPE_OPTIONS.map((t) => (
                    <Checkbox key={t.value} label={t.label} checked={filters.type.includes(t.value)} onChange={() => setFilter({ type: filters.type.includes(t.value) ? filters.type.filter((x) => x !== t.value) : [...filters.type, t.value] })} />
                  ))}
                </div>
              )}
            </PopButton>
            <PopButton label="Bedrooms" active={!!filters.bedrooms}>
              {(close) => (
                <div className="flex flex-wrap gap-2">
                  {[undefined, 1, 2, 3, 4].map((n) => (
                    <ChoiceButton key={n ?? 'any'} pressed={filters.bedrooms === n} onClick={() => { setFilter({ bedrooms: n }); close() }} className="min-w-12 px-3">
                      {n === undefined ? 'Any' : n === 4 ? '4+' : n}
                    </ChoiceButton>
                  ))}
                </div>
              )}
            </PopButton>
            <ToggleButton pressed={filters.instant} onClick={() => setFilter({ instant: !filters.instant })}>Instant book</ToggleButton>
            <ToggleButton pressed={filters.freeCancel} onClick={() => setFilter({ freeCancel: !filters.freeCancel })}>Free cancellation</ToggleButton>
          </div>
          <label className="hidden shrink-0 items-center gap-2 text-[14px] text-ink-2 sm:flex">
            Sort by
            <span className="relative">
              <select
                value={sort}
                onChange={(e) => patch((sp) => void (e.target.value === 'recommended' ? sp.delete('sort') : sp.set('sort', e.target.value as Sort)))}
                className="h-11 appearance-none rounded-md border border-line bg-white pl-3 pr-9 text-[15px] font-medium text-ink focus:border-ink"
              >
                <option value="recommended">Recommended</option>
                <option value="price_asc">{nights ? 'Total price, low to high' : 'Price, low to high'}</option>
                <option value="rating">Rating</option>
              </select>
              <Icon name="chevD" size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </span>
          </label>
        </div>
        <label className="mt-2 flex items-center gap-2 text-[14px] text-ink-2 sm:hidden">
          Sort by
          <select value={sort} onChange={(e) => patch((sp) => void (e.target.value === 'recommended' ? sp.delete('sort') : sp.set('sort', e.target.value)))} className="h-11 flex-1 rounded-md border border-line bg-white px-3 text-[15px] text-ink">
            <option value="recommended">Recommended</option>
            <option value="price_asc">{nights ? 'Total price, low to high' : 'Price, low to high'}</option>
            <option value="rating">Rating</option>
          </select>
        </label>
      </div>

      <div className="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_minmax(340px,42%)] xl:grid-cols-[minmax(0,1fr)_minmax(420px,44%)]">
        <div className={cn('min-w-0 pb-10', showMap && 'hidden lg:block')}>
          <div className="flex flex-col gap-2 pb-5 pt-7">
            <h1 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-tight text-balance" aria-live="polite">
              {data ? `${plural(data.total, 'stay')} in ${place}` : `Stays in ${place}`}
            </h1>
            <p className="text-[14px] text-ink-2">
              {trip.checkIn && trip.checkOut ? (
                nights ? `Totals are for ${plural(nights, 'night')} (${dateRange(trip.checkIn, trip.checkOut, { year: false })}) and include all fees and GST.` : 'Totals include all fees and GST.'
              ) : (
                'Prices are a night, before fees. Add dates for the total with all fees and GST.'
              )}
            </p>
          </div>

          {chips.length ? (
            <ul className="mb-3 flex flex-wrap items-center gap-2" aria-label="Applied filters">
              {chips.map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={c.remove} aria-label={`Remove filter: ${c.label}`} className="group flex min-h-9 items-center gap-1.5 rounded-md bg-stone px-3 text-[14px] font-medium transition-colors hover:bg-stone-deep">
                    {c.label}
                    <Icon name="x" size={14} className="text-ink-2 group-hover:text-ink" />
                  </button>
                </li>
              ))}
              <li>
                <Button variant="link" className="ml-1 text-[14px]" onClick={() => applyFilters(emptyFilters)}>Clear all</Button>
              </li>
            </ul>
          ) : null}

          {q.isPending ? (
            <ul aria-busy="true" aria-label="Loading stays" className="border-t border-hairline">
              {Array.from({ length: 5 }, (_, i) => <StayRowSkeleton key={i} />)}
            </ul>
          ) : data && data.items.length === 0 ? (
            <EmptyState
              title="No stays match."
              action={
                <>
                  {filterCount ? <Button onClick={() => { applyFilters(emptyFilters); patch((sp) => void sp.delete('bbox')) }}>Clear all filters</Button> : null}
                  {trip.checkIn ? <Button variant="secondary" onClick={() => setDatesOpen(true)}>Change dates</Button> : null}
                  {trip.location ? <Button variant="secondary" onClick={() => update({ location: '' })}>Search all of India</Button> : null}
                </>
              }
            >
              {data.blockers.length && data.blockers[0].removes > 0 ? (
                <div className="flex flex-col gap-3">
                  <p>
                    {data.blockers.filter((b) => b.removes > 0).slice(0, 2).map((b) => `The ${b.label} filter`).join(' and ')} removes {data.blockers[0].removes > 1 ? 'most stays' : 'the stay'}. Remove it to see more.
                  </p>
                  <ul className="flex flex-col gap-2">
                    {data.blockers.slice(0, 3).map((b) => (
                      <li key={b.key} className="flex items-center justify-between gap-4 border-b border-hairline py-2 text-[15px]">
                        <span>
                          {b.label}, removes <span className="tabular font-semibold">{b.removes}</span> {b.removes === 1 ? 'stay' : 'stays'}
                        </span>
                        <Button size="sm" variant="secondary" onClick={() => removeBlocker(b.key)} aria-label={`Remove filter: ${b.label}`}>Remove</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p>{trip.checkIn ? 'No stay is free on these dates. Pick other dates or search a wider area.' : 'Try a wider area or a different place.'}</p>
              )}
            </EmptyState>
          ) : data ? (
            <>
              <ul className={cn('border-t border-hairline transition-opacity duration-200', dim && 'opacity-50')} aria-busy={dim}>
                {data.items.map((s) => <StayRow key={s.id} stay={s} trip={tripCarry} active={hover === s.id} onHover={setHover} />)}
              </ul>
              <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
                <Button variant="secondary" icon="chevL" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="tabular text-[14px] text-ink-2" aria-current="page">Page {page} of {pages}</span>
                <Button variant="secondary" iconRight="chevR" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next page</Button>
              </nav>
            </>
          ) : null}
        </div>

        <div className={cn('pb-24 pt-5 lg:block lg:pb-8', showMap ? 'block' : 'hidden')}>
          <SearchMap
            stays={data?.items ?? []}
            trip={tripCarry}
            activeId={hover}
            onHover={setHover}
            dimmed={dim || q.isPending}
            onSearchArea={(b) => patch((sp) => void sp.set('bbox', b))}
            className="h-[70dvh] lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)] lg:min-h-[420px]"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => { setShowMap((v) => !v); window.scrollTo({ top: 0 }) }}
        className="fixed bottom-5 left-1/2 z-30 flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-md bg-ink px-5 text-[15px] font-semibold text-white shadow-lg transition-colors hover:bg-ink-hover lg:hidden"
      >
        <Icon name={showMap ? 'list' : 'map'} size={18} />
        {showMap ? 'List' : 'Map'}
      </button>

      <FiltersModal open={filtersOpen} onClose={() => setFiltersOpen(false)} value={filters} onApply={applyFilters} trip={trip} nights={nights} />

      <Modal open={datesOpen} onClose={() => setDatesOpen(false)} title="Change dates" size="lg" footer={<><Button variant="link" className="sm:mr-auto" onClick={() => { update({ checkIn: undefined, checkOut: undefined }); setDatesOpen(false) }}>Search without dates</Button><Button onClick={() => setDatesOpen(false)}>Done</Button></>}>
        <RangeCalendar value={{ checkIn: trip.checkIn, checkOut: trip.checkOut }} onChange={(v) => update({ checkIn: v.checkIn, checkOut: v.checkOut })} />
      </Modal>
    </div>
  )
}
