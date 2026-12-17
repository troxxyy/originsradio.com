import { createHash } from 'node:crypto'
import { z } from 'zod'
import { addDays, cityNames, GUIDE_DAYS, istanbulDay, listedTimes, nameKey, searchKey, type Guide, type Night } from './guide'

const API = 'https://turne-atlasi.vercel.app/api/v1/events'
const PAGE_SIZE = 25
const MAX_PAGES = 6
const SOURCES = new Map([
  ['bugece.co', 'Bugece'], ['biletinial.com', 'Biletinial'], ['ist2do.com', 'ist2do'],
  ['eventbook.ro', 'Eventbook'], ['khidi.ge', 'KHIDI'], ['drugstorebeograd.com', 'Drugstore'],
  ['bilet.bg', 'Bilet.bg'],
])

const text = z.string().trim().min(1).max(400)
const listing = z.object({
  city: text, venue: text, title: text, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeZone: z.string().min(1).max(64),
  localStart: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable(),
  artists: z.array(text).max(100), genres: z.array(text).max(40),
  sourceUrl: z.string().url().max(2048),
})
const page = z.object({
  meta: z.object({
    publishedAt: z.string().datetime({ offset: true }),
    sourceUpdatedAt: z.string().datetime({ offset: true }).nullable(),
    stale: z.boolean(),
  }),
  total: z.number().int().nonnegative(),
  offset: z.number().int().nonnegative(),
  limit: z.literal(PAGE_SIZE),
  nextOffset: z.number().int().positive().nullable(),
  items: z.array(z.unknown()).max(PAGE_SIZE),
})

function readNight(input: unknown, first: string, last: string): Night | null {
  const parsed = listing.safeParse(input)
  if (!parsed.success) return null
  const { sourceUrl, localStart, ...item } = parsed.data
  if (item.date < first || item.date > last || !Number.isFinite(Date.parse(item.date)) || addDays(item.date, 0) !== item.date) return null
  try {
    new Intl.DateTimeFormat('en', { timeZone: item.timeZone })
  } catch {
    return null
  }
  const url = new URL(sourceUrl)
  const host = url.hostname.replace(/^www\./, '')
  const label = SOURCES.get(host)
  if (url.protocol !== 'https:' || !label || url.port || url.username || url.password) return null
  // Drugstore posts its full programme on the venue homepage.
  if (url.pathname === '/' && host !== 'drugstorebeograd.com') return null

  // Require agreement on venue, announced date, title and the billed names.
  // Different providers can still disagree about the time. Preserve both.
  const identity = [item.date, item.timeZone, searchKey(item.city), nameKey(item.venue),
    nameKey(item.title), item.artists.map(nameKey).sort()]
  const id = createHash('sha256').update(JSON.stringify(identity)).digest('hex').slice(0, 20)
  const { city, venue, title, date, timeZone, artists, genres } = item
  return { city, venue, title, date, timeZone, artists, genres, id, sources: [{ url: url.href, label, start: localStart }] }
}

function mergeListings(items: unknown[], first: string, last: string) {
  const parsed: Night[] = []
  const firstUrl = new Map<string, string>()
  const ambiguous = new Set<string>()
  let skipped = false
  for (const item of items) {
    const night = readNight(item, first, last)
    if (!night || !searchKey(night.city)) {
      skipped = true
      continue
    }
    const source = night.sources[0]
    const key = night.id + source.label
    if (firstUrl.has(key) && firstUrl.get(key) !== source.url) ambiguous.add(night.id)
    else firstUrl.set(key, source.url)
    parsed.push(night)
  }
  // A publisher can list two separate performances with the same billing.
  // In that case don't assign other sources to either one by response order.
  const byId = new Map<string, Night>()
  const names = cityNames(parsed.map(n => n.city))
  for (const night of parsed) {
    night.city = names.get(searchKey(night.city)) ?? night.city
    const source = night.sources[0]
    if (ambiguous.has(night.id)) {
      night.id = createHash('sha256').update(night.id + source.url).digest('hex').slice(0, 20)
    }
    const current = byId.get(night.id)
    if (!current) {
      byId.set(night.id, night)
      continue
    }
    if (!current.sources.some(s => s.url === source.url && s.start === source.start)) current.sources.push(source)
    current.genres = Array.from(new Set([...current.genres, ...night.genres]))
  }
  const nights = Array.from(byId.values()).sort((a, b) =>
    a.date.localeCompare(b.date) || a.city.localeCompare(b.city, 'tr') ||
    (listedTimes(a)[0] ?? '24:00').localeCompare(listedTimes(b)[0] ?? '24:00') ||
    a.venue.localeCompare(b.venue, 'tr') || a.title.localeCompare(b.title, 'tr'))
  return { nights, skipped }
}

// Only the two-week public listing window goes upstream. City selection,
// searches and any listener preferences stay out of the API and its cache key.
export async function loadGuide(now = new Date(), request = fetch): Promise<Guide> {
  const today = istanbulDay(now)
  const last = addDays(today, GUIDE_DAYS - 1)
  const signal = AbortSignal.timeout(5500)
  const readPage = async (offset: number) => {
    const query = new URLSearchParams({ from: today, to: last, limit: String(PAGE_SIZE), offset: String(offset) })
    const response = await request(API + '?' + query, { signal, redirect: 'error', next: { revalidate: 900 } })
    if (!response.ok) throw new Error('Guide provider unavailable')
    const result = page.parse(await response.json())
    if (result.offset !== offset) throw new Error('Unexpected page offset')
    return result
  }

  const first = await readPage(0).catch(() => null)
  if (!first) return { today, status: 'unavailable', updatedAt: null, stale: true, nights: [] }
  const count = Math.min(MAX_PAGES, Math.ceil(first.total / PAGE_SIZE))
  const rest = await Promise.allSettled(Array.from({ length: Math.max(0, count - 1) }, (_, i) => readPage((i + 1) * PAGE_SIZE)))
  const items = [...first.items]
  for (const result of rest) {
    if (result.status === 'fulfilled' && result.value.meta.publishedAt === first.meta.publishedAt && result.value.total === first.total) {
      items.push(...result.value.items)
    }
  }
  const { nights, skipped } = mergeListings(items, today, last)
  const updatedAt = first.meta.sourceUpdatedAt
  return {
    today, nights, updatedAt,
    stale: first.meta.stale || !updatedAt || now.getTime() - Date.parse(updatedAt) > 36 * 3600_000,
    status: skipped || items.length !== first.total ? 'partial' : 'ready',
  }
}
