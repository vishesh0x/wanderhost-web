import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useHostListing } from '@/api/host'
import { STEPS, stepStates, type StepState } from '@/api/hostRules'
import { AmenitiesStep, AvailabilityStep, BasicsStep, LocationStep, RulesStep } from '@/components/host/editor/BasicSteps'
import { EditorProvider, SaveStateText, useEditor } from '@/components/host/editor/EditorContext'
import { PhotosStep } from '@/components/host/editor/PhotosStep'
import { PricingStep } from '@/components/host/editor/PricingStep'
import { ReviewStep } from '@/components/host/editor/ReviewStep'
import { ButtonLink, Icon, ListingStatusTag, SelectField, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { QueryError } from '@/pages/system/QueryState'
import { useEffect } from 'react'

export default function ListingEditorPage() {
  const { id = '', step: stepParam } = useParams()
  const step = Number(stepParam)
  const q = useHostListing(id)

  if (!Number.isInteger(step) || step < 1 || step > 8) return <Navigate to={`/host/listings/${id}/edit/1`} replace />
  if (q.error)
    return (
      <QueryError
        error={q.error}
        retry={q.refetch}
        notFound={{ title: 'We cannot find this listing', text: 'It may be deleted. Go to your listings to pick another.' }}
        noAccess={{ title: 'This listing is not yours', text: 'You can only edit your own listings.', backTo: '/host/listings', backLabel: 'Go to my listings' }}
      />
    )
  if (q.isLoading || !q.data)
    return (
      <div aria-busy="true" aria-label="Loading the editor" className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
        <Skeleton className="h-[480px]" />
      </div>
    )

  return (
    <EditorProvider id={id} detail={q.data}>
      <Editor step={step} />
    </EditorProvider>
  )
}

function Editor({ step }: { step: number }) {
  const { detail, id } = useEditor()
  const navigate = useNavigate()
  const s = detail.stay
  const states = stepStates(s, detail.step)
  const noteSteps = new Set(detail.adminNotes.map((n) => n.step))

  // Move focus to the step title after a step change.
  useEffect(() => {
    document.getElementById('step-title')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [step])

  const body = [BasicsStep, LocationStep, AmenitiesStep, PhotosStep, PricingStep, AvailabilityStep, RulesStep, ReviewStep][step - 1]
  const Body = body

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[14px] text-ink-2">
            <Link to="/host/listings" className="underline underline-offset-4">
              Listings
            </Link>{' '}
            / {s.title || 'New listing'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="font-display text-[26px] font-bold leading-tight [font-stretch:78%]">{s.title || 'New listing'}</h1>
            <ListingStatusTag status={s.status} className="text-[13px]" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <SaveStateText />
          <ButtonLink to={`/host/listings/${id}/preview`} variant="secondary" icon="eye" size="sm">
            Preview
          </ButtonLink>
          <Link to="/host/listings" className="text-[14px] font-semibold underline underline-offset-4">
            Save and exit
          </Link>
        </div>
      </header>

      {/* Small screens: progress and a select */}
      <div className="lg:hidden">
        <div className="mb-3 flex items-center gap-3" aria-hidden="true">
          {STEPS.map((x) => (
            <span key={x.n} className={cn('h-1 flex-1 rounded-full', x.n < step ? 'bg-ink' : x.n === step ? 'bg-marigold' : 'bg-stone-deep')} />
          ))}
        </div>
        <SelectField label={`Step ${step} of 8`} value={step} onChange={(e) => navigate(`/host/listings/${id}/edit/${e.target.value}`)}>
          {STEPS.map((x) => (
            <option key={x.n} value={x.n}>
              {x.n}. {x.label}
              {states[x.n] === 'missing' ? ' (needs work)' : states[x.n] === 'done' ? ' (done)' : ''}
            </option>
          ))}
        </SelectField>
      </div>

      <div className="grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
        <nav aria-label="Steps" className="hidden lg:block">
          <ol className="sticky top-8 flex flex-col gap-1">
            {STEPS.map((x) => (
              <li key={x.n}>
                <StepLink n={x.n} label={x.label} current={x.n === step} state={states[x.n]} hasNote={noteSteps.has(x.n)} photos={s.photos.length} id={id} />
              </li>
            ))}
          </ol>
        </nav>
        <div className="min-w-0 max-w-[880px]">
          <Body key={step} />
        </div>
      </div>
    </div>
  )
}

function StepLink({ n, label, current, state, hasNote, photos, id }: { n: number; label: string; current: boolean; state: StepState; hasNote: boolean; photos: number; id: string }) {
  const sub = current
    ? 'You are here'
    : hasNote
      ? 'Note from the admin'
      : state === 'done'
        ? 'Done'
        : state === 'missing'
          ? n === 4
            ? `${photos} of 5 photos`
            : 'Needs work'
          : null
  return (
    <Link
      to={`/host/listings/${id}/edit/${n}`}
      aria-current={current ? 'step' : undefined}
      className={cn('flex min-h-14 items-center gap-3 rounded-md px-3 py-2 no-underline transition-colors hover:bg-stone/70', current && 'bg-stone')}
    >
      <span className="flex w-6 shrink-0 justify-center">
        {state === 'done' && !current ? (
          <Icon name="check" size={20} className="text-success" />
        ) : (
          <span className={cn('font-display text-[22px] font-bold', state === 'missing' || hasNote ? 'text-warning' : current ? 'text-ink' : 'text-muted')}>{n}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={cn('text-[15px]', current ? 'font-bold' : 'font-semibold', !current && state === 'todo' && 'text-ink-2')}>{label}</span>
        {sub ? <span className={cn('text-[13px]', state === 'missing' || hasNote ? 'font-medium text-warning' : 'text-muted')}>{sub}</span> : null}
      </span>
    </Link>
  )
}
