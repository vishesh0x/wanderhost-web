import { Button } from '@/components/ui'
import { HomeLink, SystemPage } from './SystemPage'

export default function OfflinePage({ onRetry }: { onRetry?: () => void }) {
  return (
    <SystemPage
      icon="wifiOff"
      title="You are offline"
      actions={
        <>
          <Button icon="refresh" onClick={() => (onRetry ? onRetry() : location.reload())}>Try again</Button>
          <HomeLink />
        </>
      }
    >
      We cannot reach WanderHost. Check your Wi-Fi or mobile data. We keep what you typed and try again when you are back.
    </SystemPage>
  )
}
