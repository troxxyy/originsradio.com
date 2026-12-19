import type { PublicProject } from '@/lib/public-content'
import { eventTimestamp, isUpcomingEvent } from '@/lib/event-dates'

export type EventEntry = {
  href: string
  title: string
  image: string | null
  date: string
  location: string
}

export type ArchiveGroup = { year: string | null; entries: EventEntry[] }
export type EventList = { upcoming: EventEntry[]; archive: ArchiveGroup[] }

// The detail route resolves the stored slug exactly. Never guess it from a title.
function detailPath(slug: string) {
  if (!slug?.trim() || slug !== slug.trim() || slug === '.' || slug === '..' || /[/\\?#%]/.test(slug)) return null
  return '/events/' + encodeURIComponent(slug)
}

function posterUrl(value: string) {
  if (!value || value.includes('\\')) return null
  if (/^\/(?!\/)/.test(value)) return value
  try {
    const url = new URL(value)
    // Match the image hosts configured in next.config.mjs. Unknown artwork
    // must not prevent the rest of a server-rendered archive from loading.
    const host = url.hostname
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (host === 'originsradio-media.sinacetin.workers.dev' || host.endsWith('.supabase.co'))) return url.href
  } catch { /* The title and event page are still available without artwork. */ }
  return null
}

// A slow image proxy can time out while the published poster is available.
// Only allow an original from our public event library, never arbitrary URLs.
export function canRetryPoster(src: string, status: number | undefined, saveData = false) {
  if (saveData || (status && (status < 500 || status >= 600))) return false
  const url = posterUrl(src)
  return !!url && url.startsWith('https://originsradio-media.sinacetin.workers.dev/images/ourwork/')
}

const yearInIstanbul = new Intl.DateTimeFormat('en-GB', { year: 'numeric', timeZone: 'Europe/Istanbul' })

// Resolve the dates on the server once. Legacy dates are often English text,
// and browser date parsers can disagree on their interpretation.
export function buildEventList(projects: PublicProject[], now = new Date()): EventList {
  const seen = new Set<string>()
  const announced: { entry: EventEntry; stamp: number | null }[] = []
  const past: typeof announced = []
  for (const project of projects) {
    const href = detailPath(project.slug)
    if (!href || !project.title?.trim() || seen.has(href)) continue
    seen.add(href)
    const date = project.date?.trim() || ''
    const entry = {
      href, title: project.title.trim(), image: posterUrl(project.image_url),
      date: date.replace(/,\s*/g, ', '),
      location: project.location?.trim().replace(/,\s*/g, ', ') || '',
    }
    const group = isUpcomingEvent(project, now) ? announced : past
    group.push({ entry, stamp: eventTimestamp(date) })
  }

  announced.sort((a, b) => (a.stamp ?? Infinity) - (b.stamp ?? Infinity))
  past.sort((a, b) => (b.stamp ?? -Infinity) - (a.stamp ?? -Infinity))
  const years = new Map<string | null, EventEntry[]>()
  for (const { entry, stamp } of past) {
    const year = stamp == null ? null : yearInIstanbul.format(stamp)
    if (!years.has(year)) years.set(year, [])
    years.get(year)!.push(entry)
  }
  return {
    upcoming: announced.map(row => row.entry),
    archive: Array.from(years, ([year, entries]) => ({ year, entries })),
  }
}

function key(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
    .replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

export function filterArchive(archive: ArchiveGroup[], search: string) {
  const words = key(search).split(' ').filter(Boolean)
  if (!words.length) return archive
  return archive.flatMap(group => {
    const entries = group.entries.filter(entry => {
      const text = key([entry.title, entry.location, entry.date].join(' '))
      return words.every(word => text.includes(word))
    })
    return entries.length ? [{ year: group.year, entries }] : []
  })
}
