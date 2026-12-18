import type { SupabaseClient } from '@supabase/supabase-js'

// Public profile reads and anonymous likes. Callers pass the shared
// publicCatalogue client so this route never starts GoTrue's session manager
// (Firefox can fail on its lock when a profile opens it early). The three RPC
// names and arguments are the same contract as src/app/lib/supabase-utils.ts.
type Client = SupabaseClient | null

function required(client: Client): SupabaseClient {
  if (!client) throw new Error('Likes unavailable')
  return client
}

export async function fetchLikeCount(client: Client, artistId: string): Promise<number> {
  const { data, error } = await required(client).rpc('get_artist_like_count', { artist_uuid: artistId })
  if (error) throw error
  const count = typeof data === 'string' && /^\d+$/.test(data) ? Number(data) : data
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Unexpected like count')
  return count
}

export async function fetchLikeStatus(client: Client, artistId: string, userId: string): Promise<boolean> {
  if (!userId) throw new Error('Likes unavailable')
  const { data, error } = await required(client).rpc('is_artist_liked_by_user', {
    artist_uuid: artistId, user_identifier: userId,
  })
  if (error) throw error
  if (typeof data !== 'boolean') throw new Error('Unexpected like status')
  return data
}

// The server owns the toggle and returns the resulting state. A failure is an
// error, never "not liked", so the UI does not flip or decrement on bad networks.
export async function toggleLike(client: Client, artistId: string, userId: string): Promise<boolean> {
  if (!userId) throw new Error('Likes unavailable')
  const { data, error } = await required(client).rpc('toggle_artist_like', {
    artist_uuid: artistId, user_identifier: userId,
  })
  if (error) throw error
  if (typeof data !== 'boolean') throw new Error('Unexpected like response')
  return data
}

// One view per artist per page load, even with Strict Mode remounts or quick
// back-and-forth navigation between profiles.
const recorded = new Set<string>()

// The schema has no increment RPC, so write with compare-and-set: the update
// only applies while views_count still equals the value just read. A stale SSR
// count, or a concurrent visit, can therefore never overwrite a newer total.
// If a re-read shows no change, the row is not writable for this role (RLS),
// so stop instead of looping.
export async function recordProfileView(client: Client, artistId: string, attempts = 3): Promise<boolean> {
  if (!client || !artistId || recorded.has(artistId)) return false
  recorded.add(artistId)
  let previous: number | null | undefined
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const { data, error } = await client.from('artists').select('views_count').eq('id', artistId).maybeSingle()
      if (error || !data) return false
      const current = (data as { views_count: number | null }).views_count
      if (attempt > 0 && current === previous) return false
      previous = current
      const update = client.from('artists').update({ views_count: (current ?? 0) + 1 }, { count: 'exact' }).eq('id', artistId)
      const { error: writeError, count } = await (current == null ? update.is('views_count', null) : update.eq('views_count', current))
      if (writeError) return false
      if (count) return true
    }
  } catch {
    // Offline or blocked requests must never affect the profile.
  }
  return false
}
