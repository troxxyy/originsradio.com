import type { Language, Night } from './guide'

type Artist = { slug: string | null; genre: (string | null)[] | null }

export const MAX_ARCHIVE_GENRES = 5
const MAX_LABEL = 80

// Same folding as the archive filter (/artists?genre=), so every link we
// build resolves to an existing filter there.
const genreKey = (label: string) => label.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase()

// Same rule as the archive: a profile counts only with a usable public path.
function listed(slug: string | null) {
  return !!slug?.trim() && slug !== '.' && slug !== '..' && !/[/\\]/.test(slug)
}

// Public genre tags of listed artists, once each, in their first catalogue
// spelling. Nothing else about an artist leaves the server.
export function archiveGenres(artists: readonly Artist[]): string[] {
  const tags = new Map<string, string>()
  for (const artist of artists) {
    if (!listed(artist.slug)) continue
    for (const label of artist.genre ?? []) {
      if (typeof label !== 'string' || !label.trim() || label.length > MAX_LABEL) continue
      const key = genreKey(label)
      if (!tags.has(key)) tags.set(key, label.trim())
    }
  }
  return [...tags.values()]
}

// The guide's own genre fields for the chosen nights, in plan order.
export function planGenres(nights: readonly Night[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const night of nights) {
    for (const label of night.genres) {
      if (!label?.trim() || seen.has(genreKey(label))) continue
      seen.add(genreKey(label))
      out.push(label)
    }
  }
  return out
}

// Exact tag overlap only. Archive spelling is used so the filter matches.
export function matchGenres(wanted: readonly string[], archive: unknown): string[] {
  if (!Array.isArray(archive)) return []
  const tags = new Map<string, string>()
  for (const label of archive) {
    if (typeof label === 'string' && label.trim() && label.length <= MAX_LABEL && !tags.has(genreKey(label))) {
      tags.set(genreKey(label), label.trim())
    }
  }
  const out: string[] = []
  for (const label of wanted) {
    const tag = tags.get(genreKey(label))
    if (tag && !out.includes(tag)) out.push(tag)
    if (out.length === MAX_ARCHIVE_GENRES) break
  }
  return out
}

// Mirrors the archive's rosterHref contract: genre, optional lang=tr, #roster.
export function archiveHref(genre: string, lang: Language) {
  const params = new URLSearchParams({ genre })
  if (lang === 'tr') params.set('lang', 'tr')
  return '/artists?' + params.toString() + '#roster'
}
