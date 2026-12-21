import type { Metadata } from 'next'
import ArtistControlGuard from '@/components/admin/ArtistControlGuard'

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ArtistControlGuard>{children}</ArtistControlGuard>
}
