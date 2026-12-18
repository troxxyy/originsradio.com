import { connection } from 'next/server'
import PageLayout from '@/components/layout/PageLayout'
import JsonLd from '@/components/seo/JsonLd'
import { absoluteUrl, breadcrumbs, pageMetadata } from '@/lib/seo'
import { loadGuide } from './atlas'
import CityGuide from './CityGuide'
import styles from './guide.module.css'

const title = 'This Week — Elektronik müzik ve gece rehberi'
const description = 'Ankara, İstanbul, İzmir ve çevre şehirlerdeki elektronik müzik gecelerini tarihe göre keşfet. Kadroları, mekânları ve kaynak duyuruları incele.'
const base = pageMetadata(title, description, '/thisweek')
export const metadata = { ...base, openGraph: { ...base.openGraph, locale: 'tr_TR' } }

export default async function ThisWeekPage() {
  // Choose today's date at request time. The public pages of listings are
  // cached separately so changing a city or language never varies that cache.
  await connection()
  const guide = await loadGuide()

  return (
    <PageLayout customBackground={styles.backdrop}>
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'CollectionPage', url: absoluteUrl('/thisweek'),
          name: title, description, inLanguage: ['tr', 'en'] },
        breadcrumbs([{ name: 'Origins Radio', path: '/' }, { name: 'This Week', path: '/thisweek' }]),
      ]} />
      <CityGuide guide={guide} />
    </PageLayout>
  )
}
