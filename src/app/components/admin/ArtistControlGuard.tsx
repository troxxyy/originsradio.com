'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { getSupabaseClient } from '@/lib/supabase'

type State = 'checking' | 'admin' | 'signed-out' | 'not-admin' | 'not-configured' | 'error'

const messages: Record<Exclude<State, 'admin'>, string> = {
  checking: 'Checking your account…',
  'signed-out': 'Sign in with your admin account to continue.',
  'not-admin': 'This account is not on the admin list.',
  'not-configured': 'Admin access is not configured on the server (MEDIA_ADMIN_USER_IDS).',
  error: 'Could not check your account. Try again.',
}

// Decides what to show. The boundary itself is on the server: /api routes call
// checkAdmin() and database writes are limited by RLS.
export default function ArtistControlGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [state, setState] = useState<State>('checking')

  const check = useCallback(async () => {
    const supabase = getSupabaseClient()
    if (!supabase) return setState('not-configured')
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session || data.session.user.is_anonymous) return setState('signed-out')
      const response = await fetch('/api/admin/session', {
        headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: 'no-store',
      })
      if (response.ok) return setState('admin')
      const { reason } = await response.json()
      setState(reason in messages ? reason : 'error')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    void check()
    const listener = getSupabaseClient()?.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') setState('signed-out')
    })
    return () => listener?.data.subscription.unsubscribe()
  }, [check])

  if (state === 'admin') return <>{children}</>

  const signOut = async () => {
    await getSupabaseClient()?.auth.signOut()
    setState('signed-out')
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-white/10 bg-black/60 p-6 shadow-xl backdrop-blur">
        <h1 className="text-xl font-semibold text-white mb-2">Origins admin</h1>
        <p className="text-sm text-gray-300 mb-4" role="status">{messages[state]}</p>
        {state === 'signed-out' && (
          <Button asChild className="w-full">
            <Link href={`/artist/login?next=${encodeURIComponent(pathname || '/artistcontrolsecret')}`}>Sign in</Link>
          </Button>
        )}
        {state === 'not-admin' && <Button className="w-full" onClick={signOut}>Sign out and switch account</Button>}
        {state === 'error' && <Button className="w-full" onClick={() => { setState('checking'); void check() }}>Try again</Button>}
      </div>
    </main>
  )
}
