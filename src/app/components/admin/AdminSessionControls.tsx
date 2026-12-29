'use client'

import { useEffect, useState } from 'react'
import { getSupabaseClient } from '@/lib/supabase'
import { clearAdminSession, establishAdminSession } from '@/lib/admin-session-client'

export default function AdminSessionControls({ email }: { email?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    const supabase = getSupabaseClient()
    if (!supabase) return
    // Supabase auth callbacks must not await Supabase operations themselves.
    let active = true
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== 'TOKEN_REFRESHED' && event !== 'SIGNED_OUT' && event !== 'SIGNED_IN') return
      setTimeout(() => {
        if (!active) return
        if (!session) {
          void clearAdminSession().finally(() => window.location.assign('/artist/admin-login'))
        } else {
          void establishAdminSession(session.access_token).then(ok => {
            if (!ok) window.location.assign('/artist/admin-login')
          }).catch(() => { /* server will revalidate at the next navigation */ })
        }
      }, 0)
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  async function signOut() {
    setBusy(true)
    setError(false)
    try {
      if (!(await clearAdminSession())) throw new Error('Could not end admin session.')
      await getSupabaseClient()?.auth.signOut()
      window.location.assign('/artist/admin-login')
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-4 px-4 py-3 text-sm text-white border-b border-white/10 bg-black">
      <span className="text-gray-400">{email || 'Admin account'}</span>
      {error && <span role="alert" className="text-red-300">Try signing out again.</span>}
      <button type="button" onClick={() => void signOut()} disabled={busy} className="rounded border border-white/20 px-3 py-1.5 disabled:opacity-50">Sign out</button>
    </div>
  )
}
