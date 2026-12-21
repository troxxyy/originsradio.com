import type { Metadata } from 'next'
import PageLayout from '@/components/layout/PageLayout'
import JsonLd from '@/components/seo/JsonLd'
import { getPublicArtists } from '@/lib/public-content'
import { breadcrumbs, pageMetadata } from '@/lib/seo'
import BookingForm from './BookingForm'
import styles from './booking.module.css'
import { istanbulDay } from './request'

const base = pageMetadata('Booking — DJ ve gece talebi',
  'Gecene sanatçı mı arıyorsun, Origins kadrosundan bir DJ mi istiyorsun? Şehir ve tarihi yaz, talebin doğrudan ekibe gelsin.', '/booking')
export const metadata: Metadata = { ...base, openGraph: { ...base.openGraph, locale: 'tr_TR' } }

type Search = Promise<Record<string, string | string[] | undefined>>

export default async function BookingPage({ searchParams }: { searchParams: Search }) {
  const [params, artists] = await Promise.all([searchParams, getPublicArtists().catch(() => [])])
  const read = (name: string) => (typeof params[name] === 'string' ? params[name] : '')
  const roster = artists.filter(({ slug }) => slug).map(({ slug, name, location }) => ({ slug, name, location }))
  const artist = roster.some(({ slug }) => slug === read('artist')) ? read('artist') : ''

  return (
    <PageLayout customBackground={styles.background}>
      <JsonLd data={breadcrumbs([{ name: 'Origins Radio', path: '/' }, { name: 'Booking', path: '/booking' }])} />
      <BookingForm
        key={read('lang') === 'en' ? 'en' : 'tr'}
        lang={read('lang') === 'en' ? 'en' : 'tr'}
        roster={roster}
        today={istanbulDay()}
        initial={{ kind: artist || read('type') === 'artist' ? 'artist' : 'night', artistSlug: artist, genre: read('genre').slice(0, 120) }}
      />
    </PageLayout>
  )
}
