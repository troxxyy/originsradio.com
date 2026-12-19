'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LoaderCircle, Pause, Play, Radio, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { useWebHaptics } from 'web-haptics/react'
import { useAudioVisualizer } from '@/contexts/AudioVisualizerContext'
import { useCurrentRadioSlot } from '@/hooks/use-radio'
import { publicCatalogue } from '@/lib/public-catalogue'
import { latestPlayableSet } from './latest-set'
import { player, usePlayerState } from './playback'
import { broadcastFor } from './player-controller'
import { usePlayerSession } from './use-player-session'
import styles from './player.module.css'

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export default function MusicPlayer({ children }: PropsWithChildren) {
  const audio = useRef<HTMLAudioElement>(null)
  const { registerAudioElement, setGlobalVolume } = useAudioVisualizer()
  const { trigger } = useWebHaptics()
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem('or_player_muted') === '1' } catch { return false }
  })
  const state = usePlayerState()
  const { radio, set, phase, duration, elapsed, error } = state
  const schedule = useCurrentRadioSlot()
  const scheduled = useMemo(() => broadcastFor(schedule.currentSlot), [schedule.currentSlot])
  const latest = useQuery({
    queryKey: ['sets', 'latest-playable'],
    queryFn: ({ signal }) => latestPlayableSet(publicCatalogue, signal),
    enabled: !schedule.isLoading && !scheduled && !set,
    staleTime: 5 * 60_000,
    retry: 1,
  })

  useEffect(() => {
    const element = audio.current
    if (!element) return
    registerAudioElement(element)
    return player.attach(element)
  }, [registerAudioElement])

  useEffect(() => {
    player.setRadio(scheduled)
  }, [scheduled])

  useEffect(() => {
    setGlobalVolume(muted ? 0 : 1)
  }, [muted, setGlobalVolume])

  usePlayerSession(state)

  const source = set ?? radio ?? latest.data
  const loading = phase === 'loading'
  const busy = loading || phase === 'playing'
  const checking = !source && (schedule.isLoading || latest.isLoading)
  const retry = !source && (schedule.isError || latest.isError)
  const action = error ? 'Retry playback' : loading ? 'Cancel loading' : busy ? 'Pause'
    : retry ? 'Retry loading programme' : !source ? checking ? 'Loading programme' : 'No recording available'
    : radio && !set ? 'Play radio' : set ? 'Play set' : 'Play latest set'
  const label = set ? 'Archive' : radio ? radio.kind === 'stream' ? 'Live' : 'On air' : 'Latest set'
  const profile = source?.artistSlug?.trim()
  const href = !source ? '/radio/schedule'
    : profile && profile !== '.' && profile !== '..' && !/[/\\]/.test(profile)
      ? '/artists/' + encodeURIComponent(profile)
      : null
  const info = (
    <>
      <span className={styles.title} role="status" title={source?.title}>
        {source?.title || (checking ? 'Checking radio…' : retry ? 'Programme unavailable' : 'No broadcast right now')}
      </span>
      <span className={styles.caption}>
        {source && <>
          <span className={styles.label} data-radio={!!radio && !set}>{label}</span>
          <span aria-hidden="true">·</span>
        </>}
        <span className={styles.artist}>{source?.artist || 'Radio schedule'}</span>
      </span>
    </>
  )

  function toggle() {
    trigger('light')
    if (set) player.toggleSet(set)
    else if (radio) player.toggleRadio()
    else if (latest.data) player.toggleSet(latest.data)
    else {
      if (schedule.isError) void schedule.refetch()
      if (latest.isError) void latest.refetch()
    }
  }

  function toggleMute() {
    setMuted(!muted)
    try { localStorage.setItem('or_player_muted', muted ? '0' : '1') } catch { /* Private browsing. */ }
  }

  return (
    <section id="radio-player" aria-label="Origins Radio player" className={styles.player} data-glass-host={children ? "" : undefined}>
      {children}
      <audio ref={audio} preload="none" muted={muted} crossOrigin="anonymous" />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.row}>
        <button type="button" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}
          title={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
        </button>
        {href ? (
          <Link href={href} prefetch={false} className={styles.info}>
            {info}
            {source && <span className="sr-only">Artist profile</span>}
          </Link>
        ) : <div className={styles.info}>{info}</div>}
        {set && radio && (
          <button type="button" className={styles.return} aria-label="Return to radio" title="Return to radio"
            onClick={player.toggleRadio}>
            <Radio size={19} aria-hidden="true" /> <span>Return to radio</span>
          </button>
        )}
        <button type="button" className={styles.play} onClick={toggle} aria-label={action} title={action}
          disabled={!source && (!retry || checking)}>
          {loading || checking ? <LoaderCircle className={styles.spin} aria-hidden="true" size={19} />
            : error || retry ? <RotateCw size={18} aria-hidden="true" />
            : busy ? <Pause size={17} fill="currentColor" aria-hidden="true" />
            : <Play size={17} fill="currentColor" aria-hidden="true" />}
        </button>
      </div>

      {set && duration > 0 && (
        <div className={styles.seek}>
          <span>{clock(elapsed)}</span>
          <input type="range" aria-label="Seek in current set" min={0} max={duration} step="1"
            value={Math.min(elapsed, duration)} aria-valuetext={clock(elapsed) + ' of ' + clock(duration)}
            onChange={event => player.seekSet(set.id, event.currentTarget.valueAsNumber / duration * 100)} />
          <span>{clock(duration)}</span>
        </div>
      )}
    </section>
  )
}
