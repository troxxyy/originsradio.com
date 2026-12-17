import { useMemo, useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { publicCatalogue } from '@/lib/public-catalogue'
import { buildRadioWeek, radioPosition } from '@/lib/radioSchedule'
import { fetchWeeklyRadioSchedule, getRadioWeekKeys, type WeeklyScheduleSnapshot } from '@/lib/radio-schedule-data'

export type { ScheduleItemWithSet } from '@/lib/radio-schedule-data'

function useScheduleQuery(keys: ReturnType<typeof getRadioWeekKeys>, initial?: WeeklyScheduleSnapshot) {
  const sameWeek = !initial?.failed && initial?.weekMondayIstanbul === keys.weekMondayIstanbul
    && initial?.weekMondayUtc === keys.weekMondayUtc && initial?.previousMonday === keys.previousMonday
  return useQuery({
    queryKey: ['radio_schedule_weekly', keys],
    queryFn: async () => {
      if (!publicCatalogue) throw new Error('Radio schedule unavailable')
      return fetchWeeklyRadioSchedule(publicCatalogue, keys)
    },
    initialData: sameWeek ? initial?.items : undefined,
    initialDataUpdatedAt: sameWeek ? Date.parse(initial!.generatedAt) : undefined,
    // Don't silence a Sunday broadcast while fetching the new Monday key.
    // buildRadioWeek filters out listings outside the new Istanbul week.
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
  })
}

export function useWeeklyRadioSchedule(initial?: WeeklyScheduleSnapshot) {
  return useScheduleQuery(getRadioWeekKeys(), initial)
}

export function useCurrentRadioSlot(pollMs = 5000, initial?: WeeklyScheduleSnapshot) {
  // Render the same instant on the server and during hydration, even at the
  // Monday boundary. A stale snapshot catches up immediately after mount.
  const [now, setNow] = useState(() => initial ? new Date(initial.generatedAt) : new Date())
  const keys = useMemo(() => getRadioWeekKeys(now), [now])
  const query = useScheduleQuery(keys, initial)
  const week = useMemo(() => buildRadioWeek(query.data ?? [], keys.weekMondayIstanbul),
    [query.data, keys.weekMondayIstanbul])
  const { currentSlot, nextSlot } = useMemo(() => radioPosition(week.slots, now), [week, now])
  const boundary = currentSlot?.endsAtUtc ?? nextSlot?.startedAtUtc

  useEffect(() => {
    // Wake at the actual changeover instead of waiting another poll, without
    // coupling playback ticks to the one-minute network refresh.
    const nextMinute = (Math.floor(now.getTime() / 60_000) + 1) * 60_000
    const wakeAt = Math.min(now.getTime() + pollMs, boundary?.getTime() ?? Infinity, nextMinute)
    const delay = Math.max(0, Math.min(pollMs, wakeAt - Date.now()))
    const timer = window.setTimeout(() => setNow(new Date()), delay)
    return () => window.clearTimeout(timer)
  }, [now, boundary, pollMs])

  useEffect(() => {
    const resume = () => {
      if (!document.hidden) setNow(new Date())
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
    }
  }, [])

  return { ...query, currentSlot, nextSlot, now, days: week.days }
}
