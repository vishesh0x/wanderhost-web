import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/cn'
import { Icon, type IconName } from './Icon'
import { Spinner } from './Spinner'

/**
 * Buttons from brand/Components. Radius 6 px. One primary button on each screen.
 * - primary: ink fill, white text
 * - secondary: white with a line border
 * - ghost: text only, for low actions in rows
 * - link: underlined text button
 * - danger: for destructive confirms
 * - onInk: white button on the ink side menu or footer
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link' | 'danger' | 'onInk'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'relative inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none ' +
  'transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-out ' +
  'active:translate-y-px disabled:cursor-not-allowed disabled:active:translate-y-0'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white rounded-md hover:bg-ink-hover disabled:bg-stone-deep disabled:text-muted',
  secondary: 'bg-white text-ink rounded-md border border-line hover:border-ink hover:bg-stone/40 disabled:text-muted disabled:border-hairline disabled:bg-white',
  ghost: 'text-ink rounded-md hover:bg-stone disabled:text-muted',
  link: 'text-ink underline underline-offset-[5px] decoration-1 hover:decoration-2 rounded-sm px-0! min-h-0! h-auto! disabled:text-muted',
  danger: 'bg-error text-white rounded-md hover:bg-[#8a1e17] disabled:bg-stone-deep disabled:text-muted',
  onInk: 'bg-white text-ink rounded-md hover:bg-stone',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 text-[14px]',
  md: 'min-h-11 px-4 text-[15px]',
  lg: 'min-h-13 px-6 text-[16px]',
}

interface CommonProps {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  iconRight?: IconName
  loading?: boolean
  /** Text while loading. Keeps the button width close to the same. */
  loadingText?: string
  block?: boolean
  children?: ReactNode
  className?: string
}

export type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement>

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon, iconRight, loading, loadingText, block, children, className, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Spinner size={16} /> : icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      {loading && loadingText ? loadingText : children}
      {iconRight && !loading ? <Icon name={iconRight} size={size === 'sm' ? 16 : 18} /> : null}
    </button>
  )
})

type ButtonLinkProps = CommonProps & LinkProps

export function ButtonLink({ variant = 'primary', size = 'md', icon, iconRight, block, children, className, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(base, 'no-underline', variants[variant], sizes[size], block && 'w-full', className)} {...rest}>
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={size === 'sm' ? 16 : 18} /> : null}
    </Link>
  )
}

/** Square icon-only button. Needs a label for screen readers. */
export function IconButton({ icon, label, size = 40, className, ...rest }: { icon: IconName; label: string; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex items-center justify-center rounded-md text-ink transition-colors hover:bg-stone disabled:text-muted disabled:hover:bg-transparent', className)}
      style={{ width: size, height: size }}
      {...rest}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} />
    </button>
  )
}

/** Inline text link styled like brand links. */
export function TextLink({ className, ...rest }: LinkProps) {
  return <Link className={cn('font-semibold text-ink underline underline-offset-[5px] decoration-1 hover:decoration-2', className)} {...rest} />
}
