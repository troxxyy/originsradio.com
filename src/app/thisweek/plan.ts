import { listedTimes, type Night } from './guide'

// Marked nights stay in this browser only: a short list of listing ids,
// never titles, search text or anything that leaves the device.
export const PLAN_KEY = 'origins-radio:thisweek-plan'
export const MAX_PICKS = 60
const ID = /^[\w-]{1,80}$/

export function parsePicks(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw || raw.length > 6000) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(value)) return []
  const ids: string[] = []
  for (const id of value) if (typeof id === 'string' && ID.test(id) && !ids.includes(id)) ids.push(id)
  return ids.slice(-MAX_PICKS)
}

// A full plan refuses a new id instead of silently dropping an older mark.
export function togglePick(picks: readonly string[], id: string): string[] {
  if (!ID.test(id)) return [...picks]
  if (picks.includes(id)) return picks.filter(p => p !== id)
  return picks.length < MAX_PICKS ? [...picks, id] : [...picks]
}

// Ids that are not in the current data are kept: a partial scrape, another
// city or the next week must not erase what the visitor marked.
export function pickedNights(picks: readonly string[], nights: readonly Night[]) {
  const wanted = new Set(picks)
  const found = new Map<string, Night>()
  for (const night of nights) if (wanted.has(night.id) && !found.has(night.id)) found.set(night.id, night)
  const order = (night: Night) => night.date + 'T' + (listedTimes(night)[0] ?? '99:99')
  return {
    nights: Array.from(found.values()).sort((a, b) => order(a).localeCompare(order(b)) || a.id.localeCompare(b.id)),
    missing: picks.filter(id => !found.has(id)).length,
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type StorageChange = Pick<StorageEvent, 'key' | 'storageArea'>
type EventsLike = {
  addEventListener(type: 'storage', listener: (event: StorageChange) => void): void
  removeEventListener(type: 'storage', listener: (event: StorageChange) => void): void
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i])

// Replays this tab's changes since `base` (the last list it read or saved)
// onto the list stored now, so marks another tab made meanwhile survive. A
// full plan refuses this tab's new ids, as togglePick does.
function rebase(stored: readonly string[], base: readonly string[], mine: readonly string[]) {
  const next = stored.filter(id => mine.includes(id) || !base.includes(id))
  for (const id of mine) if (!base.includes(id) && !next.includes(id) && next.length < MAX_PICKS) next.push(id)
  return next
}

// One storage listener serves every subscriber and is removed with the last
// one. While nobody listens the list is read again on the next subscribe, so
// a change made in another tab meanwhile is found on return. Every change
// reads the stored list first and applies only this tab's adds and removes
// to it. When storage cannot be read or saved, marks stay in memory for this
// tab and are merged the same way once it works again.
export function createPickStore(
  getStorage: () => StorageLike | null | undefined,
  getEvents: () => EventsLike | null | undefined = () => null,
) {
  let picks: string[] | null = null
  let base: string[] = []
  let saved = true
  let events: EventsLike | null = null
  const listeners = new Set<() => void>()
  const attempt = <T>(get: () => T) => {
    try {
      return get() ?? null
    } catch {
      return null
    }
  }
  const storage = () => attempt(getStorage)
  const notify = () => listeners.forEach(listener => listener())
  const sync = (mine: string[], save: boolean) => {
    const area = storage()
    const stored = area && attempt(() => parsePicks(area.getItem(PLAN_KEY)))
    let next = mine
    if (stored) {
      next = rebase(stored, base, mine)
      base = stored
    }
    if (!picks || !same(picks, next)) picks = next
    saved = !!stored && same(picks, base)
    // A read can fail even when writing would succeed. Never overwrite
    // unseen marks in that case. Keep our changes in memory for the next try.
    if (!save || !area || !stored || saved) return
    try {
      if (picks.length) area.setItem(PLAN_KEY, JSON.stringify(picks))
      else area.removeItem(PLAN_KEY)
      base = picks
      saved = true
    } catch {
      saved = false
    }
  }
  const read = () => {
    if (!picks) sync([], false)
    return picks as string[]
  }
  const refresh = () => {
    if (!picks) return void read()
    const before = picks
    const wasSaved = saved
    sync(picks, false)
    if (picks !== before || saved !== wasSaved) notify()
  }
  const onStorage = (event: StorageChange) => {
    // Another key, or sessionStorage and other areas, is not the plan.
    if (event.key !== null && event.key !== PLAN_KEY) return
    const area = storage()
    if (area && event.storageArea === area) refresh()
  }
  const change = (next: string[]) => {
    sync(next, true)
    notify()
  }
  return {
    getSnapshot: read,
    // False when the list could not be read or saved in this browser.
    isSaved: () => saved,
    subscribe(listener: () => void) {
      listeners.add(listener)
      if (listeners.size === 1) {
        refresh()
        events = attempt(getEvents)
        events?.addEventListener('storage', onStorage)
      }
      return () => {
        if (!listeners.delete(listener) || listeners.size) return
        events?.removeEventListener('storage', onStorage)
        events = null
      }
    },
    toggle(id: string) {
      const current = read()
      const next = togglePick(current, id)
      if (!same(current, next)) change(next)
    },
    // Removes the marks this tab shows; one another tab just added stays.
    clear: () => {
      read()
      change([])
    },
  }
}
