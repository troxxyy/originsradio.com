'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, MapPin, Search, X } from 'lucide-react'
import { formatDay, GUIDE_ZONE, guideUrl, istanbulDay, matchesNight, readFilters, type Filters, type Guide, type Night } from './guide'
import { NightRow, OtherCities } from './GuideListings'
import styles from './guide.module.css'

function navigate(filters: Filters, hash = '') {
  const url = new URL(guideUrl(filters), window.location.origin)
  const location = window.location.pathname + url.search + hash
  if (location !== window.location.pathname + window.location.search + window.location.hash) {
    window.history.pushState(null, '', location)
  }
}

// Real URLs keep date and city links usable in a new tab and without JS.
function FilterLink({ filters, active, children, label }: {
  filters: Filters
  active?: boolean
  children: ReactNode
  label?: string
}) {
  return (
    <Link href={guideUrl(filters)} aria-label={label} aria-current={active ? 'true' : undefined}
      prefetch={false} onNavigate={event => {
        event.preventDefault()
        navigate(filters)
      }}>
      {children}
    </Link>
  )
}

function GuideCredits({ guide, tr }: { guide: Guide; tr: boolean }) {
  return (
    <div className={styles.credits}>
      <a href="https://turne-atlasi.vercel.app/" target="_blank" rel="noopener noreferrer">
        Turne Atlası <ArrowUpRight size={14} aria-hidden="true" />
      </a>
      {guide.updatedAt && <span>
        {tr ? 'Son tarama ' : 'Updated '}
        <time dateTime={guide.updatedAt}>
          {new Intl.DateTimeFormat(tr ? 'tr-TR' : 'en-GB', {
            day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: GUIDE_ZONE,
          }).format(new Date(guide.updatedAt))} {tr ? 'TSİ' : 'Istanbul'}
        </time>
      </span>}
    </div>
  )
}

export default function CityGuide({ guide }: { guide: Guide }) {
  const params = useSearchParams()
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [pendingStop, setPendingStop] = useState<Night | null>(null)
  const filters = readFilters(params, guide)
  const initial = useRef<Filters | null>(filters)
  const select = useRef<HTMLSelectElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const nextRefresh = useRef(0)
  const { lang, cities, city, secondWeek, dates, date } = filters
  const tr = lang === 'tr'
  const { nights, status, stale } = guide
  const week = nights.filter(n => dates.includes(n.date) && (!city || n.city === city) && matchesNight(n, search))
  const days = dates.map(day => ({ day, listings: week.filter(n => n.date === day) }))
  const visible = days.filter(row => (!date || date === row.day) && row.listings.length)
  const count = visible.reduce((total, row) => total + row.listings.length, 0)
  const first = formatDay(dates[0], lang, { day: 'numeric', month: 'short' })
  const last = formatDay(dates[6], lang, { day: 'numeric', month: 'short', year: 'numeric' })

  useEffect(() => {
    // A visitor can interact with the server-rendered form before the JS
    // arrives. Retain those edits without including search text in the URL.
    if (!initial.current) return
    if (input.current?.value) setSearch(input.current.value)
    if (select.current && select.current.value !== initial.current.city) {
      router.replace(guideUrl({ ...initial.current, city: select.current.value }), { scroll: false })
    }
    initial.current = null
  }, [router])

  useEffect(() => {
    // Wait for the new city and day to be visible before moving keyboard
    // focus. A History API update alone does not focus a fragment target.
    if (!pendingStop || city !== pendingStop.city || date !== pendingStop.date) return
    const row = document.getElementById('night-' + pendingStop.id)
    if (!row) return
    row.focus({ preventScroll: true })
    row.scrollIntoView({ block: 'center', behavior: 'instant' })
    setPendingStop(null)
  }, [pendingStop, city, date])

  useEffect(() => {
    // A tab can stay open across a broadcast and into the next calendar day.
    const checkDate = () => {
      if (document.hidden || !navigator.onLine) return
      const now = Date.now()
      if (istanbulDay() !== guide.today && now >= nextRefresh.current) {
        // A refresh may fail to reach the server. Limit retries until the
        // response arrives with the new date, including after a reconnect.
        nextRefresh.current = now + 60_000
        router.refresh()
      }
    }
    checkDate()
    const timer = window.setInterval(checkDate, 60_000)
    document.addEventListener('visibilitychange', checkDate)
    window.addEventListener('online', checkDate)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', checkDate)
      window.removeEventListener('online', checkDate)
    }
  }, [guide.today, router])

  return (
    <main className={styles.guide} lang={lang}>
      <header className={styles.poster}>
        <div className={styles.art} aria-hidden="true" />
        <div className={styles.topline}>
          <span><span lang="en">Origins Radio</span> <b>/</b> {tr ? 'Gece rehberi' : 'Night guide'}</span>
          <FilterLink filters={{ ...filters, lang: tr ? 'en' : 'tr' }}
            label={tr ? 'EN · Switch to English' : 'TR · Türkçeye geç'}>{tr ? 'EN' : 'TR'}</FilterLink>
        </div>
        <h1 lang="en">This Week</h1>
        <p><time dateTime={dates[0]}>{first}</time> — <time dateTime={dates[6]}>{last}</time></p>
      </header>
      <GuideCredits guide={guide} tr={tr} />

      {status === 'unavailable' ? (
        <section className={styles.empty}>
          <h2>{tr ? 'Duyurulara şu an ulaşamıyoruz.' : 'Listings are temporarily unavailable.'}</h2>
          <p>{tr ? 'Biraz sonra tekrar dene veya radyo programına göz at.' : 'Try again in a moment or explore the radio schedule.'}</p>
          <Link href={guideUrl(filters)} prefetch={false} onNavigate={event => {
            event.preventDefault()
            router.refresh()
          }}>{tr ? 'Tekrar dene' : 'Retry'}</Link>
          <Link href="/radio/schedule">{tr ? 'Radyo programı' : 'Radio schedule'}</Link>
        </section>
      ) : (
        <>
          <div className={styles.filters}>
            <form className={styles.choose} method="get" onSubmit={event => event.preventDefault()}>
              <label className={styles.city}>
                <MapPin aria-hidden="true" size={17} />
                <select ref={select} aria-label={tr ? 'Şehir' : 'City'} name="city" value={city}
                  onChange={event => navigate({ ...filters, city: event.target.value })}>
                  <option value="">{tr ? 'Tüm şehirler' : 'All cities'}</option>
                  {cities.map(name => <option key={name}>{name}</option>)}
                </select>
                <ChevronDown aria-hidden="true" size={16} />
              </label>
              <div className={styles.search}>
                <Search size={18} aria-hidden="true" />
                <input ref={input} type="search" autoComplete="off" value={search} maxLength={96}
                  aria-label={tr ? 'Sanatçı, mekân veya tür ara' : 'Search artists, venues or genres'}
                  placeholder={tr ? 'Sanatçı, mekân, tür' : 'Artist, venue, genre'}
                  onChange={event => setSearch(event.target.value)} />
                {search && <button type="button" aria-label={tr ? 'Aramayı temizle' : 'Clear search'} onClick={() => {
                  setSearch('')
                  input.current?.focus()
                }}>
                  <X size={17} aria-hidden="true" />
                </button>}
              </div>
              <noscript>
                {date && <input type="hidden" name="date" value={date} />}
                {secondWeek && !date && <input type="hidden" name="week" value="next" />}
                {!tr && <input type="hidden" name="lang" value="en" />}
                <button type="submit">{tr ? 'Şehri göster' : 'Show city'}</button>
              </noscript>
            </form>
            <div className={styles.weeks}>
              <FilterLink filters={{ ...filters, secondWeek: false, date: '' }} active={!secondWeek}>
                <ChevronLeft size={15} aria-hidden="true" />{tr ? 'İlk 7 gün' : 'First 7 days'}
              </FilterLink>
              <FilterLink filters={{ ...filters, secondWeek: true, date: '' }} active={secondWeek}>
                {tr ? 'Sonraki 7 gün' : 'Next 7 days'}<ChevronRight size={15} aria-hidden="true" />
              </FilterLink>
            </div>
          </div>

          <nav className={styles.days} aria-label={tr ? 'Güne göre süz' : 'Filter by day'}>
            {days.map(({ day, listings }) => (
              <FilterLink key={day} filters={{ ...filters, date: date === day ? '' : day }} active={day === date}>
                <span>{formatDay(day, lang, { weekday: 'short' })}</span>
                <strong>{day.slice(-2)}</strong>
                <span className="sr-only">{formatDay(day, lang, { month: 'long' })} · {listings.length} {tr ? 'etkinlik' : 'events'}</span>
                <i data-active={listings.length > 0} aria-hidden="true" />
              </FilterLink>
            ))}
          </nav>

          <div className={styles.counts}>
            <p role="status">{city || (tr ? 'Tüm şehirler' : 'All cities')} · {count} {tr ? 'etkinlik' : count === 1 ? 'event' : 'events'}</p>
            {date && <FilterLink filters={{ ...filters, date: '' }}>{tr ? 'Tüm haftayı göster' : 'Show full week'} <X size={14} aria-hidden="true" /></FilterLink>}
            {!date && <span>{tr ? 'Saatler yerel' : 'Venue local times'}</span>}
          </div>

          {filters.invalid && <p className={styles.notice}>
            {tr ? 'Bağlantıdaki gün veya şehir bu seçkide yok. Mevcut sonuçları görebilirsin.' : 'That date or city is outside this guide. Showing available results.'}
          </p>}
          {(stale || status === 'partial') && <div role="status" className={styles.notice}>
            {stale && <p>{tr ? 'Kaynaklar bir süredir güncellenmedi. Gitmeden önce duyuruyu kontrol et.' : 'The sources may be out of date. Check the listing before you go.'}</p>}
            {status === 'partial' && <p>{tr ? 'Bazı duyurular yüklenemedi. Liste eksik olabilir.' : 'Some announcements could not be loaded. This list may be incomplete.'}</p>}
          </div>}

          <div className={styles.columns}>
            <OtherCities nights={nights} lang={lang} onSelect={stop => {
              setSearch('')
              setPendingStop(stop)
              navigate({ ...filters, city: stop.city, date: stop.date }, '#night-' + stop.id)
            }} />
            <section aria-label={tr ? 'Gece programı' : 'Listings'}>
              <h2 className="sr-only">{tr ? 'Gece programı' : 'Listings'}</h2>
              {visible.length ? visible.map(({ day, listings }) => (
                <section className={styles.day} key={day}>
                  <h3><time dateTime={day}>{formatDay(day, lang, { weekday: 'long', month: 'long', day: 'numeric' })}</time>
                    {day === guide.today && <span>{tr ? 'Bugün' : 'Today'}</span>}
                  </h3>
                  <ul>{listings.map(night => <NightRow key={night.id} night={night} lang={lang} />)}</ul>
                </section>
              )) : (
                <div className={styles.empty}>
                  <h3>{tr ? 'Bu seçimde duyuru görünmüyor.' : 'No listings match this selection.'}</h3>
                  <p>{tr ? 'Başka bir gün veya şehir seçebilirsin.' : 'Try another day or city.'}</p>
                  <Link href={tr ? '/thisweek' : '/thisweek?lang=en'} prefetch={false} onNavigate={event => {
                    event.preventDefault()
                    setSearch('')
                    navigate({ city: '', lang, date: '', secondWeek: false })
                  }}>{tr ? 'Tümünü göster' : 'Show all'}</Link>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <footer className={styles.info}>
        <p>{tr
          ? 'Saatler mekânın yerel saatidir. Duyurudaki başlangıç, sanatçının sahne saatinden farklı olabilir. Program ve bilet bilgisi için kaynağı kontrol et.'
          : 'Times are local to the venue. The advertised start can differ from an artist’s set time. Check the original listing for lineup and ticket updates.'}</p>
      </footer>
    </main>
  )
}
