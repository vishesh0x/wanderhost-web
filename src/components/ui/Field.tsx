import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from './Icon'

/**
 * Form fields from brand/Components and plan/States:
 * label above, hint under, error under with red border and aria-invalid.
 */

const control =
  'block w-full rounded-md border bg-white px-3.5 text-[16px] text-ink placeholder:text-muted/80 ' +
  'transition-[border-color,box-shadow] duration-150 ' +
  'hover:border-ink-2 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/15 ' +
  'disabled:bg-stone disabled:text-muted disabled:hover:border-line read-only:bg-stone/60'

function controlCls(invalid?: boolean) {
  return cn(control, invalid ? 'border-error focus:border-error focus:ring-error/15' : 'border-line')
}

interface FieldShellProps {
  label: ReactNode
  id: string
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  children: ReactNode
  className?: string
  /** Text at the right of the label, for example a live count. */
  aside?: ReactNode
  hideLabel?: boolean
}

export function FieldShell({ label, id, hint, error, optional, children, className, aside, hideLabel }: FieldShellProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className={cn('flex items-baseline justify-between gap-3', hideLabel && 'sr-only')}>
        <label htmlFor={id} className="text-[14px] font-semibold text-ink">
          {label}
          {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
        </label>
        {aside ? <span className="text-[13px] text-muted tabular">{aside}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-[13px] font-medium text-error">
          <Icon name="alert" size={15} className="mt-0.5" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, error?: ReactNode, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  prefix?: ReactNode
  suffix?: ReactNode
  aside?: ReactNode
  hideLabel?: boolean
  wrapperClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField(
  { label, hint, error, optional, prefix, suffix, aside, hideLabel, wrapperClassName, className, id: idProp, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <FieldShell label={label} id={id} hint={hint} error={error} optional={optional} aside={aside} hideLabel={hideLabel} className={wrapperClassName}>
      <div className="relative">
        {prefix ? <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[16px] text-muted">{prefix}</span> : null}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(controlCls(!!error), 'h-12', prefix ? 'pl-9' : '', suffix ? 'pr-12' : '', className)}
          {...rest}
        />
        {suffix ? <span className="absolute inset-y-0 right-1 flex items-center">{suffix}</span> : null}
      </div>
    </FieldShell>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  aside?: ReactNode
  wrapperClassName?: string
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaProps>(function TextArea(
  { label, hint, error, optional, aside, wrapperClassName, className, id: idProp, rows = 4, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <FieldShell label={label} id={id} hint={hint} error={error} optional={optional} aside={aside} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(controlCls(!!error), 'py-3 leading-relaxed resize-y min-h-24', className)}
        {...rest}
      />
    </FieldShell>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  optional?: boolean
  hideLabel?: boolean
  wrapperClassName?: string
}

export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField(
  { label, hint, error, optional, hideLabel, wrapperClassName, className, id: idProp, children, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <FieldShell label={label} id={id} hint={hint} error={error} optional={optional} hideLabel={hideLabel} className={wrapperClassName}>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(controlCls(!!error), 'h-12 appearance-none pr-10', className)}
          {...rest}
        >
          {children}
        </select>
        <Icon name="chevD" size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink" />
      </div>
    </FieldShell>
  )
})

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode
  description?: ReactNode
  error?: ReactNode
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, error, className, id: idProp, ...rest }, ref) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="group flex cursor-pointer items-start gap-3 py-1">
        <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
          <input
            ref={ref}
            id={id}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={cn(
              'peer size-5 cursor-pointer appearance-none rounded-[4px] border-[1.5px] bg-white transition-colors',
              'checked:border-ink checked:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
              'disabled:cursor-not-allowed disabled:bg-stone',
              error ? 'border-error' : 'border-line group-hover:border-ink',
            )}
            {...rest}
          />
          <Icon name="check" size={14} strokeWidth={2.6} className="pointer-events-none absolute text-white opacity-0 peer-checked:opacity-100" />
        </span>
        <span className="flex flex-col">
          <span className="text-[15px] text-ink">{label}</span>
          {description ? <span className="text-[13px] text-muted">{description}</span> : null}
        </span>
      </label>
      {error ? (
        <p id={`${id}-error`} className="ml-8 flex items-start gap-1.5 text-[13px] font-medium text-error">
          <Icon name="alert" size={15} className="mt-0.5" />
          {error}
        </p>
      ) : null}
    </div>
  )
})

/** On/off switch for settings. */
export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <label htmlFor={id} className="flex cursor-pointer flex-col">
        <span className="text-[15px] font-medium text-ink">{label}</span>
        {description ? <span className="text-[13px] text-muted">{description}</span> : null}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50',
          checked ? 'bg-ink' : 'bg-stone-deep',
        )}
      >
        <span className={cn('absolute top-1 left-1 size-5 rounded-full bg-white shadow-sm transition-transform duration-200', checked && 'translate-x-5')} />
      </button>
    </div>
  )
}

/** Big selectable card: payment method, property type, decision. */
export function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  description,
  icon,
  disabled,
}: {
  name: string
  value: string
  checked: boolean
  onChange: (v: string) => void
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex cursor-pointer items-center gap-3.5 rounded-md border bg-white px-4 py-3.5 transition-[border-color,box-shadow] duration-150',
        checked ? 'border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]' : 'border-line hover:border-ink-2',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input id={id} type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onChange(value)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] bg-white transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink',
          checked ? 'border-ink' : 'border-line',
        )}
      >
        <span className={cn('size-2.5 rounded-full bg-ink transition-transform duration-150', checked ? 'scale-100' : 'scale-0')} />
      </span>
      {icon}
      <span className="flex min-w-0 flex-col">
        <span className="text-[15px] font-semibold text-ink">{title}</span>
        {description ? <span className="text-[13px] text-muted">{description}</span> : null}
      </span>
    </label>
  )
}

/** Plus and minus counter. Stops at min and max. */
export function Stepper({
  label,
  description,
  value,
  onChange,
  min = 0,
  max = 99,
  maxNote,
}: {
  label: ReactNode
  description?: ReactNode
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  maxNote?: ReactNode
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="flex flex-col" id={id}>
        <span className="text-[15px] font-semibold text-ink">{label}</span>
        {description ? <span className="text-[13px] text-muted">{description}</span> : null}
        {maxNote && value >= max ? <span className="text-[13px] font-medium text-warning">{maxNote}</span> : null}
      </div>
      <div className="flex items-center gap-3" role="group" aria-labelledby={id}>
        <button
          type="button"
          aria-label="Less"
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex size-9 items-center justify-center rounded-full border border-line text-ink transition-colors hover:border-ink disabled:border-hairline disabled:text-line"
        >
          <Icon name="minus" size={16} />
        </button>
        <span className="w-6 text-center text-[16px] font-semibold tabular" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          aria-label="More"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex size-9 items-center justify-center rounded-full border border-line text-ink transition-colors hover:border-ink disabled:border-hairline disabled:text-line"
        >
          <Icon name="plus" size={16} />
        </button>
      </div>
    </div>
  )
}
