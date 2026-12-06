import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { isApiError } from '@/api/client'
import { usePatchListing, type ListingDetail } from '@/api/host'
import { STEPS, type Errors } from '@/api/hostRules'
import { Banner, Button, Icon, useToast } from '@/components/ui'
import { cn } from '@/lib/cn'

/* ------------------------------------------------------------------ */
/* Editor context: the listing, the autosave state and the save call.  */
/* ------------------------------------------------------------------ */

export type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error' }

interface SaveArgs {
  step: number
  data: Record<string, unknown>
  strict?: boolean
  advance?: boolean
}

interface EditorApi {
  id: string
  detail: ListingDetail
  state: SaveState
  /** Save a step. Rejects with ApiError. */
  save: (a: SaveArgs) => Promise<ListingDetail>
  /** The review fields (steps 1 to 4) are read-only while an admin checks the listing. */
  locked: (step: number) => boolean
  /** Try the last failed save again. */
  retry: () => void
}

const Ctx = createContext<EditorApi | null>(null)

export function useEditor() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useEditor needs EditorProvider')
  return c
}

export function EditorProvider({ id, detail, children }: { id: string; detail: ListingDetail; children: ReactNode }) {
  const patch = usePatchListing(id)
  const [state, setState] = useState<SaveState>({ kind: 'idle' })
  const inflight = useRef(0)
  const failed = useRef<SaveArgs | null>(null)

  const save = useCallback(
    async (a: SaveArgs) => {
      inflight.current++
      setState({ kind: 'saving' })
      try {
        const r = await patch.mutateAsync(a)
        failed.current = null
        inflight.current--
        if (inflight.current === 0) setState({ kind: 'saved', at: new Date() })
        return r
      } catch (e) {
        inflight.current--
        // A 422 from Next is a form problem, not a save problem.
        if (isApiError(e, 'VALIDATION')) {
          if (inflight.current === 0) setState({ kind: 'idle' })
        } else {
          failed.current = a
          setState({ kind: 'error' })
        }
        throw e
      }
    },
    [patch],
  )

  const status = detail.stay.status
  const locked = useCallback((step: number) => status === 'REJECTED' || status === 'SUSPENDED' || (status === 'PENDING_REVIEW' && step <= 4), [status])
  const retry = useCallback(() => {
    if (failed.current) save(failed.current).catch(() => undefined)
  }, [save])

  return <Ctx.Provider value={{ id, detail, state, save, locked, retry }}>{children}</Ctx.Provider>
}

/** "Saving…", "Saved 10:42", "Not saved. Try again". */
export function SaveStateText({ className }: { className?: string }) {
  const { state, retry } = useEditor()
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-2 text-[14px] font-medium', className)}>
      {state.kind === 'saving' ? (
        <span className="text-ink-2">Saving…</span>
      ) : state.kind === 'saved' ? (
        <span className="inline-flex items-center gap-1.5 text-success">
          <Icon name="check" size={16} />
          Saved {String(state.at.getHours()).padStart(2, '0')}:{String(state.at.getMinutes()).padStart(2, '0')}
        </span>
      ) : state.kind === 'error' ? (
        <span className="inline-flex items-center gap-2 text-error">
          Not saved.
          <button type="button" onClick={retry} className="font-semibold underline underline-offset-4">
            Try again
          </button>
        </span>
      ) : (
        <span className="text-muted">We save each step for you.</span>
      )}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Step form: local values, autosave after a pause, save on leave.     */
/* ------------------------------------------------------------------ */

export function useStepForm<T extends Record<string, unknown>>(step: number, initial: T) {
  const ed = useEditor()
  const navigate = useNavigate()
  const toast = useToast()
  const [values, setValues] = useState<T>(initial)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const latest = useRef(values)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const readOnly = ed.locked(step)
  const saveRef = useRef(ed.save)
  saveRef.current = ed.save

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    if (!dirty.current) return Promise.resolve()
    dirty.current = false
    return saveRef.current({ step, data: latest.current }).then(
      () => undefined,
      () => undefined,
    )
  }, [step])

  const set = useCallback(
    (patch: Partial<T>) => {
      const next = { ...latest.current, ...patch }
      latest.current = next
      setValues(next)
      dirty.current = true
      setErrors((e) => {
        const n = { ...e }
        for (const k of Object.keys(patch)) delete n[k]
        return n
      })
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 900)
    },
    [flush],
  )

  // Leave the step: save what the host typed.
  useEffect(() => () => void flush(), [flush])

  const goTo = (n: number) => navigate(`/host/listings/${ed.id}/edit/${n}`)

  async function next() {
    if (readOnly) return goTo(step + 1)
    clearTimeout(timer.current)
    setBusy(true)
    try {
      await ed.save({ step, data: latest.current, strict: true, advance: true })
      dirty.current = false
      goTo(step + 1)
    } catch (e) {
      if (isApiError(e, 'VALIDATION')) {
        setErrors(e.fieldErrors)
        requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"]')?.focus())
      } else if (isApiError(e, 'LISTING_LOCKED')) {
        toast.error(e.problem.detail ?? e.message)
      } else toast.error('We could not save this step. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function back() {
    await flush()
    goTo(step - 1)
  }

  return { values, set, errors, setErrors, busy, next, back, readOnly, flush }
}

/* ------------------------------------------------------------------ */
/* Step frame: title, admin notes, read-only note, back and next        */
/* ------------------------------------------------------------------ */

export function StepFrame({
  step,
  intro,
  children,
  onNext,
  onBack,
  busy,
  nextLabel,
  aside,
  title,
}: {
  step: number
  intro?: ReactNode
  children: ReactNode
  onNext: () => void
  onBack?: () => void
  busy?: boolean
  nextLabel?: string
  aside?: ReactNode
  title?: string
}) {
  const ed = useEditor()
  const meta = STEPS[step - 1]
  const notes = ed.detail.adminNotes.filter((n) => n.step === step)
  const readOnly = ed.locked(step)
  const prev = STEPS[step - 2]
  const nextStep = STEPS[step]
  const status = ed.detail.stay.status
  const lockText =
    status === 'PENDING_REVIEW'
      ? 'An admin is checking this listing. You can still edit price and calendar.'
      : 'This listing is closed for edits. Contact support to change it.'

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onNext()
      }}
      className="flex flex-col gap-8"
    >
      <header className="border-b border-hairline pb-6">
        <h2 className="text-title-1 outline-none" id="step-title" tabIndex={-1}>
          {title ?? meta.label}
        </h2>
        {intro ? <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">{intro}</p> : null}
      </header>
      {notes.map((n) => (
        <Banner key={n.text} tone="warning" title="Note from the admin:">
          {n.text}
        </Banner>
      ))}
      {readOnly ? (
        <Banner tone="info" live>
          {lockText}
        </Banner>
      ) : null}
      <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-8 border-0 p-0">
        <legend className="sr-only">{meta.label}</legend>
        {children}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-6">
        {prev && onBack ? (
          <Button variant="secondary" size="lg" icon="chevL" onClick={onBack} disabled={busy}>
            Back to {prev.label.toLowerCase()}
          </Button>
        ) : (
          <span />
        )}
        {aside}
        {nextStep ? (
          <Button type="submit" size="lg" loading={busy} loadingText="Saving" iconRight="chevR">
            {nextLabel ?? `Next: ${nextStep.label.toLowerCase()}`}
          </Button>
        ) : null}
      </div>
    </form>
  )
}

