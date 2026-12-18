import { memo } from 'react'
import { LoaderCircle, MapPin, Pause, Play, RotateCw } from 'lucide-react'
import { useIsMobile } from '../../hooks/use-mobile'
import type { PlayableSet, useSetPlayback } from './playback'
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
}

function clock(seconds: number) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--'
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

function ArtistSetItem({ event, current, onToggle }: ArtistSetItemProps) {
  const isMobile = useIsMobile()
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

  return (
    <article aria-label={event.title} aria-current={current ? 'true' : undefined}
      className={`rounded-2xl p-4 sm:p-5 border transition-colors ${current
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
          height={isMobile ? 44 : 56}
          progress={progress}
          interactive={canSeek}
          onSeek={canSeek ? percentage => current.seekSet(event.id, percentage) : undefined}
          variant="transparent"
        />
      </div>

      <div className="flex items-start justify-between gap-3 text-xs text-white/80 tabular-nums">
        <span>{clock(elapsed)}</span>
        {current && (
          <span className={current.error ? 'text-center text-[color:var(--or-alert,#ffb5a8)]' : 'text-center text-[color:var(--or-accent,#f2ccae)]'}>
            {status}
          </span>
        )}
        <span>{clock(duration)}</span>
      </div>
    </article>
  )
}

export default memo(ArtistSetItem)
