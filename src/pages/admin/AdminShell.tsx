import { AdminLayout } from '@/components/layout/Layouts'
import { useAdminOverview } from '@/api/admin'

/** Admin area frame. Shows queue counts in the side menu. */
export default function AdminShell() {
  const o = useAdminOverview()
  return <AdminLayout counts={{ listings: o.data?.listings.count, disputes: o.data?.disputes.count, flags: o.data?.flags.count }} />
}
