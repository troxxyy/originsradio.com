'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import PrivacyPolicyDialog from '@/components/events/PrivacyPolicyDialog'
import styles from './booking.module.css'
import { BOOKING_EMAIL, type BookingKind, type BookingLanguage } from './request'

const copy = {
  tr: {
    title: 'Booking', lead: 'Şehri ve tarihi yaz, gerisini konuşuruz.',
    kinds: { night: 'Geceme sanatçı arıyorum', artist: 'Origins sanatçısı istiyorum' }, kindLabel: 'Ne arıyorsun?',
    artist: 'Sanatçı', choose: 'Sanatçı seç', city: 'Şehir', date: 'Tarih', dateHint: 'Belli değilse boş bırak.',
    more: 'Mekân, tür ve bütçe ekle', venue: 'Mekân', capacity: 'Kapasite', genre: 'Müzik türü', budget: 'Bütçe',
    budgetHint: 'Aralık da yazabilirsin.', notes: 'Not', you: 'Sana nasıl ulaşalım?', name: 'Ad soyad', email: 'E-posta', phone: 'Telefon', optional: 'isteğe bağlı',
    consent: 'Bilgilerimin bu talebi yanıtlamak için kullanılmasını kabul ediyorum.', privacy: 'Gizlilik metni',
    send: 'Talebi gönder', sending: 'Gönderiliyor…', other: 'E-postayla yazmayı tercih edersen:',
    doneTitle: 'Talebin bize ulaştı', done: 'Okuyup yazdığın e-posta adresine döneceğiz. Bu henüz bir rezervasyon onayı değil.', again: 'Yeni talep gönder', roster: 'Sanatçılara dön',
    fields: 'Şu alanları kontrol et:', limit: 'Kısa sürede çok fazla talep geldi. Bize e-postayla yazabilirsin.',
    unavailable: 'Talep gönderilemedi, kaydedilmedi. Biraz sonra yeniden dene veya bize e-posta yaz.', switch: 'EN', switchLabel: 'EN · Switch to English',
  },
  en: {
    title: 'Booking', lead: 'Tell us the city and date. We will take it from there.',
    kinds: { night: 'I need an artist for my night', artist: 'I want an Origins artist' }, kindLabel: 'What are you looking for?',
    artist: 'Artist', choose: 'Choose an artist', city: 'City', date: 'Date', dateHint: 'Leave empty if it is still open.',
    more: 'Add venue, genre and budget', venue: 'Venue', capacity: 'Capacity', genre: 'Genre', budget: 'Budget',
    budgetHint: 'A range is fine.', notes: 'Notes', you: 'How can we reach you?', name: 'Full name', email: 'Email', phone: 'Phone', optional: 'optional',
    consent: 'I agree to my details being used to answer this request.', privacy: 'Privacy policy',
    send: 'Send request', sending: 'Sending…', other: 'Prefer email?',
    doneTitle: 'We have your request', done: 'We will read it and reply to your email address. This is not a booking confirmation yet.', again: 'Send another request', roster: 'Back to artists',
    fields: 'Please check:', limit: 'Too many requests in a short time. You can email us instead.',
    unavailable: 'Your request was not sent or saved. Try again shortly or email us.', switch: 'TR', switchLabel: 'TR · Türkçeye geç',
  },
} as const

type Props = {
  lang: BookingLanguage
  today: string
  roster: { slug: string; name: string; location: string | null }[]
  initial: { kind: BookingKind; artistSlug: string; genre: string }
}
type Problem = { text: string; fields: string[] } | null

export default function BookingForm({ lang, today, roster, initial }: Props) {
  const t = copy[lang]
  const [kind, setKind] = useState<BookingKind>(initial.kind)
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle')
  const [problem, setProblem] = useState<Problem>(null)
  const result = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (status === 'done' || problem) result.current?.focus()
  }, [status, problem])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'sending') return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setStatus('sending')
    setProblem(null)
    try {
      const response = await fetch('/api/booking', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, kind, lang, consent: values.consent === 'on' }),
      })
      if (response.ok) return setStatus('done')
      const body = await response.json().catch(() => ({}))
      const names: Record<string, string> = { artistSlug: t.artist, city: t.city, date: t.date, venue: t.venue, capacity: t.capacity,
        genre: t.genre, budget: t.budget, notes: t.notes, name: t.name, email: t.email, phone: t.phone, consent: t.consent }
      const fields: string[] = (body.fields ?? []).filter((field: string) => names[field])
      setProblem({
        fields,
        text: fields.length ? `${t.fields} ${fields.map(field => names[field]).join(', ')}` : response.status === 429 ? t.limit : t.unavailable,
      })
    } catch {
      setProblem({ text: t.unavailable, fields: [] })
    }
    setStatus('idle')
  }

  const invalid = (name: string) => (problem?.fields.includes(name) ? { 'aria-invalid': true, 'aria-describedby': 'booking-problem' } : {})
  const label = (text: string, optional = false) => <span>{text}{optional && <small> ({t.optional})</small>}</span>
  const query = new URLSearchParams()
  if (lang === 'tr') query.set('lang', 'en')
  if (initial.artistSlug) query.set('artist', initial.artistSlug)
  else if (kind === 'artist') query.set('type', 'artist')
  if (initial.genre) query.set('genre', initial.genre)

  return (
    <main lang={lang} className={styles.page}>
      <Link href={`/booking${query.size ? `?${query}` : ''}`} prefetch={false} className={styles.language} aria-label={t.switchLabel}>{t.switch}</Link>
      {status === 'done' ? (
        <div ref={result} tabIndex={-1} className={styles.done}>
          <h1>{t.doneTitle}</h1>
          <p>{t.done}</p>
          <div className={styles.actions}>
            <button type="button" className={styles.submit} onClick={() => setStatus('idle')}>{t.again}</button>
            <Link href={lang === 'tr' ? '/artists?lang=tr' : '/artists'} prefetch={false}>{t.roster}</Link>
          </div>
        </div>
      ) : (
        <>
          <h1>{t.title}</h1>
          <p className={styles.lead}>{t.lead}</p>
          <form onSubmit={submit} className={styles.form}>
            <fieldset className={styles.kinds}>
              <legend>{t.kindLabel}</legend>
              {(['night', 'artist'] as const).map(value => (
                <label key={value}>
                  <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
                  <span>{t.kinds[value]}</span>
                </label>
              ))}
            </fieldset>

            {kind === 'artist' && (
              <label>{label(t.artist)}
                <select name="artistSlug" required defaultValue={initial.artistSlug} {...invalid('artistSlug')}>
                  <option value="">{t.choose}</option>
                  {roster.map(({ slug, name, location }) => <option key={slug} value={slug}>{location ? `${name} · ${location}` : name}</option>)}
                </select>
              </label>
            )}
            <div className={styles.pair}>
              <label>{label(t.city)}<input name="city" required minLength={2} maxLength={80} autoComplete="address-level2" {...invalid('city')} /></label>
              <label>{label(t.date)}<input name="date" type="date" min={today} {...invalid('date')} /><small>{t.dateHint}</small></label>
            </div>

            <details open={!!initial.genre || undefined}>
              <summary>{t.more}</summary>
              <div className={styles.pair}>
                <label>{label(t.venue)}<input name="venue" maxLength={120} {...invalid('venue')} /></label>
                <label>{label(t.capacity)}<input name="capacity" type="number" inputMode="numeric" min={1} max={200000} {...invalid('capacity')} /></label>
                <label>{label(t.genre)}<input name="genre" maxLength={120} defaultValue={initial.genre} {...invalid('genre')} /></label>
                <label>{label(t.budget)}<input name="budget" maxLength={80} {...invalid('budget')} /><small>{t.budgetHint}</small></label>
              </div>
              <label>{label(t.notes)}<textarea name="notes" rows={4} maxLength={2000} {...invalid('notes')} /></label>
            </details>

            <h2>{t.you}</h2>
            <label>{label(t.name)}<input name="name" required minLength={2} maxLength={120} autoComplete="name" {...invalid('name')} /></label>
            <div className={styles.pair}>
              <label>{label(t.email)}<input name="email" type="email" required maxLength={200} autoComplete="email" {...invalid('email')} /></label>
              <label>{label(t.phone, true)}<input name="phone" type="tel" maxLength={40} autoComplete="tel" {...invalid('phone')} /></label>
            </div>
            <div className={styles.trap} aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

            <label className={styles.consent}><input name="consent" type="checkbox" required {...invalid('consent')} /><span>{t.consent}</span></label>
            <PrivacyPolicyDialog triggerLabel={t.privacy} variant="ghost" size="sm" buttonClassName={styles.privacy} />

            {problem && <div ref={result} id="booking-problem" tabIndex={-1} role="alert" className={styles.problem}>{problem.text}</div>}
            <button type="submit" className={styles.submit} disabled={status === 'sending'}>{status === 'sending' ? t.sending : t.send}</button>
            <p className={styles.other}>{t.other} <a href={`mailto:${BOOKING_EMAIL}`}>{BOOKING_EMAIL}</a></p>
          </form>
        </>
      )}
    </main>
  )
}
