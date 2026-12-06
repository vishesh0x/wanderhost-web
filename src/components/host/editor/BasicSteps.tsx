import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { AMENITY_GROUPS, POLICY_OPTIONS, TYPE_OPTIONS, stepData } from '@/api/hostRules'
import { Checkbox, RadioCard, SelectField, Stepper, Switch, TextArea, TextField } from '@/components/ui'
import { policyText } from '@/lib/pricing'
import { cn } from '@/lib/cn'
import { StepFrame, useEditor, useStepForm } from './EditorContext'

/** Step 1: title, type, description, rooms. */
export function BasicsStep() {
  const { detail } = useEditor()
  const f = useStepForm(1, stepData(detail.stay, 1) as { title: string; type: string; description: string; guests: number; bedrooms: number; beds: number; baths: number })
  const v = f.values
  const tl = v.title.trim().length
  const dl = v.description.trim().length
  return (
    <StepFrame step={1} intro="Tell guests what your place is. Use plain words and exact facts." onNext={f.next} busy={f.busy}>
      <TextField
        label="Title"
        value={v.title}
        onChange={(e) => f.set({ title: e.target.value })}
        error={f.errors.title}
        hint="For example: Casa Azul, villa with plunge pool. Name the place and its best feature."
        aside={<span className={cn(tl > 80 && 'font-semibold text-error')}>{tl} of 80</span>}
        maxLength={120}
        autoComplete="off"
      />
      <SelectField label="Type of place" value={v.type} onChange={(e) => f.set({ type: e.target.value })} error={f.errors.type}>
        {TYPE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
      <TextArea
        label="Description"
        rows={8}
        value={v.description}
        onChange={(e) => f.set({ description: e.target.value })}
        error={f.errors.description}
        hint="Say how big it is, what is near, and what guests must know. Write at least 100 characters."
        aside={<span className={cn(dl < 100 && 'text-warning')}>{dl} of 100 or more</span>}
      />
      <div className="max-w-[560px] divide-y divide-hairline border-y border-hairline">
        <Stepper label="Guests at most" value={v.guests} onChange={(n) => f.set({ guests: n })} min={1} max={16} />
        <Stepper label="Bedrooms" description="Use 0 for a studio." value={v.bedrooms} onChange={(n) => f.set({ bedrooms: n })} min={0} max={20} />
        <Stepper label="Beds" value={v.beds} onChange={(n) => f.set({ beds: n })} min={1} max={30} />
        <Stepper label="Bathrooms" value={v.baths} onChange={(n) => f.set({ baths: n })} min={1} max={20} />
      </div>
    </StepFrame>
  )
}

/** Step 2: address, area, a simple pin box. */
export function LocationStep() {
  const { detail } = useEditor()
  const f = useStepForm(2, stepData(detail.stay, 2) as { address: string; area: string; region: string; city: string; map: { x: number; y: number; lat: number; lng: number } })
  const v = f.values
  const box = useRef<HTMLDivElement>(null)

  function place(x: number, y: number) {
    f.set({ map: { ...v.map, x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } })
  }
  function onPointer(e: PointerEvent<HTMLDivElement>) {
    const r = box.current!.getBoundingClientRect()
    place((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const d = 0.04
    const m: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }
    if (!m[e.key]) return
    e.preventDefault()
    place(v.map.x + m[e.key][0], v.map.y + m[e.key][1])
  }

  return (
    <StepFrame step={2} intro="Guests see the area before they book. They get the full address after they book." onNext={f.next} busy={f.busy}>
      <TextField
        label="Full street address"
        autoComplete="street-address"
        value={v.address}
        onChange={(e) => f.set({ address: e.target.value })}
        error={f.errors.address}
        hint="Only you, our team and guests with a booking see this."
      />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField label="Area shown to guests" value={v.area} onChange={(e) => f.set({ area: e.target.value })} error={f.errors.area} hint="For example Assagao." />
        <TextField label="Region" value={v.region} onChange={(e) => f.set({ region: e.target.value })} error={f.errors.region} hint="For example North Goa." />
        <TextField label="City or town" value={v.city} onChange={(e) => f.set({ city: e.target.value })} error={f.errors.city} hint="For example Goa." />
      </div>
      <div>
        <p className="mb-2 text-[14px] font-semibold" id="pin-label">
          Map pin
        </p>
        <div
          ref={box}
          role="group"
          aria-labelledby="pin-label"
          tabIndex={0}
          onPointerDown={onPointer}
          onKeyDown={onKey}
          className="relative h-64 cursor-crosshair touch-none overflow-hidden rounded-sm border border-hairline bg-stone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          style={{
            backgroundImage: 'linear-gradient(var(--color-hairline) 1px, transparent 1px), linear-gradient(90deg, var(--color-hairline) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink/40 bg-marigold/25"
            style={{ left: `${v.map.x * 100}%`, top: `${v.map.y * 100}%` }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink shadow"
            style={{ left: `${v.map.x * 100}%`, top: `${v.map.y * 100}%` }}
          />
        </div>
        <p className="mt-2 text-[13px] text-muted">Click the map to place the pin, or select it and use the arrow keys. Guests see the circle, not the exact spot.</p>
      </div>
    </StepFrame>
  )
}

/** Step 3: amenities by group. */
export function AmenitiesStep() {
  const { detail } = useEditor()
  const f = useStepForm(3, stepData(detail.stay, 3) as { amenities: string[] })
  const known = new Set(AMENITY_GROUPS.flatMap((g) => g.items))
  const other = f.values.amenities.filter((a) => !known.has(a))
  const toggle = (a: string, on: boolean) => f.set({ amenities: on ? [...f.values.amenities, a] : f.values.amenities.filter((x) => x !== a) })
  const groups = other.length ? [...AMENITY_GROUPS, { label: 'Other, from your listing', items: other }] : AMENITY_GROUPS

  return (
    <StepFrame step={3} intro="Pick what guests can use. Only pick what is true on arrival day." onNext={f.next} busy={f.busy}>
      <p className="-mb-4 text-[14px] text-ink-2" aria-live="polite">
        {f.values.amenities.length} picked. Pick at least 3.
      </p>
      {f.errors.amenities ? (
        <p role="alert" data-error="true" tabIndex={-1} className="text-[14px] font-medium text-error">
          {f.errors.amenities}
        </p>
      ) : null}
      {groups.map((g) => (
        <fieldset key={g.label} className="min-w-0">
          <legend className="mb-2 text-[16px] font-bold">{g.label}</legend>
          <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            {g.items.map((a) => (
              <Checkbox key={a} label={a} checked={f.values.amenities.includes(a)} onChange={(e) => toggle(a, e.target.checked)} />
            ))}
          </div>
        </fieldset>
      ))}
    </StepFrame>
  )
}

const nv = (n: number) => (Number.isNaN(n) ? '' : n)
const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${String(from + i).padStart(2, '0')}:00`)

/** Step 6: instant book, nights, notice, window, times. */
export function AvailabilityStep() {
  const { detail } = useEditor()
  const f = useStepForm(
    6,
    stepData(detail.stay, 6) as { instantBook: boolean; minNights: number; maxNights: number; noticeDays: number; windowMonths: number; checkInAfter: string; checkOutBefore: string },
  )
  const v = f.values
  return (
    <StepFrame step={6} intro="Set when guests can book and how long they can stay. Changes here go live at once." onNext={f.next} busy={f.busy} onBack={f.back}>
      <div className="max-w-[640px] border-y border-hairline">
        <Switch
          label="Instant book"
          description={v.instantBook ? 'Guests book at once. You get the money after check-in.' : 'Guests send a request. You have 24 hours to reply.'}
          checked={v.instantBook}
          onChange={(b) => f.set({ instantBook: b })}
        />
      </div>
      <div className="grid max-w-[640px] gap-5 sm:grid-cols-2">
        <TextField label="Shortest stay (nights)" type="number" inputMode="numeric" min={1} max={30} value={nv(v.minNights)} onChange={(e) => f.set({ minNights: e.target.value === '' ? NaN : Number(e.target.value) })} error={f.errors.minNights} />
        <TextField label="Longest stay (nights)" type="number" inputMode="numeric" min={1} max={365} value={nv(v.maxNights)} onChange={(e) => f.set({ maxNights: e.target.value === '' ? NaN : Number(e.target.value) })} error={f.errors.maxNights} />
        <TextField label="Notice before check-in (days)" type="number" inputMode="numeric" min={0} max={30} value={nv(v.noticeDays)} onChange={(e) => f.set({ noticeDays: e.target.value === '' ? NaN : Number(e.target.value) })} error={f.errors.noticeDays} hint="0 means a guest can book for today." />
        <SelectField label="Guests can book up to" value={v.windowMonths} onChange={(e) => f.set({ windowMonths: Number(e.target.value) })} error={f.errors.windowMonths}>
          {[3, 6, 9, 12, 18, 24].map((m) => (
            <option key={m} value={m}>
              {m} months ahead
            </option>
          ))}
        </SelectField>
        <SelectField label="Check-in after" value={v.checkInAfter} onChange={(e) => f.set({ checkInAfter: e.target.value })} error={f.errors.checkInAfter}>
          {hours(8, 23).map((h) => (
            <option key={h}>{h}</option>
          ))}
        </SelectField>
        <SelectField label="Check-out before" value={v.checkOutBefore} onChange={(e) => f.set({ checkOutBefore: e.target.value })} error={f.errors.checkOutBefore}>
          {hours(6, 16).map((h) => (
            <option key={h}>{h}</option>
          ))}
        </SelectField>
      </div>
    </StepFrame>
  )
}

/** Step 7: house rules and the cancellation policy. */
export function RulesStep() {
  const { detail } = useEditor()
  const f = useStepForm(
    7,
    stepData(detail.stay, 7) as { petsAllowed: number; partiesAllowed: boolean; smokingAllowed: boolean; quietHours: string; extra: string; cancellation: string },
  )
  const v = f.values
  return (
    <StepFrame step={7} intro="Guests see these rules before they book. Rules and policy changes go live at once." onNext={f.next} busy={f.busy} onBack={f.back}>
      <section className="flex flex-col gap-1">
        <h3 className="text-title-3">House rules</h3>
        <div className="mt-2 max-w-[640px] divide-y divide-hairline border-y border-hairline">
          <Stepper label="Pets allowed" description="Use 0 if no pets are allowed." value={v.petsAllowed} onChange={(n) => f.set({ petsAllowed: n })} min={0} max={5} />
          <Switch label="Parties and events" description="Guests may hold parties." checked={v.partiesAllowed} onChange={(b) => f.set({ partiesAllowed: b })} />
          <Switch label="Smoking" description="Guests may smoke inside." checked={v.smokingAllowed} onChange={(b) => f.set({ smokingAllowed: b })} />
        </div>
        <div className="mt-5 grid max-w-[640px] gap-5">
          <TextField label="Quiet hours" optional placeholder="22:00 to 07:00" value={v.quietHours} onChange={(e) => f.set({ quietHours: e.target.value })} error={f.errors.quietHours} hint="Write the hours like 22:00 to 07:00." />
          <TextArea label="Other rules" optional rows={3} value={v.extra} onChange={(e) => f.set({ extra: e.target.value })} error={f.errors.extra} hint="For example: Take off shoes inside. 500 characters at most." />
        </div>
      </section>
      <fieldset className="flex max-w-[760px] flex-col gap-3">
        <legend className="text-title-3 mb-2">Cancellation policy</legend>
        {POLICY_OPTIONS.map((o) => (
          <RadioCard
            key={o.value}
            name="policy"
            value={o.value}
            checked={v.cancellation === o.value}
            onChange={(x) => f.set({ cancellation: x })}
            title={o.title}
            description={policyText(o.value)}
          />
        ))}
        {f.errors.cancellation ? <p className="text-[13px] font-medium text-error">{f.errors.cancellation}</p> : null}
      </fieldset>
    </StepFrame>
  )
}
