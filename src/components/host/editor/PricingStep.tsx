import { useMemo, useState } from 'react'
import { discountWarning, stepData } from '@/api/hostRules'
import { Banner, ReceiptLines, Stepper, TextField } from '@/components/ui'
import { addDays, inr, parseDay, plural, today, weekday } from '@/lib/format'
import { computeQuote } from '@/lib/pricing'
import { cn } from '@/lib/cn'
import { StepFrame, useEditor, useStepForm } from './EditorContext'

type N = number | ''
interface Values extends Record<string, unknown> {
  baseRate: N
  weekendRate: N
  cleaningFee: N
  extraGuestFee: N
  guestsIncluded: number
  weeklyDiscountPct: N
  monthlyDiscountPct: N
}

const toN = (s: string): N => {
  const d = s.replace(/\D/g, '')
  return d === '' ? '' : Number(d)
}

function nextFriday() {
  let d = addDays(today(), 7)
  while (parseDay(d).getDay() !== 5) d = addDays(d, 1)
  return d
}

/** Step 5: rates, fees, discounts and a live guest price. */
export function PricingStep() {
  const { detail } = useEditor()
  const stay = detail.stay
  const init = stepData(stay, 5) as Record<string, number | undefined>
  const f = useStepForm<Values>(5, {
    baseRate: init.baseRate ? (init.baseRate as number) : '',
    weekendRate: init.weekendRate ?? '',
    cleaningFee: init.cleaningFee ?? 0,
    extraGuestFee: init.extraGuestFee ?? 0,
    guestsIncluded: init.guestsIncluded ?? 2,
    weeklyDiscountPct: init.weeklyDiscountPct ?? 0,
    monthlyDiscountPct: init.monthlyDiscountPct ?? 0,
  })
  const v = f.values
  const warn = discountWarning(Number(v.weeklyDiscountPct) || 0, Number(v.monthlyDiscountPct) || 0)
  const money = (k: keyof Values) => ({
    inputMode: 'numeric' as const,
    prefix: '₹',
    value: v[k] === '' ? '' : String(v[k]),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => f.set({ [k]: toN(e.target.value) } as Partial<Values>),
    error: f.errors[k as string],
    className: 'tabular',
  })

  return (
    <StepFrame step={5} intro="Guests see one total with every fee in it. Enter all amounts in rupees. Price changes go live at once." onNext={f.next} busy={f.busy} onBack={f.back}>
      <section className="flex flex-col gap-4">
        <div>
          <h3 className="text-title-3">Nightly rates</h3>
          <p className="mt-1 text-[14px] text-ink-2">The base rate covers the guests up to your base count.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Base nightly rate" {...money('baseRate')} hint={`Similar stays in ${detail.similar.area}: ${inr(detail.similar.min)} to ${inr(detail.similar.max)}.`} />
          <TextField label="Friday and Saturday rate" optional {...money('weekendRate')} hint="Empty means the base rate." />
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-hairline pt-8">
        <div>
          <h3 className="text-title-3">Fees</h3>
          <p className="mt-1 text-[14px] text-ink-2">Each fee is its own line in the guest price.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Cleaning fee" {...money('cleaningFee')} hint="One time for each booking." />
          <TextField label="Extra guest fee" {...money('extraGuestFee')} suffix={<span className="pr-3 text-[14px] text-muted">a guest a night</span>} hint="Use 0 for no fee." />
        </div>
        <div className="max-w-[360px] border-y border-hairline">
          <Stepper label="Extra guest fee starts after" value={v.guestsIncluded} onChange={(n) => f.set({ guestsIncluded: n })} min={1} max={Math.max(1, stay.guests)} description={`${plural(v.guestsIncluded, 'guest')} included in the base rate`} />
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-hairline pt-8">
        <div>
          <h3 className="text-title-3">Discounts for long stays</h3>
          <p className="mt-1 text-[14px] text-ink-2">A long stay fills more of your calendar. Hosts near you give 5% to 15%.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Weekly, 7 nights or more" inputMode="numeric" suffix={<span className="pr-3 text-[15px] text-muted">%</span>} value={v.weeklyDiscountPct === '' ? '' : String(v.weeklyDiscountPct)} onChange={(e) => f.set({ weeklyDiscountPct: toN(e.target.value) })} error={f.errors.weeklyDiscountPct} className="tabular" />
          <TextField label="Monthly, 28 nights or more" inputMode="numeric" suffix={<span className="pr-3 text-[15px] text-muted">%</span>} value={v.monthlyDiscountPct === '' ? '' : String(v.monthlyDiscountPct)} onChange={(e) => f.set({ monthlyDiscountPct: toN(e.target.value) })} error={f.errors.monthlyDiscountPct} className="tabular" />
        </div>
        {warn ? (
          <Banner tone="warning" live>
            {warn} You can still save.
          </Banner>
        ) : null}
      </section>

      <GuestPays stay={stay} v={v} />
    </StepFrame>
  )
}

function GuestPays({ stay, v }: { stay: ReturnType<typeof useEditor>['detail']['stay']; v: Values }) {
  const [nights, setNights] = useState(3)
  const start = useMemo(nextFriday, [])
  const base = Number(v.baseRate) || 0
  const guests = Math.min(stay.guests, v.guestsIncluded + (Number(v.extraGuestFee) > 0 ? 1 : 0))

  const quote = useMemo(() => {
    if (base <= 0) return null
    const pricing = {
      baseRate: base,
      weekendRate: Number(v.weekendRate) > 0 ? Number(v.weekendRate) : undefined,
      cleaningFee: Number(v.cleaningFee) || 0,
      extraGuestFee: Number(v.extraGuestFee) || 0,
      guestsIncluded: v.guestsIncluded,
      weeklyDiscountPct: Math.min(90, Number(v.weeklyDiscountPct) || 0),
      monthlyDiscountPct: Math.min(90, Number(v.monthlyDiscountPct) || 0),
    }
    return computeQuote({ ...stay, pricing, priceOverrides: undefined }, start, addDays(start, nights), guests)
  }, [stay, v, base, start, nights, guests])

  return (
    <section aria-labelledby="gp-h" className="rounded-md bg-stone p-5 sm:p-7">
      <h3 id="gp-h" className="text-title-3">
        Guest pays for {plural(nights, 'night')}
      </h3>
      <div role="group" aria-label="Number of nights" className="mt-4 grid grid-cols-3 gap-2">
        {[1, 3, 7].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={nights === n}
            onClick={() => setNights(n)}
            className={cn('min-h-11 rounded-md border text-[15px] font-semibold transition-colors', nights === n ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink')}
          >
            {plural(n, 'night')}
          </button>
        ))}
      </div>
      {quote ? (
        <div aria-live="polite">
          <p className="mb-3 mt-5 text-[14px] text-ink-2">
            {weekday(start)} to {weekday(addDays(start, nights))}, {plural(guests, 'guest')}
          </p>
          <ReceiptLines lines={quote.lines} total={quote.total} totalLabel="Guest pays" />
          <div className="mt-4 flex items-end justify-between border-t border-hairline pt-3">
            <span className="text-[15px] font-semibold">You get</span>
            <span className="text-number text-[30px] leading-none text-success">{inr(quote.hostPayout)}</span>
          </div>
          <p className="mt-3 text-[13px] text-ink-2">The host fee is 3% of nights and fees. GST goes to the government.</p>
        </div>
      ) : (
        <p className="mt-5 text-[15px] text-ink-2">Enter a base nightly rate to see what a guest pays.</p>
      )}
    </section>
  )
}
