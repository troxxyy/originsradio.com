export const GUIDE_DAYS = 14
export const GUIDE_ZONE = 'Europe/Istanbul'
export type Language = 'tr' | 'en'

export type ListingSource = {
  url: string
  label: string
  start: string | null
}

export type Night = {
  id: string
  city: string
  venue: string
  date: string
  timeZone: string
  title: string
  artists: string[]
  genres: string[]
  sources: ListingSource[]
}

export type Guide = {
  today: string
  nights: Night[]
  updatedAt: string | null
  status: 'ready' | 'partial' | 'unavailable'
  stale: boolean
}

// The selected day follows Istanbul's calendar. Venue times stay on the
// announced local date, even when the visitor is in a different time zone.
export function istanbulDay(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: GUIDE_ZONE }).format(now)
}

export function addDays(day: string, amount: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

export function formatDay(day: string, lang: Language, options: Intl.DateTimeFormatOptions) {
  const label = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'tr-TR', { ...options, timeZone: 'UTC' })
    .format(new Date(day + 'T00:00:00Z'))
  // ICU versions disagree on the short British English month (Sep / Sept).
  return lang === 'en' && options.month === 'short' ? label.replace(/\bSept\b/, 'Sep') : label
}

export function formatGuideUpdate(instant: string, lang: Language) {
  // Joining the two parts ourselves avoids "at" vs "," on WebKit hydration.
  const date = new Date(instant)
  const day = formatDay(istanbulDay(date), lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: GUIDE_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date)
  return day + ' · ' + clock
}

export function searchKey(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
    .replace(/ø/g, 'o').replace(/\s+/g, ' ').trim()
}

// A city must have the same identity in the data, filter and URL, even
// when a provider spells İstanbul without the dot on its capital İ.
const homeCities = ['Ankara', 'İstanbul', 'İzmir', 'Antalya']

export function cityNames(names: string[]) {
  const byKey = new Map<string, string>()
  for (const name of [...homeCities, ...names]) {
    const key = searchKey(name)
    if (key && !byKey.has(key)) byKey.set(key, name)
  }
  return byKey
}

export function matchesNight(night: Night, query: string) {
  if (!query.trim()) return true
  const text = searchKey([night.city, night.venue, night.title, ...night.artists, ...night.genres].join(' '))
  return searchKey(query).split(' ').every(word => text.includes(word))
}

// Search is deliberately forgiving. Grouping names across cities is stricter
// so that a missing accent or punctuation mark cannot join separate acts.
export function nameKey(text: string) {
  return text.trim().normalize('NFC').toLowerCase()
}

export function cityRoutes(nights: Night[]) {
  const names = new Map<string, { name: string; stops: Night[] }>()
  for (const night of nights) {
    for (const name of night.artists) {
      const key = nameKey(name)
      const entry = names.get(key) ?? { name, stops: [] }
      if (!entry.stops.includes(night)) entry.stops.push(night)
      names.set(key, entry)
    }
  }
  return Array.from(names.values()).filter(route => new Set(route.stops.map(stop => searchKey(stop.city))).size > 1)
}

export function listedTimes(night: Night) {
  return Array.from(new Set(night.sources.map(s => s.start).filter((v): v is string => !!v))).sort()
}

type Params = Pick<URLSearchParams, 'get'>

export function readFilters(params: Params, guide: Guide) {
  const lang: Language = params.get('lang') === 'en' ? 'en' : 'tr'
  const cityKey = searchKey(params.get('city') || '')
  const byKey = cityNames(guide.nights.map(n => n.city))
  const cities = Array.from(byKey.values())
  const city = byKey.get(cityKey) ?? ''
  const days = Array.from({ length: GUIDE_DAYS }, (_, i) => addDays(guide.today, i))
  const requested = params.get('date')
  const date = days.find(day => day === requested) ?? ''
  const secondWeek = date ? days.indexOf(date) >= 7 : params.get('week') === 'next'
  return {
    lang, cities, city, date, secondWeek, dates: secondWeek ? days.slice(7) : days.slice(0, 7),
    invalid: Boolean((requested && !date) || (cityKey && !city)),
  }
}

export type Filters = Pick<ReturnType<typeof readFilters>, 'city' | 'date' | 'lang' | 'secondWeek'>

export function guideUrl(filters: Filters) {
  const query = new URLSearchParams()
  if (filters.city) query.set('city', searchKey(filters.city))
  if (filters.date) query.set('date', filters.date)
  else if (filters.secondWeek) query.set('week', 'next')
  if (filters.lang === 'en') query.set('lang', 'en')
  return '/thisweek' + (query.size ? '?' + query : '')
}
