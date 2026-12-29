import type { PublicArtist } from '@/lib/public-content'

export type RosterArtist = Pick<PublicArtist, 'id' | 'name' | 'slug' | 'photo_url' | 'location' | 'featured'> & {
  genre: string[]
  search: string
}

export type RosterFilters = {
  genre: string | null
  resident: boolean
  lang: 'en' | 'tr'
}

type Param = string | string[] | null

// Public addresses are assigned by the artist catalogue. A display name can
// differ from the slug and two names can fold to the same search text.
export function artistPath(slug: string) {
  if (!slug?.trim() || slug === '.' || slug === '..' || /[/\\]/.test(slug)) return null
  return '/artists/' + encodeURIComponent(slug)
}

// Former roster members retain their catalogue records and historical set links.
// Keep their slugs out of the artist directory and related-artist suggestions.
const hiddenRosterSlugs = new Set(['deniz'])

function isRosterVisible(slug: string) {
  return !!artistPath(slug) && !hiddenRosterSlugs.has(slug)
}

function searchKey(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i').replace(/ø/g, 'o').replace(/\s+/g, ' ').trim()
}

function genreKey(text: string) {
  return text.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase()
}

// Only send fields that the roster actually uses. Keep spelling from the
// catalogue while counting each genre once per artist, even with duplicate tags.
export function buildRoster(artists: PublicArtist[]) {
  const entries: RosterArtist[] = []
  const tags = new Map<string, { name: string; count: number }>()
  for (const artist of artists) {
    if (!isRosterVisible(artist.slug)) continue
    const { id, name, slug, photo_url, location, featured } = artist
    const genre: string[] = []
    for (const label of artist.genre || []) {
      if (!label?.trim()) continue
      const key = genreKey(label)
      const tag = tags.get(key) ?? { name: label.trim(), count: 0 }
      if (genre.includes(tag.name)) continue
      genre.push(tag.name)
      tag.count++
      tags.set(key, tag)
    }
    entries.push({
      id, name, slug, photo_url, location, featured, genre,
      search: searchKey([name, location, ...genre, artist.bio].join(' ')),
    })
  }
  const genres = [...tags.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en'))
  return { entries, genres }
}

export type Roster = ReturnType<typeof buildRoster>

function first(value?: Param) {
  return (Array.isArray(value) ? value[0] : value) || ''
}

export function readRosterFilters(genres: Roster['genres'], params: { genre?: Param; resident?: Param; lang?: Param }) {
  const requested = genreKey(first(params.genre))
  const genre = genres.find(tag => genreKey(tag.name) === requested)?.name ?? null
  const lang: RosterFilters['lang'] = first(params.lang) === 'tr' ? 'tr' : 'en'
  return { genre, resident: first(params.resident) === '1', lang, unknownGenre: !!requested && !genre }
}

export function filterRoster(entries: RosterArtist[], filters: RosterFilters, search = '') {
  const terms = searchKey(search).split(' ').filter(Boolean)
  return entries.filter(artist =>
    (!filters.resident || artist.featured) &&
    (!filters.genre || artist.genre.includes(filters.genre)) &&
    terms.every(term => artist.search.includes(term)))
}

export function rosterHref(filters: RosterFilters, target: 'roster' | 'booking' | '' = 'roster') {
  const params = new URLSearchParams()
  if (filters.genre) params.set('genre', filters.genre)
  if (filters.resident) params.set('resident', '1')
  if (filters.lang === 'tr') params.set('lang', 'tr')
  return '/artists' + (params.size ? '?' + params.toString() : '') + (target ? '#' + target : '')
}

// Explain every recommendation with actual shared tags. Catalogue order
// breaks ties and artist IDs, never folded display names, identify profiles.
export function relatedArtists(artist: PublicArtist, artists: PublicArtist[]) {
  const tags = new Set((artist.genre || []).filter(Boolean).map(genreKey))
  if (!tags.size) return []
  return artists.flatMap(other => {
    if (other.id === artist.id || !isRosterVisible(other.slug)) return []
    const shared = new Map<string, string>()
    for (const tag of other.genre || []) {
      if (tag?.trim() && tags.has(genreKey(tag))) shared.set(genreKey(tag), tag.trim())
    }
    return shared.size ? [{ slug: other.slug, name: other.name, genres: [...shared.values()] }] : []
  }).sort((a, b) => b.genres.length - a.genres.length).slice(0, 3)
}
