'use client'

import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react'
import type { GlassOptics } from './liquid-glass/glass-layer'

type Layer = typeof import('./liquid-glass/glass-layer').GlassLayer
const Renderer = createContext<Layer | null>(null)

const chrome: GlassOptics = { shadow: 0, cursorLight: false, light: 0.72, reflection: 0.8, caustic: 0.6 }
const lens: GlassOptics = {
  ...chrome,
  tintColor: '#191414',
  borderColor: '#fff1dd',
  borderAlpha: 0.14,
  bendMode: 'bezel',
  bendDepth: 0.24,
  refraction: 1.1,
  rimShine: 0.35,
  saturation: 1.1,
  dispersion: 0.18,
  mirror: 0,
}

// Decoration only. Navigation and playback never wait for the WebGL chunk.
// The same provider persists across routes, including while audio is playing.
export function OriginsGlassProvider({ children, enabled }: PropsWithChildren<{ enabled: boolean }>) {
  const [layer, setLayer] = useState<Layer | null>(null)
  useEffect(() => {
    if (!enabled || !window.WebGL2RenderingContext) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)')
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection
    let disposed = false
    let cancel: (() => void) | undefined
    const allowed = () => !disposed && !media.matches && !connection?.saveData
    function sync() {
      cancel?.()
      if (!allowed()) return setLayer(null)
      const load = async () => {
        try {
          const { GlassLayer } = await import('./liquid-glass/glass-layer')
          if (allowed()) setLayer(() => GlassLayer)
        } catch { /* Network and script restrictions leave the CSS controls intact. */ }
      }
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(load, { timeout: 1500 })
        cancel = () => window.cancelIdleCallback(id)
      } else {
        const id = window.setTimeout(load, 200)
        cancel = () => window.clearTimeout(id)
      }
    }
    sync()
    media.addEventListener('change', sync)
    connection?.addEventListener('change', sync)
    return () => {
      disposed = true
      cancel?.()
      media.removeEventListener('change', sync)
      connection?.removeEventListener('change', sync)
    }
  }, [enabled])
  return <Renderer.Provider value={enabled ? layer : null}>{children}</Renderer.Provider>
}

// Use as the first child of a positioned, isolated data-glass-host element.
// Only the public home scene has a bounded backdrop. No live frame loop.
export function OriginsGlass({ home = false, interactive = false }: { home?: boolean; interactive?: boolean }) {
  const Layer = useContext(Renderer)
  if (!Layer) return null
  if (home) return (
    <Layer material="clear" backdrop="[data-origins-home]" tint={0.65} blur={7}
      optics={lens} swell={false} pull={false} />
  )
  return <Layer material="tinted" optics={chrome} swell={interactive} pull={false} />
}
