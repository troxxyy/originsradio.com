import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import ArtistDetailClient from './ArtistDetailClient'
import { getPublicArtist, getPublicArtists } from '@/lib/public-content'
import { absoluteUrl, breadcrumbs, excerpt, pageMetadata } from '@/lib/seo'
import JsonLd from '@/components/seo/JsonLd'
import { artistPath, relatedArtists } from '../roster'

export const revalidate = 300
type Props = { params: Promise<{ artistSlug: string }> }

export async function generateStaticParams() {
  return (await getPublicArtists()).filter((artist) => artistPath(artist.slug)).map((artist) => ({ artistSlug: artist.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const artist = await getPublicArtist((await params).artistSlug)
  if (!artist || !artistPath(artist.slug)) return { title: 'Artist not found', robots: { index: false, follow: true } }
  const description = excerpt(artist.bio || `Discover ${artist.name}${artist.location ? ` from ${artist.location}` : ''} on OriginsRadio. Explore their profile, music and DJ booking enquiries.`)
  return pageMetadata(`${artist.name} — DJ Profile & Booking`, description, artistPath(artist.slug), artist.photo_url || '/opengraph-image')
}

export default async function ArtistDetailPage({ params }: Props) {
  const { artistSlug } = await params
  const artist = await getPublicArtist(artistSlug)
  if (!artist) notFound()
  const path = artistPath(artist.slug)
  if (!path) notFound()
  if (artist.slug !== artistSlug) permanentRedirect(path)
  const related = relatedArtists(artist, await getPublicArtists())
  const socialLinks = Object.values(artist.social_links || {}).filter((value): value is string => typeof value === 'string' && /^https?:\/\//.test(value))
  return <>
    <JsonLd data={[
      { '@context': 'https://schema.org', '@type': 'Person', name: artist.name, description: artist.bio || undefined, image: artist.photo_url ? absoluteUrl(artist.photo_url) : undefined, url: absoluteUrl(path), sameAs: socialLinks.length ? socialLinks : undefined, knowsAbout: artist.genre || undefined },
      breadcrumbs([{ name: 'Home', path: '/' }, { name: 'Artists', path: '/artists' }, { name: artist.name, path }]),
    ]} />
    <ArtistDetailClient key={artist.id} initialArtist={artist} related={related} />
  </>
}
