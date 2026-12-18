import Link from 'next/link'
import { useState } from 'react'
import { ArrowUpRight, ArrowRight, ChevronDown, Radio, Route } from 'lucide-react'
import { cityRoutes, formatDay, guideUrl, listedTimes, nameKey, type Language, type Night } from './guide'
import { PickButton } from './NightPlan'
import styles from './guide.module.css'

export function NightRow({ night, lang }: { night: Night; lang: Language }) {
  const tr = lang === 'tr'
  const times = listedTimes(night)
  const conflict = times.length > 1
  const showArtists = night.artists.length && !(night.artists.length === 1 && nameKey(night.artists[0]) === nameKey(night.title))

  return (
    <li className={styles.night} id={`night-${night.id}`} tabIndex={-1}>
      <div className={styles.when}>
        {conflict ? <span>{tr ? 'Saatler farklı' : 'Times differ'}</span> : times[0] ? (
          <time dateTime={`${night.date}T${times[0]}`}>{times[0]}</time>
        ) : <span>{tr ? 'Saat yok' : 'Time TBA'}</span>}
        <PickButton night={night} lang={lang} />
      </div>
      <div className={styles.bill}>
        <div className={styles.place}><strong>{night.city}</strong><span>{night.venue}</span></div>
        <h4>{night.title}</h4>
        {!!showArtists && <p>{night.artists.join(' · ')}</p>}
      </div>
      <div className={styles.sources}>
        {night.sources.map(source => (
          <a key={source.url + source.start} href={source.url} rel="noopener noreferrer" target="_blank">
            {conflict && source.start && <time dateTime={`${night.date}T${source.start}`}>{source.start}</time>}
            {source.label}<ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only"> · {night.title} · {tr ? 'Duyuruyu yeni sekmede aç' : 'Open listing in a new tab'}</span>
          </a>
        ))}
      </div>
    </li>
  )
}

export function OtherCities({ nights, lang, onSelect }: { nights: Night[]; lang: Language; onSelect: (night: Night) => void }) {
  const tr = lang === 'tr'
  const routes = cityRoutes(nights)
  const [expanded, setExpanded] = useState(false)
  const title = tr ? 'Şehirden şehre' : 'City to city'
  return (
    <aside className={styles.aside} aria-label={tr ? 'Keşfet' : 'Discover'}>
      <button className={styles.expand} type="button" aria-expanded={expanded}
        aria-controls="guide-routes" onClick={() => setExpanded(!expanded)}>
        <Route size={18} aria-hidden="true" />
        {routes.length ? title : tr ? 'Radyoda bu hafta' : 'On the radio this week'}
        {routes.length > 0 && <span>{routes.length}</span>}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id="guide-routes" className={styles.routeBody}>
        {routes.length > 0 && (
          <section className={styles.routes}>
            <h2><Route size={19} aria-hidden="true" />{title}</h2>
            <p>{tr ? 'Önümüzdeki 14 gün içinde birden fazla şehirde adı geçenler.' : 'Names on lineups in more than one city over the next 14 days.'}</p>
            {routes.map(({ name, stops }) => (
              <div className={styles.route} key={name}>
                <h3>{name}</h3>
                <ol>
                  {stops.map(stop => (
                    <li key={stop.id}>
                      <Link href={guideUrl({ lang, city: stop.city, date: stop.date, secondWeek: false }) + '#night-' + stop.id}
                        prefetch={false} onNavigate={event => {
                          event.preventDefault()
                          setExpanded(false)
                          onSelect(stop)
                        }}>
                        <time dateTime={stop.date}>{formatDay(stop.date, lang, { day: 'numeric', month: 'short' })}</time>
                        <span>{stop.city}<small>{stop.venue}</small></span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        )}
        <Link className={styles.radio} href="/radio/schedule" prefetch={false}>
          <Radio size={22} aria-hidden="true" />
          <span>{tr ? 'Radyoda bu hafta' : 'On the radio this week'}</span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  )
}
