'use client'

import { memo, useRef, useState, useSyncExternalStore, type TouchEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Pause, Play } from 'lucide-react'
import { useRadioPlayback } from '@/components/music/playback'
import { formatInTimeZone } from 'date-fns-tz'
import PageLayout from '@/components/layout/PageLayout'
import { useCurrentRadioSlot, type ScheduleItemWithSet } from '@/hooks/use-radio'
import { RADIO_ZONE, radioClock, radioDay, type ProgrammeSlot } from '@/lib/radioSchedule'
import type { WeeklyScheduleSnapshot } from '@/lib/radio-schedule-data'
import styles from './schedule.module.css'

type Slot = ProgrammeSlot<ScheduleItemWithSet>
type Day = { date: string; slots: Slot[] }
type Broadcast = Pick<Slot, 'item' | 'startedAtUtc' | 'endsAtUtc' | 'isLiveStream'>

const inIstanbul = (instant: Date, pattern: string) => formatInTimeZone(instant, RADIO_ZONE, pattern)
const dateLabel = (date: string, pattern: string) => inIstanbul(new Date(date + 'T12:00:00Z'), pattern)

function ScheduleHeader({ days, now }: { days: Day[]; now: Date }) {
  const clock = radioClock(now)
  const [hours, minutes] = clock.split(':').map(Number)
  const [start, end] = [days[0].date, days[6].date]
  return (
    <header className={styles.poster}>
      <div>
        <h1>Radio schedule</h1>
        <p className={styles.range}>
          <time dateTime={start}>{dateLabel(start, start.slice(0, 4) === end.slice(0, 4) ? 'd MMM' : 'd MMM yyyy')}</time>
          {' – '}<time dateTime={end}>{dateLabel(end, 'd MMM yyyy')}</time>
        </p>
      </div>
      <p className={styles.station}>
        Istanbul <time dateTime={now.toISOString()}>{clock}</time>
      </p>
      <div className={styles.dial} aria-hidden="true">
        <i style={{ transform: `rotate(${hours * 30 + minutes / 2}deg)` }} />
        <i style={{ transform: `rotate(${minutes * 6}deg)` }} />
      </div>
    </header>
  )
}

function TimeRange({ slot, withDay }: { slot: Broadcast; withDay?: boolean }) {
  const { startedAtUtc: start, endsAtUtc: end } = slot
  const crossedMidnight = radioDay(end) !== radioDay(start)
  const seconds = !!(start.getUTCSeconds() || end.getUTCSeconds())
  return (
    <span className={styles.time}>
      <time dateTime={start.toISOString()}>{withDay && inIstanbul(start, 'EEE d MMM · ')}{radioClock(start, seconds)}</time>
      <span> – </span>
      <time dateTime={end.toISOString()}>{crossedMidnight && inIstanbul(end, 'EEE ')}{radioClock(end, seconds)}</time>
    </span>
  )
}

function ShowName({ item }: { item: ScheduleItemWithSet }) {
  const artist = item.set?.artists
  const name = artist?.name?.trim()
  const title = item.title?.trim()
  const label = name || title || 'Origins Radio'
  const slug = artist?.slug?.trim()
  return (
    <div className={styles.name}>
      {slug && name ? (
        <Link href={`/artists/${encodeURIComponent(slug)}`} prefetch={false}>
          <span>{name}</span><ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      ) : <strong>{label}</strong>}
      {title && title !== label && <p>{title}</p>}
    </div>
  )
}

function ListenNow({ id }: { id: string }) {
  const { radioId, isPlaying, isLoading, error, toggleRadio } = useRadioPlayback()
  if (radioId !== id) return null
  const Icon = isPlaying || isLoading ? Pause : Play
  return (
    <button className={styles.listen} type="button" onClick={toggleRadio}>
      <Icon size={16} fill="currentColor" aria-hidden="true" />
      {isLoading ? 'Cancel loading' : isPlaying ? 'Pause radio' : error ? 'Retry radio' : 'Listen now'}
    </button>
  )
}

function Highlights({ current, next, checking }: { current: Broadcast | null; next: Broadcast | null; checking: boolean }) {
  return (
    <section aria-label="Station schedule" className={styles.highlights}>
      <div>
        <h2 data-air={!!current?.isLiveStream}>
          {current ? current.isLiveStream ? 'On air' : 'Scheduled now' : 'Off air'}
        </h2>
        {current ? (
          <>
            <ShowName item={current.item} />
            <TimeRange slot={current} withDay />
            {current.isLiveStream ? <ListenNow id={current.item.id} /> : <p>Audio unavailable</p>}
          </>
        ) : (
          <Link className={styles.archive} href="/artists" prefetch={false}>
            Explore the artists <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
        )}
      </div>
      <div>
        <h2>Up next</h2>
        {next ? (
          <>
            <ShowName item={next.item} />
            <TimeRange slot={next} withDay />
          </>
        ) : <p>{checking ? 'Checking the schedule…' : 'No more shows listed this week.'}</p>}
      </div>
    </section>
  )
}

function ShowRow({ slot, current, next }: { slot: Slot; current: boolean; next: boolean }) {
  const src = slot.item.set?.artists?.photo_url?.trim()
  const [broken, setBroken] = useState<string | null>(null)
  const photo = src && broken !== src ? src : null
  return (
    <li className={styles.row} data-air={current && slot.isLiveStream}>
      <div className={styles.slot}>
        <TimeRange slot={slot} />
        {current && <span className={styles.badge}>{slot.isLiveStream ? 'On air' : 'Scheduled now'}</span>}
        {next && <span className={styles.badge}>Up next</span>}
      </div>
      <div className={styles.stage} data-photo={!!photo}>
        <div className={styles.portrait}>
          {photo && <Image src={photo} fill sizes="(max-width: 680px) calc(100vw - 108px), (max-width: 830px) 176px, 232px"
            quality={60} alt="" loading="lazy" onError={() => setBroken(photo)} />}
        </div>
        <div className={styles.description}>
          <ShowName item={slot.item} />
          {slot.simultaneous.map(item => (
            <div className={styles.other} key={item.id}>
              <p>Also listed at this time</p>
              <ShowName item={item} />
            </div>
          ))}
        </div>
        <span className={styles.format}>
          {!slot.isLiveStream ? 'Schedule only' : slot.item.streamUrl?.trim() ? 'Stream' : 'DJ set'}
        </span>
      </div>
    </li>
  )
}

// CSS makes the same choice before hydration, including with scripting off.
// Once a listener chooses a date, resizing never overrides their selection.
const wideWeek = '(min-width: 1120px)'
function onWidthChange(notify: () => void) {
  const media = window.matchMedia(wideWeek)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}
const weekFits = () => window.matchMedia(wideWeek).matches
const unknownWidth = () => null

const Programme = memo(function Programme({ days, today, currentStart, nextStart }: {
  days: Day[]
  today: string
  currentStart?: number
  nextStart?: number
}) {
  const [selection, setSelection] = useState<number | null>(null)
  const wide = useSyncExternalStore<boolean | null>(onWidthChange, weekFits, unknownWidth)
  const todayIndex = days.findIndex(day => day.date === today)
  const active = selection ?? (wide == null ? null : wide ? -1 : todayIndex)
  const start = useRef<{ x: number; y: number } | null>(null)

  function swipe(event: TouchEvent) {
    const end = event.changedTouches[0]
    const origin = start.current
    start.current = null
    if (!origin || !end || active == null || active === -1) return
    const dx = end.clientX - origin.x
    const dy = end.clientY - origin.y
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      setSelection((active + (dx < 0 ? 1 : 6)) % 7)
    }
  }

  return (
    <section className={styles.week} aria-labelledby="radio-programme">
      <fieldset className={styles.picker}>
        <legend className="sr-only">Choose a programme date</legend>
        <div className={styles.heading}>
          <h2 id="radio-programme">Full weekly programme</h2>
          <label className={styles.all}>
            <input checked={active === -1} onChange={() => setSelection(-1)} type="radio" name="programme-date" value="all" />
            <span>All days</span>
          </label>
        </div>
        <div className={styles.dates}>
          {days.map(({ date, slots }, index) => (
            <label key={date} data-today={date === today}>
              <input type="radio" name="programme-date" value={index} checked={active === index}
                aria-label={dateLabel(date, 'EEEE d MMMM') + (date === today ? ', today' : '')}
                onChange={() => setSelection(index)} />
              <span>
                {dateLabel(date, 'EEE')}
                <strong>{dateLabel(date, 'dd')}</strong>
                <i aria-hidden="true" data-shows={slots.length > 0} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.list}
        onTouchStart={event => {
          const touch = event.touches[0]
          start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
        }}
        onTouchCancel={() => { start.current = null }}
        onTouchEnd={swipe}>
        {days.map(({ date, slots }, index) => (
          <section className={styles.day} data-day={index} data-today={date === today} key={date}>
            <h3>
              <time dateTime={date}>{dateLabel(date, 'EEEE, d MMMM')}</time>
              {today === date && <span>Today</span>}
            </h3>
            {slots.length ? (
              <ol>
                {slots.map(slot => (
                  <ShowRow key={slot.item.id} slot={slot}
                    current={slot.startedAtUtc.getTime() === currentStart} next={slot.startedAtUtc.getTime() === nextStart} />
                ))}
              </ol>
            ) : <p className={styles.empty}>No shows listed for this day.</p>}
          </section>
        ))}
      </div>
    </section>
  )
})

export default function RadioScheduleClient({ initialSchedule }: { initialSchedule: WeeklyScheduleSnapshot }) {
  const { days, now, currentSlot, nextSlot, isLoading, isFetching, isPlaceholderData, error, data, refetch } =
    useCurrentRadioSlot(5000, initialSchedule)
  const hasShows = days.some(day => day.slots.length > 0)
  const pending = isLoading || (isPlaceholderData && !hasShows && !currentSlot)
  return (
    <PageLayout showFooter={false} customBackground={styles.backdrop}>
      <main className={styles.schedule}>
        <ScheduleHeader days={days} now={now} />
        {pending && <div className={styles.empty} role="status">
          <h2>Full weekly programme</h2>
          <p>Checking the schedule…</p>
          <noscript><a className={styles.archive} href="/radio/schedule">Reload schedule</a></noscript>
        </div>}
        {error && (
          <div className={styles.notice} role="status">
            <p>{data ? 'Could not refresh. Showing the last available programme.' : 'The schedule is unavailable.'}</p>
            <button type="button" onClick={() => void refetch()} disabled={isFetching}>
              {isFetching ? 'Checking…' : 'Try again'}
            </button>
          </div>
        )}
        {data && !pending && (
          <>
            <Highlights current={currentSlot} next={nextSlot} checking={isPlaceholderData} />
            {hasShows ? (
              <Programme key={days[0].date} days={days} today={radioDay(now)}
                currentStart={currentSlot?.startedAtUtc.getTime()} nextStart={nextSlot?.startedAtUtc.getTime()} />
            ) : (
              <section className={styles.empty}>
                <h2>Full weekly programme</h2>
                <p>{isPlaceholderData ? 'Checking the schedule…' : 'This week’s programme has not been announced yet.'}</p>
              </section>
            )}
            <p className={styles.note}>All times are in Istanbul (UTC+3). A new show takes over at its listed start time.</p>
          </>
        )}
      </main>
    </PageLayout>
  )
}
