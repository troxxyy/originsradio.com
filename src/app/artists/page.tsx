import ArtistsPageClient from './ArtistsPageClient'
import { getPublicArtists } from '@/lib/public-content'
import { pageMetadata, absoluteUrl } from '@/lib/seo'
import JsonLd from '@/components/seo/JsonLd'
import { artistPath, buildRoster, filterRoster, readRosterFilters } from './roster'

export const revalidate = 300
export const metadata = pageMetadata('DJs, Artists & Booking in Ankara', 'Explore the OriginsRadio DJ roster, resident artists and guest selectors. Browse techno, house and electronic music artists and send a DJ booking enquiry.', '/artists')

export default async function ArtistsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [artists, params] = await Promise.all([getPublicArtists(), searchParams])
  const roster = buildRoster(artists)
  const filters = readRosterFilters(roster.genres, params)
  const visibleArtists = filterRoster(roster.entries, filters)
  return <>
    <JsonLd data={{
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'OriginsRadio Artists', url: absoluteUrl('/artists'), inLanguage: filters.lang,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: visibleArtists.map((artist, index) => ({
          '@type': 'ListItem', position: index + 1, name: artist.name, url: absoluteUrl(artistPath(artist.slug)),
        })),
      },
    }} />
    <ArtistsPageClient roster={roster} />
  </>
}
