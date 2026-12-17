import type { SupabaseClient } from '@supabase/supabase-js'
import { mapRowToItem, radioDay, type RadioScheduleRow, type ScheduleItem } from './radioSchedule'

type WeeklyArtist = { id: string; slug: string | null; name: string | null; photo_url: string | null }
type WeeklySet = { audio_url: string | null; duration: number | null; artists: WeeklyArtist | WeeklyArtist[] | null }
type WeeklyRow = RadioScheduleRow & { sets: WeeklySet | WeeklySet[] | null }

export interface ScheduleItemWithSet extends ScheduleItem {
  set?: { audio_url: string | null; duration: number | null; artists?: WeeklyArtist | null } | null
}

export interface WeeklyScheduleSnapshot extends ReturnType<typeof getRadioWeekKeys> {
  items: ScheduleItemWithSet[]
  generatedAt: string
  failed?: boolean
}

function mondayForDate(date: string) {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  return day.toISOString().slice(0, 10)
}

export function getRadioWeekKeys(now = new Date()) {
  const today = radioDay(now)
  const weekMondayIstanbul = mondayForDate(today)
  const previous = new Date(today + 'T00:00:00Z')
  previous.setUTCDate(previous.getUTCDate() - 7)
  return {
    weekMondayIstanbul,
    weekMondayUtc: mondayForDate(now.toISOString().slice(0, 10)),
    // At 03:00 Istanbul, UTC also turns to Monday. Sunday sets can still
    // be playing, so retain that one day for the rest of the local Monday.
    ...(today === weekMondayIstanbul ? { previousMonday: previous.toISOString().slice(0, 10) } : {}),
  }
}

export async function fetchWeeklyRadioSchedule(client: SupabaseClient, keys: ReturnType<typeof getRadioWeekKeys>): Promise<ScheduleItemWithSet[]> {
  const query = client.from('radio_schedule_weekly')
    .select('id,day_of_week,start_time_local,duration_minutes,content_type,set_id,stream_url,title,timezone,is_active,week_start_date,sets:sets(audio_url,duration,artists:artists(id,slug,name,photo_url))')
    .eq('is_active', true)
  // Filter values are generated ISO dates with no route or user input.
  const window = keys.previousMonday
    ? query.or(`week_start_date.eq.${keys.weekMondayIstanbul},and(week_start_date.eq.${keys.previousMonday},day_of_week.eq.6)`)
    : query.in('week_start_date', Array.from(new Set([keys.weekMondayIstanbul, keys.weekMondayUtc])))
  const { data, error } = await window
    .order('day_of_week', { ascending: true })
    .order('start_time_local', { ascending: true })
  if (error) throw error
  return ((data || []) as unknown as WeeklyRow[]).map((row) => {
    const set = Array.isArray(row.sets) ? row.sets[0] : row.sets
    const artist = Array.isArray(set?.artists) ? set.artists[0] : set?.artists
    return {
      ...mapRowToItem(row),
      set: set ? { audio_url: set.audio_url, duration: set.duration, artists: artist ?? null } : null,
    }
  })
}
