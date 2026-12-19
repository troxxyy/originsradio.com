import type { CurrentSlot } from '@/lib/radioSchedule'
import type { ScheduleItemWithSet } from '@/lib/radio-schedule-data'

export interface PlayableSet {
  id: string
  title: string
  artist: string
  artistSlug?: string | null
  audioUrl: string
  duration?: number | null
}

export interface Broadcast extends PlayableSet {
  kind: 'stream' | 'scheduled'
  startsAt: number
  endsAt: number
}

export function broadcastFor(slot: CurrentSlot<Pick<ScheduleItemWithSet, 'set'>> | null, now = Date.now()): Broadcast | null {
  if (!slot?.isLiveStream || !(slot.startedAtUtc.getTime() <= now && now < slot.endsAtUtc.getTime())) return null
  const { item } = slot
  const stream = item.streamUrl?.trim()
  const audioUrl = stream || item.set?.audio_url?.trim()
  if (!audioUrl) return null
  return {
    id: item.id,
    title: item.title || 'Origins Radio',
    artist: item.set?.artists?.name || 'Origins Radio',
    artistSlug: item.set?.artists?.slug,
    audioUrl,
    kind: stream ? 'stream' : 'scheduled',
    startsAt: slot.startedAtUtc.getTime(),
    endsAt: slot.endsAtUtc.getTime(),
  }
}

export interface PlayerState {
  radio: Broadcast | null
  set: PlayableSet | null
  phase: 'idle' | 'loading' | 'playing' | 'paused' | 'error'
  elapsed: number
  duration: number
  error: string | null
}

const initial: PlayerState = { radio: null, set: null, phase: 'idle', elapsed: 0, duration: 0, error: null }
const active = (state: PlayerState) => state.phase === 'playing' || state.phase === 'loading'
const onAir = (radio: Broadcast, now: number) => radio.startsAt <= now && now < radio.endsAt
const positive = (value?: number) => Number.isFinite(value) && value > 0 ? value : 0

// One element belongs to the shared layout. Routes can request playback without
// creating a second audio source or depending on the mini player's DOM.
export function createPlayer(resolveUrl: (url: string) => string) {
  let audio: HTMLAudioElement | null = null
  let state = initial
  const listeners = new Set<() => void>()
  let attempt = 0
  let pendingPosition: number | null = null
  // A shared cue may point past the real end. Only that pending cue restarts
  // from the beginning; ordinary scrubs keep their end-of-recording clamp.
  let cueTarget: PlayableSet | null = null
  let watchdog: ReturnType<typeof setTimeout> | null = null

  function update(changes: Partial<PlayerState>) {
    state = { ...state, ...changes }
    listeners.forEach(notify => notify())
  }

  function cancelTimeout() {
    if (watchdog !== null) clearTimeout(watchdog)
    watchdog = null
  }

  function release() {
    attempt++
    cancelTimeout()
    pendingPosition = null
    if (!audio?.hasAttribute('src')) return
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
  }

  function fail(message = 'Playback interrupted. Try again.') {
    release()
    update({ phase: 'error', error: message })
  }

  function buffer() {
    if (!active(state) || watchdog !== null) return
    watchdog = setTimeout(() => fail('Connection timed out. Try again.'), 20_000)
    if (state.phase !== 'loading') update({ phase: 'loading' })
  }

  function playing() {
    // Native media controls can resume a paused recording without calling play
    // through our handler. A released or paused element may emit stale events.
    if (!audio?.hasAttribute('src') || audio.paused || audio.ended || audio.error) return
    if (!active(state) && !(state.phase === 'paused' && state.set)) return
    cancelTimeout()
    if (state.phase !== 'playing') update({ phase: 'playing' })
  }

  // Assign a seek only on a new source, resume or explicit scrub. In particular
  // neither a five-second schedule tick nor a true live feed should be sought.
  function metadata() {
    if (!audio?.hasAttribute('src')) return
    const duration = positive(audio.duration)
    if (!duration) return
    if (state.set && duration !== state.duration) update({ duration })
    if (pendingPosition === null) return
    const position = state.set ? pendingPosition
      : Math.max(0, (Date.now() - state.radio.startsAt) / 1000) % duration
    pendingPosition = null
    const restart = state.set !== null && state.set === cueTarget && position >= duration
    cueTarget = null
    if (restart) {
      try { audio.currentTime = 0 }
      catch { return fail('Could not reach this position. Try again.') }
      update({ elapsed: 0 })
    } else if (position > 0) {
      try { audio.currentTime = Math.min(position, duration) }
      catch { fail('Could not reach this position. Try again.') }
    }
  }

  function start(now = Date.now()) {
    const source = state.set ?? state.radio
    if (!source) return
    if (!state.set && !onAir(state.radio, now)) {
      setRadio(null)
      return
    }
    if (!source.audioUrl?.trim()) return fail('Recording unavailable.')
    const request = ++attempt
    update({ phase: 'loading', error: null })
    buffer()
    if (!audio) return // The layout's client chunk may still be mounting.
    try {
      if (!audio.hasAttribute('src')) {
        pendingPosition = state.set ? state.elapsed : state.radio.kind === 'scheduled' ? 0 : null
        audio.src = resolveUrl(source.audioUrl.trim())
      }
      // Keep play() in the user gesture, even on a cold cache or on iOS.
      audio.play().then(() => {
        if (request === attempt) playing()
      }, () => {
        if (request === attempt) fail()
      })
    } catch {
      if (request === attempt) fail()
    }
  }

  function pause() {
    if (!active(state)) return
    // Some browsers emit waiting immediately before a native pause during a
    // seek. Keep that loaded source for the device's own resume action.
    const keepPosition = state.set && (state.phase === 'playing' || (audio?.paused && positive(audio.duration)))
    attempt++
    cancelTimeout()
    update({ phase: 'paused', error: null })
    // Drop a stream connection on pause. Rejoining the radio always tunes to
    // the current programme time. A paused archive keeps its exact playhead.
    if (keepPosition) audio?.pause()
    else release()
  }

  function setRadio(radio: Broadcast | null) {
    const old = state.radio
    if (old === radio || (old && radio && old.id === radio.id && old.audioUrl === radio.audioUrl &&
      old.kind === radio.kind && old.startsAt === radio.startsAt)) {
      if (old && radio && (old.endsAt !== radio.endsAt || old.title !== radio.title ||
        old.artist !== radio.artist || old.artistSlug !== radio.artistSlug)) update({ radio })
      return
    }
    if (state.set) return update({ radio })
    const follow = active(state)
    release()
    update({ ...initial, radio })
    if (follow && radio) start()
  }

  function toggleRadio() {
    if (!state.radio) return
    const now = Date.now()
    if (!onAir(state.radio, now)) return setRadio(null)
    if (state.set) {
      release()
      update({ ...initial, radio: state.radio })
    }
    if (active(state)) pause()
    else start(now)
  }

  function toggleSet(set: PlayableSet) {
    if (state.set?.id !== set.id || state.set.audioUrl !== set.audioUrl) {
      release()
      update({ ...initial, radio: state.radio, set, duration: positive(set.duration) })
    }
    if (active(state)) pause()
    else start()
  }

  function seekSet(id: string, percentage: number) {
    if (id !== state.set?.id || !state.duration || !Number.isFinite(percentage)) return
    const elapsed = state.duration * Math.max(0, Math.min(100, percentage)) / 100
    if (audio?.hasAttribute('src') && positive(audio.duration)) {
      try { audio.currentTime = elapsed }
      catch { return fail('Could not reach this position. Try again.') }
      pendingPosition = null
    } else pendingPosition = elapsed
    cueTarget = null
    update({ elapsed })
  }

  // Starts an archive recording at a shared position. Call it only from the
  // listener's own gesture: the first play() must stay inside that gesture.
  function playSetAt(set: PlayableSet, seconds: number) {
    const target = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
    if (state.set?.id !== set.id || state.set.audioUrl !== set.audioUrl) {
      release()
      update({ ...initial, radio: state.radio, set, duration: positive(set.duration), elapsed: target })
      cueTarget = state.set
      return start()
    }
    const duration = audio?.hasAttribute('src') ? positive(audio.duration) : 0
    if (audio && duration) {
      const position = target < duration ? target : 0
      try { audio.currentTime = position }
      catch { return fail('Could not reach this position. Try again.') }
      pendingPosition = null
      cueTarget = null
      update({ elapsed: position })
    } else {
      // No metadata yet: one pending seek, consumed when the duration arrives.
      pendingPosition = target
      cueTarget = state.set
      update({ elapsed: target })
    }
    if (!active(state)) start()
  }

  function attach(element: HTMLAudioElement) {
    audio = element
    const onPause = () => {
      if (element.paused && !element.ended && !element.error && element.hasAttribute('src')) pause()
    }
    const onError = () => {
      if (element.error && element.hasAttribute('src')) fail()
    }
    const onEnded = () => {
      if (!element.ended || !element.hasAttribute('src')) return
      if (!state.set && state.radio?.kind === 'stream') return fail()
      release()
      update({ ...initial, radio: state.radio })
    }
    const time = () => {
      if (!state.set || !element.hasAttribute('src') || pendingPosition !== null) return
      const elapsed = positive(element.currentTime)
      if (Math.floor(elapsed) !== Math.floor(state.elapsed)) update({ elapsed })
    }
    const events = { loadedmetadata: metadata, durationchange: metadata, waiting: buffer, playing,
      pause: onPause, ended: onEnded, error: onError, timeupdate: time }
    for (const [name, handler] of Object.entries(events)) element.addEventListener(name, handler)
    if (state.phase === 'loading') start()
    return () => {
      for (const [name, handler] of Object.entries(events)) element.removeEventListener(name, handler)
      release()
      audio = null
      update(initial)
    }
  }

  return {
    attach, setRadio, toggleRadio, toggleSet, playSetAt, seekSet, pause,
    getSnapshot: () => state,
    getServerSnapshot: () => initial,
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => { listeners.delete(notify) }
    },
  }
}
