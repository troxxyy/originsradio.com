import EventsPageClient from './EventsPageClient'
import { buildEventList } from './events-list'
import { getPublicProjects } from '@/lib/public-content'
import { absoluteUrl, pageMetadata } from '@/lib/seo'
import JsonLd from '@/components/seo/JsonLd'

export const revalidate = 300
export const metadata = pageMetadata('Electronic Music Events & Ankara Event Archive', 'Find upcoming Origins Radio events and explore past club nights in Ankara and beyond by year, name or venue.', '/events')

export default async function EventsPage() {
  const events = buildEventList(await getPublicProjects())
  const entries = [...events.upcoming, ...events.archive.flatMap(group => group.entries)]
  return <>
    <JsonLd data={{
      '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'OriginsRadio Events', url: absoluteUrl('/events'),
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: entries.map((entry, index) => ({
          '@type': 'ListItem', position: index + 1, name: entry.title, url: absoluteUrl(entry.href),
        })),
      },
    }} />
    <EventsPageClient events={events} />
  </>
}
