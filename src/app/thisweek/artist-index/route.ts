import { getPublicArtists } from '@/lib/public-content'
import { archiveGenres } from '../origins-matches'

// Read at request time so builds never call the catalogue. getPublicArtists
// already keeps a five-minute server cache; the request itself is not read.
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return Response.json({ genres: archiveGenres(await getPublicArtists()) }, {
      headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=600' },
    })
  } catch {
    // An unavailable catalogue simply means no archive links in the guide.
    return Response.json({ genres: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
