import { requireAdminPage } from '@/lib/admin-auth'
import AdminSessionControls from '@/components/admin/AdminSessionControls'
import AdminArtistsClient from './AdminArtistsClient'

export const dynamic = 'force-dynamic'

export default async function AdminArtistsPage() {
  const user = await requireAdminPage('/artistcontrolsecret/artists')
  return <><AdminSessionControls email={user.email} /><AdminArtistsClient /></>
}
