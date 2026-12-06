import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button, Icon } from '@/components/ui'
import { HomeLink, SystemPage } from './SystemPage'

export default function ServerErrorPage({ refId, onRetry }: { refId?: string; onRetry?: () => void }) {
  const [sp] = useSearchParams()
  const id = refId ?? sp.get('ref') ?? 'ERR-7F3K-21Q'
  const [copied, setCopied] = useState(false)
  return (
    <SystemPage
      code="500"
      title="Something broke on our side"
      actions={
        <>
          <Button icon="refresh" onClick={() => (onRetry ? onRetry() : location.reload())}>
            Try again
          </Button>
          <HomeLink />
        </>
      }
    >
      <p>Try again. If it happens again, give support this code:</p>
      <p className="mt-3 flex items-center gap-3">
        <code className="rounded bg-stone px-3 py-1.5 font-mono text-[15px] text-ink">{id}</code>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-[14px] font-semibold underline underline-offset-4"
          onClick={() => {
            void navigator.clipboard?.writeText(id)
            setCopied(true)
          }}
        >
          <Icon name={copied ? 'check' : 'doc'} size={15} />
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </p>
    </SystemPage>
  )
}
