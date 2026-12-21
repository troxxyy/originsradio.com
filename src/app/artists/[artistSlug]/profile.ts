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

// The database adds one, so a visitor can never write a view count or any
// other artist field directly.
export async function recordProfileView(client: Client, artistId: string): Promise<boolean> {
  if (!client || !artistId || recorded.has(artistId)) return false
  recorded.add(artistId)
  try {
    const { error } = await client.rpc('record_artist_view', { artist_uuid: artistId })
    return !error
  } catch {
    // Offline or blocked requests must never affect the profile.
    return false
  }
}
