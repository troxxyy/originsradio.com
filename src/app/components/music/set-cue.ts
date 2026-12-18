// A shareable minute inside an archived set: /artists/<slug>#set=<uuid>&t=<s>.
// The fragment never reaches the server and only selects a position; playback
// still waits for the listener's own gesture.

export type SetCue = { id: string; seconds: number }

const MAX_SECONDS = 86_399
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const CUE = new RegExp(`^#set=(${UUID})&t=(0|[1-9][0-9]{0,4})$`, 'i')
const ID = new RegExp(`^${UUID}$`, 'i')
// Control, invisible formatting and lone surrogate code points.
const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}]/u

export function readSetCue(hash: string): SetCue | null {
  const match = typeof hash === 'string' ? CUE.exec(hash) : null
  if (!match) return null
  const seconds = Number(match[2])
  return seconds <= MAX_SECONDS ? { id: match[1].toLowerCase(), seconds } : null
}

export function setCueHref(slug: string, id: string, seconds: number): string | null {
  if (typeof slug !== 'string' || !slug.trim() || slug === '.' || slug === '..' ||
    /[/\\]/.test(slug) || UNSAFE.test(slug)) return null
  if (typeof id !== 'string' || !ID.test(id)) return null
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return null
  const whole = Math.floor(seconds)
  if (whole > MAX_SECONDS) return null
  return `/artists/${encodeURIComponent(slug)}#set=${id.toLowerCase()}&t=${whole}`
}
