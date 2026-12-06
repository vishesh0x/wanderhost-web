import { useRef } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from '@/components/ui'

export const RATING_WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/**
 * Accessible rating: a radio group of 5 buttons.
 * Arrow keys move and select. Tab enters the group once.
 * `tiles` shows a number and a word (overall). `stars` is compact (categories).
 */
export function RatingInput({
  value,
  onChange,
  labelledBy,
  variant = 'stars',
  invalid,
  id,
}: {
  value: number
  onChange: (v: number) => void
  labelledBy: string
  variant?: 'tiles' | 'stars'
  invalid?: boolean
  id?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const focusable = value || 1

  function move(to: number) {
    const v = Math.min(5, Math.max(1, to))
    onChange(v)
    refs.current[v - 1]?.focus()
  }

  return (
    <div
      id={id}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      className={cn(variant === 'tiles' ? 'grid grid-cols-5 gap-2 sm:gap-3' : 'flex gap-1')}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const checked = value === n
        return (
          <button
            key={n}
            ref={(el) => void (refs.current[n - 1] = el)}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={`${n} of 5, ${RATING_WORDS[n - 1]}`}
            tabIndex={n === focusable ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') (e.preventDefault(), move((value || 0) + 1))
              else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') (e.preventDefault(), move((value || 2) - 1))
              else if (e.key === 'Home') (e.preventDefault(), move(1))
              else if (e.key === 'End') (e.preventDefault(), move(5))
            }}
            className={
              variant === 'tiles'
                ? cn(
                    'flex min-h-16 flex-col items-start justify-center rounded-md border px-3 text-left transition-colors sm:px-4',
                    checked ? 'border-ink bg-ink text-white' : invalid ? 'border-error bg-white hover:border-ink' : 'border-line bg-white hover:border-ink',
                  )
                : 'flex size-11 items-center justify-center rounded-md transition-colors hover:bg-stone'
            }
          >
            {variant === 'tiles' ? (
              <>
                <span className="text-number text-[22px] leading-none">{n}</span>
                <span className="mt-1 text-[12px] leading-tight sm:text-[13px]">{RATING_WORDS[n - 1]}</span>
              </>
            ) : (
              <Icon name="star" size={24} className={n <= value ? 'fill-ink text-ink' : 'text-line'} />
            )}
          </button>
        )
      })}
    </div>
  )
}
