type Analysis = { audioContext: AudioContext | null; analyser: AnalyserNode | null }
const idle: Analysis = { audioContext: null, analyser: null }

// A media element source permanently reroutes the element through Web Audio.
// Keep ordinary station and archive playback on the native media clock. Only
// a mounted visualizer can request the graph, in either order of mounting.
export function createPlayerAnalysis() {
  const listeners = new Set<() => void>()
  let element: HTMLAudioElement | null = null
  let snapshot = idle
  let disconnect: (() => void) | null = null

  function notify() {
    for (const listener of listeners) listener()
  }

  function connect() {
    if (!element || !listeners.size || disconnect) return
    const AudioCtx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const audio = element
    let context: AudioContext | undefined
    try {
      const ctx = new AudioCtx()
      context = ctx
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.85
      analyser.minDecibels = -80
      analyser.maxDecibels = -10
      analyser.connect(ctx.destination)
      const source = ctx.createMediaElementSource(audio)
      source.connect(analyser)

      const resume = () => {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      }
      audio.addEventListener('play', resume)
      document.addEventListener('click', resume)
      document.addEventListener('keydown', resume)
      if (!audio.paused) resume()

      snapshot = { audioContext: ctx, analyser }
      disconnect = () => {
        audio.removeEventListener('play', resume)
        document.removeEventListener('click', resume)
        document.removeEventListener('keydown', resume)
        source.disconnect()
        analyser.disconnect()
        void ctx.close().catch(() => {})
      }
    } catch {
      // A missing or unavailable analyser must not prevent the player mounting.
      void context?.close().catch(() => {})
      return
    }
    notify()
  }

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => idle,
    subscribe(listener: () => void) {
      listeners.add(listener)
      // Wait for transient subscriptions (including Strict Mode's probe)
      // to settle before irreversibly binding a media element.
      if (element) queueMicrotask(connect)
      // Once connected, closing the graph would silence this element. Keep
      // it through route changes until the player releases the element.
      return () => { listeners.delete(listener) }
    },
    attach(audio: HTMLAudioElement) {
      element = audio
      if (listeners.size) queueMicrotask(connect)
      return () => {
        element = null
        if (!disconnect) return
        disconnect()
        disconnect = null
        snapshot = idle
        notify()
      }
    },
  }
}
