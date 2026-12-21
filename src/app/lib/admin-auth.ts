import { createClient } from '@supabase/supabase-js'

export type AdminCheck =
  | { ok: true; userId: string }
  | { ok: false; status: 401 | 403 | 503; reason: 'signed-out' | 'not-admin' | 'not-configured' }

// Server-side identity check. The token is verified with Supabase on every
// call, and only the account ids in MEDIA_ADMIN_USER_IDS are accepted.
// Database writes are guarded separately by RLS (public.is_admin()).
export async function checkAdmin(request: Request): Promise<AdminCheck> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) return { ok: false, status: 401, reason: 'signed-out' }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const admins = (process.env.MEDIA_ADMIN_USER_IDS || '').split(',').map(id => id.trim()).filter(Boolean)
  if (!url || !anon || !admins.length) return { ok: false, status: 503, reason: 'not-configured' }
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user || data.user.is_anonymous) return { ok: false, status: 401, reason: 'signed-out' }
  if (!admins.includes(data.user.id)) return { ok: false, status: 403, reason: 'not-admin' }
  return { ok: true, userId: data.user.id }
}
