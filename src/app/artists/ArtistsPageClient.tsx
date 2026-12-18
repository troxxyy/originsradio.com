'use client'

import { useState, useEffect, useMemo, useRef } from 'react';
import { useWebHaptics } from "web-haptics/react";
import { Search, Music, MapPin, Star, Tag, Users, ArrowRight, ArrowUpRight, Languages, X, ChevronDown } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import PageLayout from '@/components/layout/PageLayout';
import SocialBubbles from '@/components/social/SocialBubbles';
import { artistPath, filterRoster, readRosterFilters, rosterHref, type Roster } from './roster';
import styles from './roster.module.css';

const copy = {
  en: {
    hero: {
      titleTop: "residents, guests,",
      titleBottom: "and the magazine.",
      paragraphs: [
        "we do not just book names. we book taste, intention, and respect for the room.",
        "explore the roster by genre. new voice, strong point of view. apply for management.",
      ],
      stats: {
        artists: "artists",
        residents: "residents",
        genres: "genres",
        locations: "cities",
      },
    },
    management: {
      title: "Artist management",
      heading: "we build careers, not just bookings.",
      paragraphs: [
        "for a select group of new talents, we go beyond radio slots. we offer management services: long-term strategy, identity development, release planning, and placing you in the right rooms.",
        "it is not about filling a calendar. it is about telling a story with your career. if you have a unique sound and the drive to back it up, we want to hear from you.",
      ],
      ctaPrimary: "Apply for management",
      ctaPrimaryLink:
        "mailto:info@originsradio.com?subject=new%20talent%20-%20artist%20management&body=links%20(soundcloud%2Fspotify)%3A%0Ainstagram%3A%0Alocation%3A%0Agenres%3A%0Ashort%20note%3A%0A",
      ctaSecondary: "Submit a radio mix",
      ctaSecondaryLink:
        "mailto:info@originsradio.com?subject=origins%20radio%20-%20mix%20submission&body=artist%20name%3A%0Alocation%3A%0Agenres%3A%0Amix%20link%3A%0Ashort%20note%3A%0A",
    },
    booking: {
      cta: "Book a DJ",
      mailto: {
        subjectBase: "DJ booking request",
        genreLabel: "genre / vibe",
        bodyLines: [
          "event date:",
          "venue / city:",
          "budget:",
          "preferred DJs (optional):",
          "notes:",
        ],
        openGenre: "open",
      },
    },
    ui: {
      searchLabel: "Search by artist, genre, location or biography",
      searchPlaceholder: "Artist, genre or city",
      showResults: "See results",
      clearSearch: "Clear search",
      allGenres: "All genres",
      otherGenres: "More genres",
      filterByVibe: "Filter by genre",
      showResidentsOnly: "Residents only",
      residentTooltip: "Resident DJs are our management services DJs. We hold their licenses and copyrights.",
      clearFilters: "Clear filters",
      editFilters: "Edit filters",
      unknownGenre: "This genre is no longer listed. Showing all genres.",
      emptyTitle: "No artists found",
      emptyBody: "Try another search or remove a filter.",
      viewProfile: "View profile",
      residentBadge: "Resident",
    },
  },
  tr: {
    hero: {
      titleTop: "resident’lar, konuklar,",
      titleBottom: "ve magazin.",
      paragraphs: [
        "biz sadece isimleri book’lamıyoruz. zevki, niyeti ve mekâna saygıyı book’luyoruz.",
        "kadroyu incele, türlere göre filtrele; yeni bir yeteneksen ve bir bakış açın varsa menajerlik için başvur.",
      ],
      stats: {
        artists: "sanatçı",
        residents: "resident",
        genres: "tür",
        locations: "şehir",
      },
    },
    management: {
      title: "Sanatçı menajerliği",
      heading: "biz kariyer inşa ederiz, sadece booking değil.",
      paragraphs: [
        "seçilmiş yeni yetenekler için radyo slotlarının ötesine geçiyoruz. menajerlik hizmetleri sunuyoruz: uzun vadeli strateji, kimlik geliştirme, yayın planı ve seni doğru odalara yerleştirmek.",
        "mesele takvimi doldurmak değil. mesele kariyerinle bir hikâye anlatmak. kendine özgü bir sesin ve onu taşıyacak disiplinin varsa, senden haber almak isteriz.",
      ],
      ctaPrimary: "Menajerlik için başvur",
      ctaPrimaryLink:
        "mailto:info@originsradio.com?subject=yeni%20yetenek%20-%20sanatci%20menajerligi&body=linkler%20(soundcloud%2Fspotify)%3A%0Ainstagram%3A%0Akonum%3A%0Aturler%3A%0Akisa%20not%3A%0A",
      ctaSecondary: "Radyoya mix gönder",
      ctaSecondaryLink:
        "mailto:info@originsradio.com?subject=origins%20radio%20-%20mix%20gonderimi&body=artist%20adi%3A%0Akonum%3A%0Aturler%3A%0Amix%20linki%3A%0Akisa%20not%3A%0A",
    },
    booking: {
      cta: "DJ rezervasyonu",
      mailto: {
        subjectBase: "DJ rezervasyon talebi",
        genreLabel: "müzik türü",
        bodyLines: [
          "etkinlik tarihi:",
          "mekân / şehir:",
          "bütçe:",
          "tercih edilen DJ’ler (opsiyonel):",
          "notlar:",
        ],
        openGenre: "fark etmez",
      },
    },
    ui: {
      searchLabel: "Sanatçı, tür, konum veya biyografide ara",
      searchPlaceholder: "Sanatçı, tür veya şehir",
      showResults: "Sonuçlara git",
      clearSearch: "Aramayı temizle",
      allGenres: "Tüm türler",
      otherGenres: "Diğer türler",
      filterByVibe: "Türe göre filtrele",
      showResidentsOnly: "Sadece resident’lar",
      residentTooltip: "Resident DJ'ler bizim menajerlik hizmeti verdiğimiz DJ'lerdir. Lisanslarını ve telif haklarını biz tutuyoruz.",
      clearFilters: "Filtreleri temizle",
      editFilters: "Filtreleri düzenle",
      unknownGenre: "Bu tür artık listede yok. Tüm türler gösteriliyor.",
      emptyTitle: "Sanatçı bulunamadı",
      emptyBody: "Başka bir kelime dene veya filtrelerden birini kaldır.",
      viewProfile: "Profili gör",
      residentBadge: "Resident",
    },
  },
};

// Match the hosts allowed in next.config.mjs. Other addresses still load as
// before, only without resizing, so an unexpected host cannot break the list.
function optimizable(src: string) {
  if (/^\/(?!\/)/.test(src)) return true;
  try {
    const { protocol, hostname, port, username, password } = new URL(src);
    return protocol === 'https:' && !port && !username && !password &&
      (hostname === 'originsradio-media.sinacetin.workers.dev' || hostname.endsWith('.supabase.co'));
  } catch {
    return false;
  }
}

export default function ArtistsPageClient({ roster }: { roster: Roster }) {
  const { entries: artists, genres } = roster;
  const params = useSearchParams();
  const filters = readRosterFilters(genres, {
    genre: params.get('genre'), resident: params.get('resident'), lang: params.get('lang'),
  });
  const { lang: language, genre: selectedGenre, resident: showFeaturedOnly } = filters;
  const { trigger } = useWebHaptics();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { ui, hero, management, booking } = copy[language];
  const filteredArtists = filterRoster(artists, filters, searchTerm);
  const hasFilters = !!(searchTerm || selectedGenre || showFeaturedOnly || filters.unknownGenre);
  const countLabel = language === 'tr' ? `${filteredArtists.length} sanatçı`
    : `${filteredArtists.length} artist${filteredArtists.length === 1 ? '' : 's'}`;

  useEffect(() => {
    // Keep input typed before hydration. Free text never leaves this page.
    if (searchInputRef.current?.value) setSearchTerm(searchInputRef.current.value);
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.isComposing) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Native history updates useSearchParams without reloading the complete
  // catalogue. Links still work with JS disabled and in a new tab.
  const choose = (href: string) => {
    trigger('light');
    if (href !== location.pathname + location.search + location.hash) {
      window.history.pushState(null, '', href);
    }
  };

  const genreLink = ({ name, count }: Roster['genres'][number]) => {
    const active = selectedGenre === name;
    const href = rosterHref({ ...filters, genre: active ? null : name });
    return (
      <Link key={name} href={href} prefetch={false} aria-current={active ? 'true' : undefined}
        onNavigate={event => { event.preventDefault(); choose(href); }}
        className={styles.tag}>
        {name} <span>{count}</span>
      </Link>
    );
  };

  const heroStats = useMemo(() => {
    const totalArtists = artists.length;
    const residents = artists.filter(a => a.featured).length;
    const locations = new Set<string>();
    artists.forEach((a) => {
      const l = (a.location || '').trim();
      if (l) locations.add(l);
    });
    return [
      { icon: Users, label: hero.stats.artists, value: String(totalArtists) },
      { icon: Star, label: hero.stats.residents, value: String(residents) },
      { icon: Tag, label: hero.stats.genres, value: String(genres.length) },
      { icon: MapPin, label: hero.stats.locations, value: String(locations.size) },
    ];
  }, [artists, genres.length, hero.stats]);

  const allGenresHref = rosterHref({ ...filters, genre: null });
  const residentHref = rosterHref({ ...filters, resident: !showFeaturedOnly });
  const languageHref = rosterHref({ ...filters, lang: language === 'en' ? 'tr' : 'en' }, '');
  const resetHref = rosterHref({ genre: null, resident: false, lang: language });
  const popularGenres = genres.slice(0, 4);
  const remainingGenres = genres.slice(popularGenres.length);

  const { subjectBase, genreLabel, bodyLines, openGenre } = booking.mailto;
  const subject = encodeURIComponent(selectedGenre ? `${subjectBase} - ${selectedGenre}` : subjectBase);
  const body = encodeURIComponent([`${genreLabel}: ${selectedGenre ?? openGenre}`, ...bodyLines].join('\n'));
  const bookingHref = `mailto:info@originsradio.com?subject=${subject}&body=${body}`;

  return (
    <PageLayout customBackground={styles.background}>
      <SocialBubbles />
      <main lang={language} className={`${styles.archive} ${styles.directory}`}>
        <Link href={languageHref} prefetch={false}
          onNavigate={event => {
            event.preventDefault();
            const hash = ['#booking', '#roster'].includes(location.hash) ? location.hash : '';
            choose(languageHref + hash);
          }}
          aria-label={language === 'en' ? 'TR · Türkçeye geç' : 'EN · Switch to English'}
          className={styles.language}>
          <Languages size={16} aria-hidden="true" />
          <span>{language === 'en' ? 'TR' : 'EN'}</span>
        </Link>

        <header className={styles.header}>
          <h1 className={styles.title}>
            {hero.titleTop}<br />
            <span>{hero.titleBottom}</span>
          </h1>
          <div className={styles.lead}>
            {hero.paragraphs.map(text => <p key={text}>{text}</p>)}
          </div>
          <ul className={styles.stats}>
            {heroStats.map(({ icon: Icon, label, value }) => (
              <li key={label}><Icon size={15} aria-hidden="true" /><strong>{value}</strong> {label}</li>
            ))}
          </ul>
        </header>

        <section id="booking" tabIndex={-1} className={styles.filters} aria-label={ui.editFilters}>
          <div className={styles.contacts}>
            <a href={bookingHref}>{booking.cta} <ArrowUpRight size={16} aria-hidden="true" /></a>
            <details>
              <summary>{management.title} <ChevronDown size={16} aria-hidden="true" /></summary>
              <div className={styles.management}>
                <h2>{management.heading}</h2>
                {management.paragraphs.map(text => <p key={text}>{text}</p>)}
                <div className={styles.actions}>
                  <a href={management.ctaPrimaryLink}>
                    {management.ctaPrimary} <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                  <a href={management.ctaSecondaryLink}>
                    {management.ctaSecondary} <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </details>
          </div>

          <div className={styles.controls}>
            <div className={styles.search} role="search" aria-label={ui.searchLabel}>
              <Search size={19} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                aria-label={ui.searchLabel}
                aria-controls="roster"
                aria-keyshortcuts="Control+K Meta+K"
                autoComplete="off"
                maxLength={100}
                placeholder={ui.searchPlaceholder}
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    document.getElementById('roster')?.focus();
                  }
                }}
              />
              {searchTerm ? (
                <button type="button" aria-label={ui.clearSearch}
                  onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }}>
                  <X aria-hidden="true" size={18} />
                </button>
              ) : (
                <kbd aria-hidden="true">
                  Ctrl / ⌘ + K
                </kbd>
              )}
            </div>
            <Link href={residentHref} prefetch={false} aria-current={showFeaturedOnly ? 'true' : undefined}
              onNavigate={event => { event.preventDefault(); choose(residentHref); }}
              title={ui.residentTooltip}
              className={styles.tag}>
              <Star size={16} aria-hidden="true" fill={showFeaturedOnly ? 'currentColor' : 'none'} />
              {ui.showResidentsOnly}
            </Link>
          </div>

          {searchTerm && (
            <a href="#roster" className={styles.skip}>
              {ui.showResults} · {countLabel} <ArrowRight size={16} aria-hidden="true" />
            </a>
          )}
          <nav className={styles.tags} aria-label={ui.filterByVibe}>
            <Link href={allGenresHref} prefetch={false} aria-current={!selectedGenre ? 'true' : undefined}
              onNavigate={event => { event.preventDefault(); choose(allGenresHref); }}
              className={styles.tag}>
              {ui.allGenres}
            </Link>
            {popularGenres.map(genreLink)}
            {remainingGenres.length > 0 && (
              <details className={styles.more} open={remainingGenres.some(tag => tag.name === selectedGenre) || undefined}>
                <summary className={styles.tag}>
                  {ui.otherGenres} ({remainingGenres.length}) <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className={styles.tags}>{remainingGenres.map(genreLink)}</div>
              </details>
            )}
          </nav>
        </section>

        <section id="roster" tabIndex={-1} aria-labelledby="roster-title" className={styles.results}>
          <div className={styles.resultHeading}>
            <h2 id="roster-title" aria-live="polite" aria-atomic="true">
              {[selectedGenre, showFeaturedOnly && ui.residentBadge, countLabel].filter(Boolean).join(' · ')}
            </h2>
            <div className={styles.actions}>
              <a href="#booking">{ui.editFilters}</a>
              {hasFilters && (
                <Link href={resetHref} prefetch={false}
                  onNavigate={event => {
                    event.preventDefault();
                    setSearchTerm('');
                    choose(resetHref);
                    document.getElementById('roster')?.focus({ preventScroll: true });
                  }}>
                  {ui.clearFilters} <X aria-hidden="true" size={14} />
                </Link>
              )}
            </div>
          </div>
          {filters.unknownGenre && <p className={styles.notice}>{ui.unknownGenre}</p>}
          {filteredArtists.length === 0 ? (
            <div className={styles.empty}>
              <Music size={32} aria-hidden="true" />
              <h3>{ui.emptyTitle}</h3>
              <p>{ui.emptyBody}</p>
            </div>
          ) : (
            <ul className={styles.grid} role="list">
              {filteredArtists.map((artist, index) => {
                const initial = Array.from(artist.name.trim())[0] ?? '';
                return (
                <li key={artist.id}>
                  <Link href={artistPath(artist.slug)} prefetch={false}
                    className={`${styles.card}${artist.featured ? ` ${styles.resident}` : ''}`}>
                    <div className={styles.portrait}>
                      {artist.photo_url && (
                        // next/image retries the request after hydration so a 404 that
                        // happened earlier still reaches onError. CSS covers it until then.
                        <Image
                          src={artist.photo_url}
                          alt=""
                          fill
                          unoptimized={!optimizable(artist.photo_url)}
                          sizes="(max-width: 44rem) 50vw, (max-width: 64rem) 33vw, 18rem"
                          loading={index < 4 ? 'eager' : 'lazy'}
                          data-initial={initial}
                          onError={event => { event.currentTarget.hidden = true; }}
                        />
                      )}
                      <span className={styles.initial} aria-hidden="true">{initial}</span>
                      {artist.featured && (
                        <span className={styles.badge}>
                          <Star size={12} fill="currentColor" aria-hidden="true" />
                          {ui.residentBadge}
                        </span>
                      )}
                    </div>
                    <div className={styles.info}>
                      <h3>{artist.name}</h3>
                      {artist.location && (
                        <p className={styles.location}><MapPin size={14} aria-hidden="true" /> {artist.location}</p>
                      )}
                      {artist.genre.length > 0 && (
                        <ul className={styles.genres} role="list">
                          {artist.genre.slice(0, 3).map(name => <li key={name}>{name}</li>)}
                        </ul>
                      )}
                    </div>
                    <span className={styles.profile}>
                      {ui.viewProfile} <ArrowRight size={17} aria-hidden="true" />
                    </span>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </PageLayout>
  );
}
