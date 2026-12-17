import { useEffect } from 'react'
import { player } from './playback'
import type { PlayerState } from './player-controller'

// Leave OS controls alone until the listener has started playback. Browsers
// implement different subsets of the Media Session actions.
export function usePlayerSession(state: PlayerState) {
  const source = state.phase === 'idle' ? null : state.set ?? state.radio
  const isSet = !!state.set
  useEffect(() => {
    const session = navigator.mediaSession
    if (!session || !source) return
    if (typeof MediaMetadata !== 'undefined') {
      session.metadata = new MediaMetadata({ title: source.title, artist: source.artist, album: 'Origins Radio' })
    }
    const actions: MediaSessionAction[] = []
    function handle(action: MediaSessionAction, callback: MediaSessionActionHandler) {
      try {
        session.setActionHandler(action, callback)
        actions.push(action)
      } catch { /* Optional action. */ }
    }

    handle('pause', player.pause)
    handle('play', () => {
      const current = player.getSnapshot()
      if (current.phase === 'playing' || current.phase === 'loading') return
      if (current.set) player.toggleSet(current.set)
      else player.toggleRadio()
    })
    if (isSet) {
      const seek = ({ action, seekOffset = 10, seekTime }: MediaSessionActionDetails) => {
        const { set, duration, elapsed } = player.getSnapshot()
        if (!set || duration <= 0) return
        const position = seekTime ?? (action === 'seekbackward' ? elapsed - seekOffset : elapsed + seekOffset)
        player.seekSet(set.id, position / duration * 100)
      }
      handle('seekbackward', seek)
      handle('seekforward', seek)
      handle('seekto', seek)
    }
    return () => {
      for (const action of actions) session.setActionHandler(action, null)
      session.metadata = null
      session.playbackState = 'none'
    }
  }, [source, isSet])

  useEffect(() => {
    const session = navigator.mediaSession
    if (source && session) session.playbackState = state.phase === 'playing' ? 'playing' : 'paused'
  }, [source, state.phase])
}
