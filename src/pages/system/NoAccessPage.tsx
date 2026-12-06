import { Link, useNavigate } from 'react-router'
import { useAuth } from '@/auth/AuthContext'
import { Button } from '@/components/ui'
import { SystemPage } from './SystemPage'

/** 403: show no data of the resource. */
export default function NoAccessPage({ title = 'This page is not yours', text, backTo, backLabel }: { title?: string; text?: string; backTo?: string; backLabel?: string }) {
  const { logout, user } = useAuth()
  const nav = useNavigate()
  const isHost = user?.roles.includes('HOST')
  const to = backTo ?? (isHost ? '/host/listings' : '/trips')
  const label = backLabel ?? (isHost ? 'Go to my listings' : 'Go to my trips')
  return (
    <SystemPage
      code="403"
      title={title}
      actions={
        <>
          <Link to={to} className="inline-flex min-h-11 items-center rounded-md bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-hover">
            {label}
          </Link>
          <Button
            variant="secondary"
            onClick={async () => {
              await logout()
              nav(`/login?returnTo=${encodeURIComponent(location.pathname)}`)
            }}
          >
            Log in as someone else
          </Button>
        </>
      }
    >
      {text ?? 'This belongs to another account. You do not have access.'}
    </SystemPage>
  )
}
