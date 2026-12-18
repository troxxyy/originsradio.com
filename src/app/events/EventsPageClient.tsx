'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { useWebHaptics } from 'web-haptics/react'
import { ArrowRight, ArrowUp, ArrowUpRight, CalendarDays, MapPin, Search, X } from 'lucide-react'
import PageLayout from '@/components/layout/PageLayout'
import { canRetryPoster, filterArchive, type ArchiveGroup, type EventEntry, type EventList } from './events-list'
import { useArchiveVisit } from './archive-visit'
import styles from './events-list.module.css'

function EventPoster({ src }: { src: string }) {
  const [original, setOriginal] = useState(false)
  return (
    <Image src={src} alt="" fill loading="lazy" quality={75} unoptimized={original}
      sizes="(max-width: 580px) 30vw, (max-width: 800px) 48vw, 380px"
      referrerPolicy="no-referrer"
      onError={({ currentTarget: image }) => {
        if (!original && image.srcset) {
          // Some browsers omit responseStatus for failed resource loads.
          const timing = performance.getEntriesByName(image.currentSrc || image.src, 'resource').at(-1) as PerformanceResourceTiming | undefined
          const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
          if (canRetryPoster(src, timing?.responseStatus, connection?.saveData)) {
            setOriginal(true)
            return
          }
        }
        image.hidden = true
      }} />
  )
}

function EventGrid({ entries }: { entries: EventEntry[] }) {
  const { trigger } = useWebHaptics()
  const { card } = useArchiveVisit()
  return (
    <ul className={styles.grid}>
      {entries.map(entry => (
        <li key={entry.href}>
          <Link className={styles.card} href={entry.href} prefetch={false} onNavigate={() => {
            card.current = { href: entry.href, scrollY: window.scrollY }
            trigger('light')
          }}>
            <div className={styles.art} aria-hidden="true">
              <CalendarDays size={34} />
              {entry.image && <EventPoster key={entry.image} src={entry.image} />}
            </div>
            <div className={styles.copy}>
              {entry.date && <p className={styles.date}>
                <CalendarDays size={15} aria-hidden="true" />{entry.date}
              </p>}
              <div className={styles.title}>
                <strong>{entry.title}</strong>
                <ArrowUpRight aria-hidden="true" size={18} />
              </div>
              {entry.location && <p className={styles.place}>
                <MapPin size={15} aria-hidden="true" />{entry.location}
              </p>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Archive({ archive }: { archive: ArchiveGroup[] }) {
  const input = useRef<HTMLInputElement>(null)
  const { search, setSearch } = useArchiveVisit()
  const groups = filterArchive(archive, search)
  const count = groups.reduce((sum, group) => sum + group.entries.length, 0)

  useEffect(() => {
    // A visitor may start typing while the page is still hydrating.
    if (input.current?.value) setSearch(input.current.value)
  }, [setSearch])

  function clear() {
    setSearch('')
    input.current?.focus()
  }

  return (
    <section aria-labelledby="past-events" className={styles.archive}>
      <div className={styles.toolbar}>
        <h2 id="past-events" tabIndex={-1}>Past events</h2>
        <div className={styles.search}>
          <Search size={18} aria-hidden="true" />
          <input ref={input} type="search" autoComplete="off" maxLength={100}
            aria-label="Search past events by name or venue" placeholder="Search by name or venue"
            value={search} onChange={event => setSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={clear}><X size={18} aria-hidden="true" /></button>}
        </div>
      </div>
      <div className={styles.index}>
        {!!groups.length && <nav aria-label="Jump to a year">
          {groups.map(group => (
            <a key={group.year ?? 'undated'} href={'#events-' + (group.year ?? 'undated')}>
              {group.year ?? 'Year not listed'} <span>({group.entries.length})</span>
            </a>
          ))}
        </nav>}
        <p role="status" aria-atomic="true">{count === 1 ? '1 event' : count + ' events'}</p>
      </div>
      {!count && <div className={styles.empty}>
        <p>No past events match your search.</p>
        <button type="button" onClick={clear}>Show all past events</button>
      </div>}
      {groups.map(({ year, entries }) => (
        <section className={styles.year} key={year ?? 'undated'} aria-labelledby={'events-' + (year ?? 'undated')}>
          <h3 id={'events-' + (year ?? 'undated')} tabIndex={-1}>{year ?? 'Year not listed'}</h3>
          <EventGrid entries={entries} />
        </section>
      ))}
      {!!count && <a className={styles.back} href="#past-events">
        <ArrowUp size={16} aria-hidden="true" /> Back to archive
      </a>}
    </section>
  )
}

export default function EventsPageClient({ events }: { events: EventList }) {
  const { card } = useArchiveVisit()
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const previous = card.current
    if (!previous) return
    const frame = requestAnimationFrame(() => {
      const link = main.current?.querySelector<HTMLAnchorElement>(`a[href="${CSS.escape(previous.href)}"]`)
      card.current = null
      if (!link) return
      window.scrollTo({ top: previous.scrollY, behavior: 'instant' })
      link.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [card])

  return (
    <PageLayout customBackground={styles.backdrop}>
      <main ref={main} className={styles.events}>
        <header className={styles.poster}>
          <h1>Events</h1>
          <p>
            Explore our portfolio of events, where we push the boundaries of sound and visual art
            to create unique, immersive experiences.
          </p>
        </header>
        <section className={styles.upcoming} aria-labelledby="upcoming-events">
          <div className={styles.intro}>
            <div>
              <h2 id="upcoming-events">Upcoming events</h2>
              {!events.upcoming.length && <p>No upcoming Origins Radio events announced.</p>}
            </div>
            <Link href="/thisweek?lang=en" prefetch={false} className={styles.guide}>
              <span>City guide <b>This Week</b></span><ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          {!!events.upcoming.length && <EventGrid entries={events.upcoming} />}
        </section>
        {events.archive.length ? <Archive archive={events.archive} /> : (
          <section className={styles.empty}>
            <h2>Past events</h2>
            <p>No events have been published in the archive yet.</p>
          </section>
        )}
      </main>
    </PageLayout>
  )
}
