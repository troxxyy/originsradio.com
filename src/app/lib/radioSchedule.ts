import { fromZonedTime } from 'date-fns-tz'

export type ContentType = 'set' | 'stream'

export interface RadioScheduleRow {
  id: string
  day_of_week: number // 0 = Monday ... 6 = Sunday
  start_time_local: string // 'HH:mm' or 'HH:mm:ss'
  duration_minutes: number
  content_type: ContentType
  set_id?: string | null
  stream_url?: string | null
  title: string
  timezone?: string | null // default: Europe/Istanbul
  is_active?: boolean | null
  week_start_date?: string | null // ISO date string (YYYY-MM-DD) representing Monday of the week
}

export interface ScheduleItem {
  id: string
  dayOfWeek: number
  startTimeLocal: string
  durationMinutes: number
  contentType: ContentType
  setId?: string | null
  streamUrl?: string | null
  title: string
  timezone: string
  weekStartDate?: string | null // YYYY-MM-DD (Monday) for weekly schedules
}

export interface CurrentSlot<TExtra = unknown> {
  item: ScheduleItem & TExtra
  startedAtUtc: Date
  secondsSinceStart: number
  endsAtUtc: Date
  /** A scheduled audio source exists. This does not track the listener’s playback state. */
  isLiveStream: boolean
}

export const RADIO_ZONE = 'Europe/Istanbul'

export function mapRowToItem(row: RadioScheduleRow): ScheduleItem {
  return {
    id: row.id,
    dayOfWeek: row.day_of_week,
    startTimeLocal: row.start_time_local,
    durationMinutes: row.duration_minutes,
    contentType: row.content_type,
    setId: row.set_id ?? null,
    streamUrl: row.stream_url ?? null,
    title: row.title,
    timezone: row.timezone || RADIO_ZONE,
    weekStartDate: row.week_start_date ?? null,
  }
}

export interface ProgrammeSlot<T extends ScheduleItem> {
  item: T
  startedAtUtc: Date
  endsAtUtc: Date
  isLiveStream: boolean
  /** Other listings at exactly the same instant, never a second automatic source. */
  simultaneous: T[]
}

function makeClock(timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
}

const istanbulClock = makeClock(RADIO_ZONE)

// Read the supplied zone directly. Reconstructing a Date in the listener's
// zone would skip valid Istanbul times during the listener's own DST change.
function localStamp(instant: Date, zone = RADIO_ZONE) {
  const clock = zone === RADIO_ZONE ? istanbulClock : makeClock(zone)
  const parts = Object.fromEntries(clock.formatToParts(instant).map(part => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`
}

export const radioDay = (instant: Date) => localStamp(instant).slice(0, 10)
export const radioClock = (instant: Date, seconds = false) => localStamp(instant).slice(11, seconds ? 19 : 16)

function shiftDay(day: string, delta: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

function parseStart(item: ScheduleItem, monday: string) {
  const anchor = new Date(`${monday}T00:00:00Z`)
  if (anchor.getUTCDay() !== 1 || anchor.toISOString().slice(0, 10) !== monday) return null
  const clock = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(item.startTimeLocal?.trim())
  if (!clock) return null
  const [, h, m, s = '0'] = clock
  if (+h > 23 || +m > 59 || +s > 59) return null
  const time = [h, m, s].map(n => n.padStart(2, '0')).join(':')
  const local = `${shiftDay(monday, item.dayOfWeek)}T${time}`
  const zone = item.timezone?.trim() || RADIO_ZONE
  const start = fromZonedTime(local, zone)
  if (!Number.isFinite(start.getTime())) return null
  // Reject spring-forward gaps instead of moving a show to a different hour.
  if (localStamp(start, zone) !== local) return null
  return start
}

function hasAudio(item: ScheduleItem & { set?: { audio_url?: string | null } | null }) {
  return Boolean(item.streamUrl?.trim() || item.set?.audio_url?.trim())
}

// Resolve once per schedule/week. Multiple consumers can advance their clocks
// without parsing every timezone again or making a request for each tick.
export function buildRadioWeek<T extends ScheduleItem>(items: readonly T[], monday: string) {
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: shiftDay(monday, index), slots: [] as ProgrammeSlot<T>[],
  }))
  const weekStart = fromZonedTime(`${monday}T00:00:00`, RADIO_ZONE)
  const weekEnd = fromZonedTime(`${shiftDay(monday, 7)}T00:00:00`, RADIO_ZONE)
  const candidates: ProgrammeSlot<T>[] = []
  for (const item of items) {
    if (!Number.isInteger(item.dayOfWeek) || item.dayOfWeek < 0 || item.dayOfWeek > 6 ||
        !Number.isInteger(item.durationMinutes) || item.durationMinutes <= 0) continue
    // Dated rows never repeat. Legacy weekly templates may cross either
    // Istanbul week boundary when viewed in their own time zone.
    const anchor = item.weekStartDate?.trim()
    const anchors = anchor ? [anchor] : [shiftDay(monday, -7), monday, shiftDay(monday, 7)]
    for (const date of anchors) {
      const start = parseStart(item, date)
      if (!start || start >= weekEnd) continue
      const end = new Date(start.getTime() + item.durationMinutes * 60_000)
      if (!Number.isFinite(end.getTime())) continue
      candidates.push({ item, startedAtUtc: start, endsAtUtc: end, isLiveStream: hasAudio(item), simultaneous: [] })
    }
  }

  candidates.sort((a, b) => a.startedAtUtc.getTime() - b.startedAtUtc.getTime() ||
    Number(b.isLiveStream) - Number(a.isLiveStream) ||
    (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0))

  const timeline: ProgrammeSlot<T>[] = []
  for (const slot of candidates) {
    const previous = timeline[timeline.length - 1]
    if (previous?.startedAtUtc.getTime() === slot.startedAtUtc.getTime()) {
      previous.simultaneous.push(slot.item)
      continue
    }
    // A later start takes the channel. Never resume an interrupted recording
    // at the end of a shorter show or extend a recording over a gap.
    if (previous && previous.endsAtUtc > slot.startedAtUtc) previous.endsAtUtc = slot.startedAtUtc
    timeline.push(slot)
  }

  // A Sunday show ending on Monday can still be on air. Keep it in the
  // timeline, but don't list last Sunday's line-up as this week's.
  const slots = timeline.filter(slot => slot.endsAtUtc > weekStart)
  for (const slot of slots) {
    const date = radioDay(slot.startedAtUtc)
    days.find(day => day.date === date)?.slots.push(slot)
  }
  return { days, slots }
}

export function radioPosition<T extends ScheduleItem>(slots: ProgrammeSlot<T>[], now: Date) {
  const current = slots.find(slot => slot.startedAtUtc <= now && now < slot.endsAtUtc)
  const nextSlot = slots.find(slot => slot.startedAtUtc > now) ?? null
  const currentSlot: CurrentSlot<T> | null = current ? {
    item: current.item, startedAtUtc: current.startedAtUtc, endsAtUtc: current.endsAtUtc,
    isLiveStream: current.isLiveStream,
    secondsSinceStart: Math.floor((now.getTime() - current.startedAtUtc.getTime()) / 1000),
  } : null
  return { currentSlot, nextSlot }
}

// Keep the original single-slot API for consumers outside the weekly UI.
export function resolveCurrentSlot<TExtra = unknown>(
  items: (ScheduleItem & Partial<TExtra>)[],
  now: Date = new Date()
): CurrentSlot<Partial<TExtra>> | null {
  if (!items?.length || !Number.isFinite(now.getTime())) return null
  const day = radioDay(now)
  const monday = shiftDay(day, -(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7)
  return radioPosition(buildRadioWeek(items, monday).slots, now).currentSlot
}
