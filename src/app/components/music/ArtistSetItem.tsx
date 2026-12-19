import { memo, useEffect, useRef, useState } from 'react'
import { Check, Link2, LoaderCircle, MapPin, Pause, Play, RotateCw } from 'lucide-react'
import type { PlayableSet, useSetPlayback } from './playback'
import { setCueHref } from './set-cue'
import WaveformPreview from './WaveformPreview'

const releaseDate = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})

export interface ArtistSetEvent extends PlayableSet {
  date: string
  peaksUrl?: string
  artistPhoto?: string | null
  setNumber?: number | null
  artistLocation?: string | null
}

interface ArtistSetItemProps {
  event: ArtistSetEvent
  current: ReturnType<typeof useSetPlayback> | null
  onToggle: (set: PlayableSet) => void
  /** Shared moment for this one card, already parsed by the page. */
  cueSeconds?: number
  onPlayCue?: (set: ArtistSetEvent, seconds: number) => void
}

// Use the space in the waveform padding and card footer for real 44px
// buttons. The clock stays on the same baseline on desktop and mobile.
const inlineTarget = 'inline-flex items-center gap-1 min-h-11 -my-3.5 rounded-sm text-inherit outline-none '
  + 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 '
  + 'focus-visible:outline-[color:var(--or-accent,#f2ccae)]'

type CopyState = 'idle' | 'copied' | 'manual'

// Copies only on a press. Nothing here touches the clipboard on page load.
function CopyMomentButton({ slug, setId, title, elapsed }: { slug: string, setId: string, title: string, elapsed: number }) {
  const [state, setState] = useState<CopyState>('idle')
  const [manualUrl, setManualUrl] = useState('')
  const [notice, setNotice] = useState('')
  const attempt = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => {
    attempt.current++
    clearTimeout(timer.current)
  }, [])

  async function copy() {
    const path = setCueHref(slug, setId, Math.floor(elapsed))
    if (!path) return
    // A clean link from the origin, never the page's own query or fragment.
    const url = window.location.origin + path
    const id = ++attempt.current
    clearTimeout(timer.current)
    let copied = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        copied = true
      }
    } catch {
      copied = false
    }
    if (id !== attempt.current) return
    if (copied) {
      setManualUrl('')
      setState('copied')
      setNotice('Link copied')
      timer.current = setTimeout(() => { setState('idle'); setNotice('') }, 2500)
    } else {
      setManualUrl(url)
      setState('manual')
      setNotice('Could not copy automatically. The link is shown below the set.')
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className={`${inlineTarget} min-w-11 tabular-nums`}
        aria-label={`Copy link to this moment · ${title} · ${clock(elapsed)}`} title="Copy link to this moment">
        {clock(elapsed)}
        {state === 'copied'
          ? <Check className="shrink-0" size={11} aria-hidden="true" />
          : <Link2 className="shrink-0 opacity-70" size={11} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">{notice}</span>
      {state === 'manual' && manualUrl && (
        <input readOnly value={manualUrl} aria-label={`Link to this moment · ${title}`}
          onFocus={focus => focus.currentTarget.select()}
          className="order-last basis-full min-h-11 w-full min-w-0 truncate rounded-sm bg-transparent text-xs text-white/80 select-all outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--or-accent,#f2ccae)]" />
      )}
    </>
  )
}

function clock(seconds: number) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--'
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function ArtistSetItem({ event, current, onToggle, cueSeconds, onPlayCue }: ArtistSetItemProps) {
  // The uploader saves a calendar date, not an instant in the listener's zone.
  const release = event.date && new Date(event.date)
  const dateLabel = release && Number.isFinite(release.getTime()) ? releaseDate.format(release) : null
  const elapsed = current?.elapsed ?? 0
  const duration = current?.duration || event.duration
  const canSeek = !!current && !current.error && current.duration > 0
  const progress = duration > 0 ? Math.min(100, elapsed / duration * 100) : 0
  const action = current?.error ? 'Retry set' : current?.isLoading ? 'Cancel loading'
    : current?.isPlaying ? 'Pause set' : current ? 'Resume set' : 'Play set'
  const status = current?.error || (current?.isLoading ? 'Loading…' : current?.isPlaying ? 'Playing' : 'Paused')
  const slug = event.artistSlug?.trim()
  const canShare = !!slug && !!current && !current.error && !current.isLoading && elapsed >= 1
    && setCueHref(slug, event.id, Math.floor(elapsed)) != null
  const cue = cueSeconds != null && Number.isFinite(cueSeconds) ? Math.floor(cueSeconds) : null
  const showCue = !!onPlayCue && cue != null && cue >= 1 && !(duration > 0 && cue >= duration)

  return (
    <article aria-label={event.title} aria-current={current ? 'true' : undefined} data-set-id={event.id} tabIndex={-1}
      className={`rounded-2xl p-4 sm:p-5 border transition-colors outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--or-accent,#f2ccae)] ${current
        ? 'bg-black/55 border-[rgb(242_204_174/0.6)]' : 'bg-black/40 border-white/10 hover:bg-black/50'}`}>
      <div className="flex items-center gap-3 sm:gap-4 mb-3">
        <button type="button" aria-label={`${action} · ${event.title}`} title={action} onClick={() => onToggle(event)}
          className="relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border border-white/20 bg-white/10">
          {event.artistPhoto && (
            // A missing photo leaves the quiet tile behind the play icon, with no retries.
            <img src={event.artistPhoto} alt="" className="w-full h-full object-cover text-transparent" loading="lazy"
              onError={error => { error.currentTarget.hidden = true }} />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white hover:bg-black/70">
            {current?.isLoading ? <LoaderCircle className="motion-safe:animate-spin" size={20} aria-hidden="true" />
              : current?.error ? <RotateCw size={20} aria-hidden="true" />
              : current?.isPlaying ? <Pause size={20} fill="currentColor" aria-hidden="true" />
              : <Play size={20} fill="currentColor" aria-hidden="true" />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-white font-semibold text-sm sm:text-base min-w-0 break-words">{event.title}</h3>
            {event.setNumber != null && (
              <span className="text-xs px-1.5 py-0.5 bg-white/10 text-white/80 rounded-md font-mono tracking-tight">
                #{event.setNumber}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
            <span>{event.artist}</span>
            {event.artistLocation && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="shrink-0" size={13} aria-hidden="true" /> {event.artistLocation}
              </span>
            )}
            {dateLabel && <time dateTime={event.date}>{dateLabel}</time>}
          </div>
        </div>
      </div>

      <div className="mb-2 rounded-xl bg-black/30 border border-white/10 p-3 sm:p-4 focus-within:outline focus-within:outline-2 focus-within:outline-[color:var(--or-accent,#f2ccae)]">
        <WaveformPreview
          audioUrl={event.audioUrl}
          peaksUrl={event.peaksUrl}
          className="h-11 md:h-14"
          height="100%"
          progress={progress}
          interactive={canSeek}
          onSeek={canSeek ? percentage => current.seekSet(event.id, percentage) : undefined}
          variant="transparent"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-4 text-xs text-white/80 tabular-nums">
        {canShare && slug
          ? <CopyMomentButton slug={slug} setId={event.id} title={event.title} elapsed={elapsed} />
          : <span>{clock(elapsed)}</span>}
        {showCue && onPlayCue && cue != null && (
          <button type="button" onClick={() => onPlayCue(event, cue)} className={`${inlineTarget} underline underline-offset-2 decoration-white/30`}
            aria-label={`Play from ${clock(cue)} · ${event.title}`}>
            Play from {clock(cue)}
          </button>
        )}
        {current && (
          <span className={`flex-auto text-center ${current.error ? 'text-[color:var(--or-alert,#ffb5a8)]' : 'text-[color:var(--or-accent,#f2ccae)]'}`}>
            {status}
          </span>
        )}
        <span className="ml-auto">{clock(duration)}</span>
      </div>
    </article>
  )
}

export default memo(ArtistSetItem)
