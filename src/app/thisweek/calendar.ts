import { listedTimes, type Language, type Night } from './guide'
import { listingSource } from './sources'

function utc(date: Date) {
  return date.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
}

function venueStart(night: Night, time: string) {
  const local = night.date + 'T' + time
  if (!/^\d{4}-\d{2}-\d{2}$/.test(night.date)) return null
  const wall = Date.parse(local + ':00Z')
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== local) return null
  if (!/^(?:UTC|GMT|[A-Za-z_]+(?:\/[\w+-]+)+)$/.test(night.timeZone)) return null

  let clock: Intl.DateTimeFormat
  try {
    clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: night.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
  } catch {
    return null
  }
  function localStamp(instant: number) {
    const p = Object.fromEntries(clock.formatToParts(instant).map(part => [part.type, Number(part.value)]))
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  }

  // Sample the offsets on both sides of a possible transition, including
  // half-hour shifts. A gap round-trips zero times, a repeated hour twice.
  const day = 86_400_000
  const offsets = new Set([wall - day, wall, wall + day].map(t => localStamp(t) - t))
  const matches = Array.from(offsets, offset => wall - offset).filter(t => localStamp(t) === wall)
  return matches.length === 1 ? utc(new Date(matches[0])) : null
}

function escapeText(value: string) {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, '\\n').replace(/\p{Cc}/gu, ' ')
}

// RFC 5545 §3.1 counts UTF-8 octets and includes the continuation space.
function fold(line: string) {
  let result = ''
  let bytes = 0
  for (const char of line) {
    const code = char.codePointAt(0)!
    const size = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += char
    bytes += size
  }
  return result
}

// One pass decides which nights have a single verified venue-clock start.
// The calendar file and the plan's same-start notes both read it.
function resolveStarts(nights: Night[]) {
  const unique = new Map<string, Night>()
  for (const night of nights) {
    const previous = unique.get(night.id)
    if (!previous) unique.set(night.id, night)
    else unique.set(night.id, {
      ...previous,
      date: previous.date === night.date && previous.timeZone === night.timeZone ? previous.date : '',
      sources: [...previous.sources, ...night.sources],
    })
  }

  return Array.from(unique.values(), night => {
    const { id, title, venue, city, sources } = night
    const times = listedTimes(night)
    const validTimes = sources.every(s => s.start === null || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.start))
    const start = validTimes && times.length === 1 && venueStart(night, times[0])
    // Link to a listing that actually supplied this time.
    const url = sources.map(s => s.start === times[0] && listingSource(s.url)?.url).find(Boolean)
    if (!start || !url || !id || !/^[\w-]+$/.test(id) || !title?.trim() || !venue?.trim() || !city?.trim()) {
      return { night, time: '', start: '', url: '' }
    }
    return { night, time: times[0], start, url }
  })
}

export function buildCalendar(nights: Night[], lang: Language, now = new Date()) {
  const included: string[] = []
  const skipped: string[] = []
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Origins Radio//This Week//EN']
  const stamp = Number.isFinite(now.getTime()) ? utc(now) : null

  for (const { night, time, start, url } of resolveStarts(nights)) {
    const { id, title, venue, city } = night
    if (!stamp || !start || !url) {
      skipped.push(id)
      continue
    }
    const note = lang === 'tr' ? 'Duyurulan yerel saat' : 'Announced local start'
    included.push(id)
    lines.push(
      'BEGIN:VEVENT', 'UID:' + id + '@originsradio.com', 'DTSTAMP:' + stamp, 'DTSTART:' + start,
      'SUMMARY:' + escapeText(title), 'LOCATION:' + escapeText(venue + ', ' + city),
      'DESCRIPTION:' + escapeText(note + ' ' + time + ' (' + night.timeZone + ')'),
      'URL:' + url, 'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  const text = included.length ? lines.map(fold).join('\r\n') + '\r\n' : ''
  return { text, included, skipped }
}

const placeKey = (night: Night) => [night.city, night.venue].map(v => v.trim().toLocaleLowerCase('tr').replace(/\s+/g, ' ')).join('\n')

// The plan's on-screen check: which nights the calendar file would hold, and
// for each of them how many other venues announce the same UTC instant, even
// when their wall clocks differ. It resolves starts once and builds no file
// text; buildCalendar does that only on download. Two ids at one venue and
// instant may be one event listed twice, so they never count against each
// other. Nights without a single verified start are left out, not guessed.
export function checkPlan(nights: Night[]) {
  const included: string[] = []
  const skipped: string[] = []
  const byStart = new Map<string, { ids: string[]; places: Set<string> }>()
  for (const { night, start } of resolveStarts(nights)) {
    if (!start) {
      skipped.push(night.id)
      continue
    }
    included.push(night.id)
    const group = byStart.get(start) ?? { ids: [], places: new Set<string>() }
    group.ids.push(night.id)
    group.places.add(placeKey(night))
    byStart.set(start, group)
  }
  const shared = new Map<string, number>()
  for (const { ids, places } of byStart.values()) {
    if (places.size > 1) for (const id of ids) shared.set(id, places.size - 1)
  }
  return { included, skipped, shared }
}
