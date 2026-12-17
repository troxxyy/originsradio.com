'use client'

import { useSyncExternalStore } from 'react'
import { buildProxiedUrl } from '@/lib/audioProxy'
import { createPlayer } from './player-controller'

export type { PlayableSet } from './player-controller'

// The provider mounts the player once, above all public routes. Every control
// uses this same store, including artist pages loaded through client navigation.
export const player = createPlayer(buildProxiedUrl)

export function usePlayerState() {
  return useSyncExternalStore(player.subscribe, player.getSnapshot, player.getServerSnapshot)
}

export function useSetPlayback() {
  const state = usePlayerState()
  return {
    activeSetId: state.set?.id ?? null,
    isPlaying: !!state.set && state.phase === 'playing',
    isLoading: !!state.set && state.phase === 'loading',
    elapsed: state.elapsed,
    duration: state.duration,
    error: state.set ? state.error : null,
    toggleSet: player.toggleSet,
    seekSet: player.seekSet,
  }
}

const radioSnapshot = () => {
  const state = player.getSnapshot()
  return state.set ? null : state
}

const currentBroadcastId = () => player.getSnapshot().radio?.id ?? null

export function useRadioPlayback() {
  // Programme listings do not need to re-render every second of an archive set.
  const state = useSyncExternalStore(player.subscribe, radioSnapshot, player.getServerSnapshot)
  const radioId = useSyncExternalStore(player.subscribe, currentBroadcastId, () => null)
  return {
    radioId,
    isPlaying: state?.phase === 'playing',
    isLoading: state?.phase === 'loading',
    error: state?.error ?? null,
    toggleRadio: player.toggleRadio,
  }
}
