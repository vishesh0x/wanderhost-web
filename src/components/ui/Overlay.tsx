import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from './Icon'
import { IconButton } from './Button'

/* ------------------------------------------------------------------ */
/* Modal: native <dialog> gives focus trap, Escape and the top layer.   */
/* On small screens it becomes a bottom sheet.                          */
/* ------------------------------------------------------------------ */

interface ModalProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** Short text under the title. */
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  /** Block close by backdrop and Escape, for example while a request runs. */
  locked?: boolean
  className?: string
  hideTitle?: boolean
}

const widths = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl', full: 'sm:max-w-none sm:h-[100dvh] sm:rounded-none' }

export function Modal({ open, onClose, title, description, children, footer, size = 'md', locked, className, hideTitle }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      document.documentElement.style.overflow = 'hidden'
    } else if (!open && d.open) {
      d.close()
    }
    return () => {
      if (!open) document.documentElement.style.overflow = ''
    }
  }, [open])

  useEffect(() => () => void (document.documentElement.style.overflow = ''), [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose()
      }}
      onClose={() => {
        document.documentElement.style.overflow = ''
      }}
      onClick={(e) => {
        if (e.target === ref.current && !locked) onClose()
      }}
      className={cn(
        'm-0 mt-auto w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-ink/45 backdrop:backdrop-blur-[2px]',
        'sm:m-auto sm:w-[calc(100%-2rem)]',
        widths[size],
        open && 'backdrop:animate-fade',
      )}
    >
      {open ? (
        <div className={cn('animate-scale-in flex max-h-[92dvh] flex-col rounded-t-xl bg-white shadow-[0_24px_64px_-12px_rgba(28,37,65,0.35)] sm:max-h-[88dvh] sm:rounded-md', size === 'full' && 'sm:h-full sm:max-h-none sm:rounded-none', className)}>
          <div className={cn('flex items-start justify-between gap-4 border-b border-hairline px-5 py-4 sm:px-7', hideTitle && 'sr-only')}>
            <div className="min-w-0">
              <h2 id={titleId} className="text-title-3">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-[14px] text-ink-2">
                  {description}
                </p>
              ) : null}
            </div>
            <IconButton icon="x" label="Close" onClick={onClose} disabled={locked} className="-mr-2 -mt-1" />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">{children}</div>
          {footer ? <div className="flex flex-col-reverse gap-3 border-t border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-7">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Popover: click to open, closes on outside click and Escape.          */
/* ------------------------------------------------------------------ */

export function Popover({
  trigger,
  children,
  align = 'left',
  className,
  open: openProp,
  onOpenChange,
  label,
  wrapperClassName,
  inline,
}: {
  trigger: (p: { open: boolean; toggle: () => void; id: string }) => ReactNode
  children: ReactNode | ((close: () => void) => ReactNode)
  align?: 'left' | 'right' | 'center'
  className?: string
  open?: boolean
  onOpenChange?: (v: boolean) => void
  label?: string
  /** Class for the outer box, for example a grid column span. */
  wrapperClassName?: string
  /** Show the panel in the page flow, under the trigger. Use inside a modal, where an absolute panel is cut off. */
  inline?: boolean
}) {
  const [inner, setInner] = useState(false)
  const open = openProp ?? inner
  const set = useCallback((v: boolean) => (onOpenChange ? onOpenChange(v) : setInner(v)), [onOpenChange])
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) set(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        set(false)
        ;(ref.current?.querySelector('[aria-expanded]') as HTMLElement | null)?.focus()
      }
    }
    // An inline panel changes the layout when it closes. Close on click (after
    // the target got its click), not on mousedown, so the click is not lost.
    const ev = inline ? 'click' : 'mousedown'
    document.addEventListener(ev, onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener(ev, onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, set, inline])

  const close = () => set(false)
  return (
    <div ref={ref} className={cn('relative', wrapperClassName)}>
      {trigger({ open, toggle: () => set(!open), id })}
      {open ? (
        <div
          id={id}
          role="dialog"
          aria-label={label}
          className={cn(
            inline
              ? 'animate-fade-up relative w-full border-t border-hairline bg-white p-2'
              : cn(
                  'animate-scale-in absolute z-40 mt-2 rounded-md border border-hairline bg-white p-2 shadow-[0_16px_40px_-8px_rgba(28,37,65,0.25)]',
                  align === 'right' ? 'right-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0',
                ),
            inline ? className?.replace(/\bw-\[[^\]]+\]/g, '') : className,
          )}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tabs: links or buttons with a marigold underline.                    */
/* ------------------------------------------------------------------ */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
}: {
  tabs: { value: T; label: ReactNode; count?: number }[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  return (
    <div role="tablist" aria-label={label} className={cn('flex gap-1 overflow-x-auto border-b border-hairline', className)}>
      {tabs.map((t, i) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            ref={(el) => void (refs.current[i] = el)}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
              const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
              refs.current[next]?.focus()
              onChange(tabs[next].value)
            }}
            className={cn(
              'relative -mb-px flex min-h-12 items-center gap-2 px-3 text-[15px] font-semibold whitespace-nowrap transition-colors',
              active ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {t.label}
            {t.count !== undefined ? <span className={cn('tabular text-[13px]', active ? 'text-ink-2' : 'text-muted')}>{t.count}</span> : null}
            <span aria-hidden="true" className={cn('absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-marigold transition-opacity', active ? 'opacity-100' : 'opacity-0')} />
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Toasts: success closes after 5 s, error stays until closed.          */
/* ------------------------------------------------------------------ */

type ToastTone = 'success' | 'error' | 'info'
interface ToastItem {
  id: number
  tone: ToastTone
  text: ReactNode
  action?: { label: string; onClick: () => void }
}

interface ToastApi {
  success: (text: ReactNode, action?: ToastItem['action']) => void
  error: (text: ReactNode, action?: ToastItem['action']) => void
  info: (text: ReactNode, action?: ToastItem['action']) => void
}

const ToastCtx = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)
  const remove = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (tone: ToastTone, text: ReactNode, action?: ToastItem['action']) => {
      const id = ++seq.current
      setItems((x) => [...x.slice(-3), { id, tone, text, action }])
      if (tone !== 'error') setTimeout(() => remove(id), 5000)
    },
    [remove],
  )
  const api = useRef<ToastApi>({
    success: (t, a) => push('success', t, a),
    error: (t, a) => push('error', t, a),
    info: (t, a) => push('info', t, a),
  })
  api.current = { success: (t, a) => push('success', t, a), error: (t, a) => push('error', t, a), info: (t, a) => push('info', t, a) }

  return (
    <ToastCtx.Provider value={api.current}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6">
        <div aria-live="polite" className="contents">
          {items.filter((t) => t.tone !== 'error').map((t) => <ToastView key={t.id} t={t} onClose={() => remove(t.id)} />)}
        </div>
        <div aria-live="assertive" className="contents">
          {items.filter((t) => t.tone === 'error').map((t) => <ToastView key={t.id} t={t} onClose={() => remove(t.id)} />)}
        </div>
      </div>
    </ToastCtx.Provider>
  )
}

function ToastView({ t, onClose }: { t: ToastItem; onClose: () => void }) {
  return (
    <div
      role={t.tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'animate-fade-up pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-md px-4 py-3.5 shadow-[0_16px_40px_-10px_rgba(28,37,65,0.45)]',
        t.tone === 'error' ? 'bg-error-tint text-error ring-1 ring-error/20' : 'bg-ink text-white',
      )}
    >
      <Icon name={t.tone === 'error' ? 'alert' : t.tone === 'success' ? 'check' : 'info'} size={18} className={cn('mt-0.5', t.tone === 'success' && 'text-marigold')} />
      <div className={cn('flex-1 text-[15px] leading-snug', t.tone === 'error' ? 'text-ink' : '')}>{t.text}</div>
      {t.action ? (
        <button
          type="button"
          onClick={() => {
            t.action!.onClick()
            onClose()
          }}
          className={cn('shrink-0 text-[14px] font-semibold underline underline-offset-4', t.tone === 'error' ? 'text-ink' : 'text-white')}
        >
          {t.action.label}
        </button>
      ) : null}
      <button type="button" onClick={onClose} aria-label="Close" className={cn('-mr-1 shrink-0 rounded p-0.5', t.tone === 'error' ? 'text-ink hover:bg-white/50' : 'text-side hover:text-white')}>
        <Icon name="x" size={16} />
      </button>
    </div>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastCtx)
  if (!ctx) throw new Error('useToast needs ToastProvider')
  return ctx
}
