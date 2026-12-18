'use client'

import { useEffect, useState } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'

export default function SiteInsights() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    // A production build can also run locally, without Vercel's script routes.
    // Check the address in the browser so the root layout stays static.
    const host = window.location.hostname.replace(/\.$/, '')
    if (host === 'localhost' || host.endsWith('.localhost') ||
        host === '[::1]' || host === '0.0.0.0' || /^127(?:\.\d+){3}$/.test(host)) return
    setEnabled(true)
  }, [])

  if (!enabled) return null
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  )
}
