import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ADMIN_SESSION_COOKIE, adminReturnPath, combinedAdminIds, verifyAdmin } from './admin-auth-policy'

/** Supabase verifies the access token against Auth; browser claims are not trusted. */
export async function verifyAdminAccessToken(token: string | undefined) {
  return verifyAdmin(token, combinedAdminIds(process.env.MEDIA_ADMIN_USER_IDS, process.env.ORIGINS_ADMIN_USER_IDS), async accessToken => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !key) return null
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    })
    const { data, error } = await client.auth.getUser(accessToken)
    return error ? null : data.user
  })
}

export async function requireAdminPage(path: string) {
  const jar = await cookies()
  const user = await verifyAdminAccessToken(jar.get(ADMIN_SESSION_COOKIE)?.value)
  if (!user) redirect('/artist/admin-login?next=' + encodeURIComponent(adminReturnPath(path)))
  return user
}
