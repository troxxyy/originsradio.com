import Link from 'next/link'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowRight, Bookmark, ChevronDown, X } from 'lucide-react'
import { buildCalendar, checkPlan } from './calendar'
import { formatDay, guideUrl, listedTimes, type Language, type Night } from './guide'
import { PlanArchive } from './PlanArchive'
import { createPickStore, MAX_PICKS, pickedNights } from './plan'
import styles from './guide.module.css'

const store = createPickStore(
  () => typeof window === 'undefined' ? null : window.localStorage,
  () => typeof window === 'undefined' ? null : window,
)
const none: string[] = []

// The server and the first client render have no marks, so hydration matches.
function usePicks() {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => none)
}

// Each row reads only its own state, so a change re-renders the rows it affects.
export function PickButton({ night, lang }: { night: Night; lang: Language }) {
  const tr = lang === 'tr'
  const state = useSyncExternalStore<'picked' | 'full' | 'open' | null>(store.subscribe, () => {
    const picks = store.getSnapshot()
    return picks.includes(night.id) ? 'picked' : picks.length >= MAX_PICKS ? 'full' : 'open'
  }, () => null)
  if (!state) return null
  const picked = state === 'picked'
  const hint = picked ? (tr ? 'Plandan çıkar' : 'Remove from my plan')
    : state === 'full' ? (tr ? `Plan dolu (${MAX_PICKS} gece). Önce birini çıkar.` : `Plan is full (${MAX_PICKS} nights). Remove one first.`)
    : (tr ? 'Planıma ekle' : 'Add to my plan')
  return (
    <button type="button" className={styles.mark} data-pick={night.id} aria-pressed={picked}
      aria-disabled={state === 'full' || undefined} aria-label={(tr ? 'Planımda: ' : 'In my plan: ') + night.title}
      title={hint} onClick={() => store.toggle(night.id)}>
      <Bookmark size={17} aria-hidden="true" fill={picked ? 'currentColor' : 'none'} />
    </button>
  )
}

// The plan disappears when it is closed while empty. Keep keyboard focus in
// the guide: the marker last removed if it is still listed, else the first one.
function keepFocus(plan: HTMLElement, lastId: string | null) {
  if (!plan.contains(document.activeElement)) return
  const area = plan.parentElement
  const target = (lastId && document.querySelector<HTMLElement>(`[data-pick="${CSS.escape(lastId)}"]`))
    || area?.querySelector<HTMLElement>('[data-pick]')
    || Array.from(area?.querySelectorAll<HTMLElement>('a[href], button') ?? []).find(el => !plan.contains(el))
  target?.focus()
}

function download(nights: Night[], lang: Language) {
  const { text } = buildCalendar(nights, lang, new Date())
  if (!text) return
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = lang === 'tr' ? 'origins-radio-gece-plani.ics' : 'origins-radio-night-plan.ics'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function NightPlan({ nights, lang, onSelect }: { nights: Night[]; lang: Language; onSelect: (night: Night) => void }) {
  const tr = lang === 'tr'
  const picks = usePicks()
  const saved = useSyncExternalStore(store.subscribe, store.isSaved, () => true)
  const [open, setOpen] = useState(false)
  const summary = useRef<HTMLElement>(null)
  const lastRemoved = useRef<string | null>(null)
  // Typing a search re-renders the guide; the plan and its calendar check
  // change only with the marks or the listings.
  const plan = useMemo(() => pickedNights(picks, nights), [picks, nights])
  // One pass serves the counts and the same-start notes; the file text is
  // built only when the calendar is downloaded.
  const calendar = useMemo(() => open ? checkPlan(plan.nights) : null, [open, plan.nights])
  if (!picks.length && !open) return null

  const included = calendar?.included.length ?? 0
  const left = calendar?.skipped.length ?? 0
  const count = plan.nights.length
  const remove = (id: string | null) => {
    lastRemoved.current = id
    if (id) store.toggle(id)
    else store.clear()
    summary.current?.focus()
  }

  return (
    <details className={styles.plan} onToggle={event => {
      const element = event.currentTarget
      if (!element.open && !picks.length) keepFocus(element, lastRemoved.current)
      setOpen(element.open)
    }}>
      <summary ref={summary}>
        <Bookmark size={16} aria-hidden="true" fill="currentColor" />
        {tr ? `Planım · ${picks.length} gece` : `My plan · ${picks.length} ${picks.length === 1 ? 'night' : 'nights'}`}
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      {/* Native details opens before its toggle event. Wait for that event
          before exposing the actions so even a fast removal keeps focus. */}
      {open && <>
        {count > 0 && <ol>
          {plan.nights.map(night => {
            const times = listedTimes(night)
            const time = times.length > 1 ? (tr ? 'Saatler farklı' : 'Times differ') : times[0] ?? (tr ? 'Saat yok' : 'Time TBA')
            // Only verified single starts reach this count of other venues;
            // they may be in another time zone, so it is the same moment.
            const others = calendar?.shared.get(night.id) ?? 0
            const same = !others ? '' : tr ? ` · Aynı anda ${others} mekân daha`
              : ` · Same start at ${others} other ${others === 1 ? 'venue' : 'venues'}`
            return (
              <li key={night.id}>
                <Link href={guideUrl({ lang, city: night.city, date: night.date, secondWeek: false }) + '#night-' + night.id}
                  prefetch={false} onNavigate={event => {
                    event.preventDefault()
                    onSelect(night)
                  }}>
                  <time dateTime={night.date}>{formatDay(night.date, lang, { day: 'numeric', month: 'short' })}</time>
                  <span>{night.title}<small>{time} · {night.city} · {night.venue}{same}</small></span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <button type="button" aria-label={(tr ? 'Plandan çıkar: ' : 'Remove from plan: ') + night.title}
                  onClick={() => remove(night.id)}>
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ol>}
        {!picks.length && <p>{tr ? 'Planın boş. Bir gece eklemek için saatin altındaki simgeye dokun.' : 'Your plan is empty. Select the bookmark under a time to add a night.'}</p>}
        {plan.missing > 0 && <p>{tr
          ? `Kaydettiğin ${plan.missing} gece şu an rehberde yok. Planında saklı kalacak.`
          : `${plan.missing} saved ${plan.missing === 1 ? 'night is' : 'nights are'} outside the current listings. We’ll keep ${plan.missing === 1 ? 'it' : 'them'} in your plan.`}</p>}
        {count > 0 && calendar && <p>
          {included > 0 && (tr ? `${included} geceyi takvime ekleyebilirsin.` : `You can add ${included} ${included === 1 ? 'night' : 'nights'} to your calendar.`)}
          {left > 0 && (tr
            ? ` Duyurudan başlangıç saatini doğrulayamadığımız ${left} gece yalnızca planında kalacak.`
            : ` ${left} ${left === 1 ? 'night stays' : 'nights stay'} in your plan only. We couldn’t confirm ${left === 1 ? 'its start time' : 'their start times'} from the listings.`)}
        </p>}
        {picks.length >= MAX_PICKS && <p>{tr
          ? `${MAX_PICKS} gecelik planın doldu. Yeni bir gece eklemek için birini çıkar.`
          : `Your plan is full at ${MAX_PICKS} nights. Remove one to add another.`}</p>}
        <div className={styles.planActions}>
          {included > 0 && <button type="button" onClick={() => download(plan.nights, lang)}>
            {tr ? 'Takvime al (.ics)' : 'Add to calendar (.ics)'}
          </button>}
          {picks.length > 0 && <button type="button" onClick={() => remove(null)}>{tr ? 'Planı temizle' : 'Clear plan'}</button>}
        </div>
        {count > 0 && <PlanArchive nights={plan.nights} lang={lang} />}
        <p>{saved
          ? (tr ? 'Plan yalnız bu tarayıcıda tutulur.' : 'Your plan is kept in this browser only.')
          : (tr ? 'Planın kaydedilemedi. Sayfayı yenileyene kadar bu sekmede kalır.' : 'Your plan couldn’t be saved. It stays in this tab until you reload.')}</p>
      </>}
    </details>
  )
}
