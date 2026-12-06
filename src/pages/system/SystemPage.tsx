import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '@/components/ui'

/** Shared frame for 403, 404, 500 and offline. */
export function SystemPage({ code, icon, title, children, actions }: { code?: string; icon?: IconName; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <section className="mx-auto flex min-h-[60vh] max-w-[1280px] flex-col justify-center px-4 py-16 sm:px-8">
      <div className="max-w-2xl">
        {code ? (
          <p className="text-number text-[clamp(5rem,14vw,10rem)] leading-[0.85] text-stone-deep" aria-hidden="true">
            {code}
          </p>
        ) : icon ? (
          <Icon name={icon} size={44} className="mb-4 text-ink-2" />
        ) : null}
        <h1 className="mt-4 text-title-1 text-balance">{title}</h1>
        <div className="mt-4 max-w-xl text-[17px] text-ink-2">{children}</div>
        <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
      </div>
    </section>
  )
}

export function HomeLink({ label = 'Go to the home page' }: { label?: string }) {
  return (
    <Link to="/" className="inline-flex min-h-11 items-center rounded-md bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-hover">
      {label}
    </Link>
  )
}
