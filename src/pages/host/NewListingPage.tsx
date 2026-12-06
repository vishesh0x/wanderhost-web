import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { useCreateListing } from '@/api/host'
import { Banner, Button, Spinner } from '@/components/ui'

/** Makes the draft with POST, then opens step 1. The back button skips this page. */
export default function NewListingPage() {
  const navigate = useNavigate()
  const create = useCreateListing()
  const started = useRef(false)

  const run = () =>
    create.mutate(undefined, { onSuccess: (r) => navigate(`/host/listings/${r.id}/edit/1`, { replace: true }) })

  useEffect(() => {
    if (started.current) return
    started.current = true
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (create.isError)
    return (
      <div className="max-w-xl py-10">
        <Banner tone="error" live action={<Button onClick={run}>Try again</Button>}>
          We could not make your draft. Check your connection and try again.
        </Banner>
      </div>
    )
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-ink-2">
      <Spinner size={28} label="Making your draft" />
      <p>Making your draft…</p>
    </div>
  )
}
