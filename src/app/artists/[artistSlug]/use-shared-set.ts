import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { readSetCue, type SetCue } from '@/components/music/set-cue'
import { publicCatalogue } from '@/lib/public-catalogue'
import { fetchSharedSet, type visibleSets } from './archive'

function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify)
  window.addEventListener('popstate', notify)
  return () => {
    window.removeEventListener('hashchange', notify)
    window.removeEventListener('popstate', notify)
  }
}

const fragment = () => window.location.hash
const serverFragment = () => ''

// A shared link is an anchor, never a play command. A slow response must not
// scroll the listener away from something they have already started doing.
function useCueFocus(cue: SetCue | null, found: boolean) {
  const handled = useRef<SetCue | null>(null)
  useEffect(() => {
    if (!cue || handled.current === cue) return
    const cancel = () => { handled.current = cue }
    if (found) {
      const card = document.querySelector<HTMLElement>('#sets [data-set-id="' + cue.id + '"]')
      if (!card) return
      cancel()
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: 'center', behavior: 'instant' })
      return
    }
    const gestures = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'focusin']
    for (const event of gestures) window.addEventListener(event, cancel, { passive: true })
    return () => {
      for (const event of gestures) window.removeEventListener(event, cancel)
    }
  }, [cue, found])
}

export function useSharedSet(artistId: string, loaded: ReturnType<typeof visibleSets>, ready: boolean, hasMore: boolean) {
  const hash = useSyncExternalStore(subscribe, fragment, serverFragment)
  const cue = useMemo(() => readSetCue(hash), [hash])
  const listed = !!cue && loaded.some(row => row.id === cue.id)
  const lookup = !!cue && ready && !listed && hasMore
  const shared = useQuery({
    queryKey: ['artist-archive', 'shared-set', artistId, cue?.id],
    enabled: lookup,
    queryFn: ({ signal }) => cue ? fetchSharedSet(publicCatalogue, artistId, cue.id, signal) : null,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  // Keep the extra row outside the paged result so it never changes offsets.
  // When its normal page arrives the existing card takes its natural place.
  const extra = lookup ? shared.data : null
  const found = listed || !!extra
  useCueFocus(cue, found)
  return {
    cue,
    sets: extra ? [...loaded, extra] : loaded,
    unavailable: !!cue && ready && !found && (!lookup || !shared.isPending),
  }
}
