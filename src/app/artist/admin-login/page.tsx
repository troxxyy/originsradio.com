'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { getSupabaseClient } from '@/lib/supabase'
import { adminReturnPath } from '@/lib/admin-auth-policy'
import { establishAdminSession } from '@/lib/admin-session-client'

function AdminLoginForm() {
  const searchParams = useSearchParams()
  const next = adminReturnPath(searchParams?.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function signIn(existing = false) {
    setBusy(true)
    setError(null)
    try {
      const supabase = getSupabaseClient()
      if (!supabase) throw new Error('Admin sign-in is temporarily unavailable.')
      const { data, error: authError } = existing
        ? await supabase.auth.getSession()
        : await supabase.auth.signInWithPassword({ email, password })
      if (authError || !data.session?.access_token) {
        setError(existing ? 'No active account. Sign in below.' : 'Could not sign in. Check your email and password.')
        return
      }
      if (!(await establishAdminSession(data.session.access_token))) {
        setError('This account is not authorized for admin access.')
        return
      }
      // Full navigation ensures the server receives the new HttpOnly cookie.
      window.location.assign(next)
    } catch {
      setError('Admin sign-in is temporarily unavailable. Please try again.')
    } finally {
      setBusy(false)
      setPassword('')
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-black/60 p-6 text-white shadow-xl">
        <p className="text-xs uppercase tracking-widest text-cyan-300">Origins Radio</p>
        <h1 className="text-2xl font-semibold mt-2">Admin access</h1>
        <p className="text-sm text-gray-400 mt-2 mb-6">Sign in with your authorized admin account.</p>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void signIn() }}>
          <label className="block text-sm">Email
            <input className="block w-full mt-2 rounded-md bg-white/10 border border-white/20 p-3" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required />
          </label>
          <label className="block text-sm">Password
            <input className="block w-full mt-2 rounded-md bg-white/10 border border-white/20 p-3" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required />
          </label>
          {error && <p className="text-red-300 text-sm" role="alert">{error}</p>}
          <button className="w-full rounded-md bg-white py-3 font-medium text-black disabled:opacity-50" disabled={busy} type="submit">{busy ? 'Checking…' : 'Sign in'}</button>
        </form>
        <button type="button" className="w-full mt-4 rounded-md border border-white/20 p-3 text-sm disabled:opacity-50" disabled={busy} onClick={() => void signIn(true)}>Continue with current account</button>
      </div>
    </main>
  )
}

export default function AdminLoginPage() {
  return <Suspense fallback={<p className="p-8 text-gray-400">Loading admin sign-in…</p>}><AdminLoginForm /></Suspense>
}
