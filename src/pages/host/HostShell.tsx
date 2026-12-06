import { HostLayout } from '@/components/layout/Layouts'
import { useHostCounts } from '@/api/host'

/** Host area frame. Shows the open request count in the side menu. */
export default function HostShell() {
  const counts = useHostCounts()
  return <HostLayout requests={counts.data?.requests} />
}
