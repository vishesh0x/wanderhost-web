import { useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import type { StaySummary } from '@/lib/types'
import { inr } from '@/lib/format'
import { Button, Icon } from '@/components/ui'
import { stayHref, type TripCarry } from './StayCard'

/**
 * Demo map. Stone and blue shapes, price pins placed by stay.map.x and .y (0 to 1).
 * Plus and minus scale the pins around the centre. "Search this area" sends the visible box.
 */
export function SearchMap({
  stays,
  trip,
  activeId,
  onHover,
  onSearchArea,
  dimmed,
  className,
}: {
  stays: StaySummary[]
  trip?: TripCarry
  activeId: string | null
  onHover: (id: string | null) => void
  onSearchArea: (bbox: string) => void
  dimmed?: boolean
  className?: string
}) {
  const [zoom, setZoom] = useState(1)
  const pos = (v: number) => 50 + (v - 0.5) * zoom * 100
  const half = 0.5 / zoom
  const bbox = [0.5 - half, 0.5 - half, 0.5 + half, 0.5 + half].map((n) => n.toFixed(3)).join(',')

  return (
    <div className={cn('relative overflow-hidden rounded-md bg-[#dde0d8]', className)} role="group" aria-label="Map of the results">
      {/* shapes */}
      <div aria-hidden="true" className="absolute inset-0">
        <div className="absolute inset-y-0 right-0 w-[22%] bg-[#bccad4]" />
        <div className="absolute left-[8%] top-[14%] h-[22%] w-[30%] rounded-[40%] bg-[#d0d8cb]" />
        <div className="absolute bottom-[10%] left-[20%] h-[26%] w-[34%] rounded-[45%] bg-[#d0d8cb]" />
        <div className="absolute inset-y-0 left-[48%] w-1 bg-white/80" />
        <div className="absolute inset-x-0 top-[66%] h-1 w-[78%] bg-white/80" />
        <div className="absolute left-[18%] top-[40%] size-16 rounded-full border border-[#c3c9bf] bg-[#cfd3c9]" />
      </div>
      <div className={cn('absolute inset-0 transition-opacity duration-200', dimmed && 'opacity-40')}>
        {stays.map((s) => {
          const on = s.id === activeId
          const label = s.total !== null ? s.total : s.nightly
          return (
            <Link
              key={s.id}
              to={stayHref(s.id, trip)}
              aria-label={`${s.title}, ${inr(label)}`}
              onMouseEnter={() => onHover(s.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(s.id)}
              onBlur={() => onHover(null)}
              style={{ left: `${pos(s.map.x)}%`, top: `${pos(s.map.y)}%` }}
              className={cn(
                'tabular absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm border px-2 py-1 text-[13px] font-semibold text-ink transition-[background-color,transform,box-shadow] duration-150',
                on ? 'z-10 scale-110 border-ink bg-marigold shadow-md' : 'border-ink bg-white hover:bg-stone',
              )}
            >
              {inr(label)}
            </Link>
          )
        })}
      </div>
      <div className="absolute left-4 top-4">
        <Button variant="secondary" size="sm" icon="search" className="border-hairline bg-white shadow-sm" onClick={() => onSearchArea(bbox)}>
          Search this area
        </Button>
      </div>
      <div className="absolute bottom-4 right-4 flex flex-col overflow-hidden rounded-md border border-hairline bg-white shadow-sm">
        <button type="button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))} className="flex size-11 items-center justify-center hover:bg-stone disabled:text-line">
          <Icon name="plus" size={16} />
        </button>
        <span className="h-px bg-hairline" />
        <button type="button" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} className="flex size-11 items-center justify-center hover:bg-stone disabled:text-line">
          <Icon name="minus" size={16} />
        </button>
      </div>
    </div>
  )
}

/** Static map block for the stay page: a circle for the approximate area. */
export function AreaMap({ area, className }: { area: string; className?: string }) {
  return (
    <div className={cn('relative aspect-[16/7] overflow-hidden rounded-md bg-[#dde0d8]', className)} role="img" aria-label={`Map of the area, ${area}`}>
      <div aria-hidden="true" className="absolute inset-y-0 right-0 w-[18%] bg-[#bccad4]" />
      <div aria-hidden="true" className="absolute inset-y-0 left-[38%] w-1 bg-white/80" />
      <div aria-hidden="true" className="absolute inset-x-0 top-[62%] h-1 w-[82%] bg-white/80" />
      <div aria-hidden="true" className="absolute left-[8%] top-[12%] h-[30%] w-[22%] rounded-[45%] bg-[#d0d8cb]" />
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-ink/10 sm:size-36" />
    </div>
  )
}
