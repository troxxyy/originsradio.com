import { requireAdminPage } from '@/lib/admin-auth'
import AdminSessionControls from '@/components/admin/AdminSessionControls'
import AdminScheduleClient from './AdminScheduleClient'

export const dynamic = 'force-dynamic'

export default async function AdminSchedulePage() {
  const user = await requireAdminPage('/artistcontrolsecret/schedule')
  return <><AdminSessionControls email={user.email} /><AdminScheduleClient /></>
}
