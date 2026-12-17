import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlayableSet } from './player-controller'

type Artist = { name: string | null; slug: string | null }
type LatestRow = {
  id: string
  title: string
  audio_url: string
  duration: number | null
  artists: Artist | Artist[] | null
}

export async function latestPlayableSet(client: SupabaseClient | null, signal?: AbortSignal): Promise<PlayableSet | null> {
  if (!client) return null
  const query = client.from('sets')
    .select('id,title,audio_url,duration,artists(name,slug)')
    .neq('audio_url', '')
    .order('release_date', { ascending: false, nullsFirst: false })
    .order('id')
    .limit(1)
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw error
  const row = data?.[0] as LatestRow | undefined
  if (!row?.audio_url?.trim()) return null
  const artist = Array.isArray(row.artists) ? row.artists[0] : row.artists
  return {
    id: row.id,
    title: row.title || 'Latest set',
    audioUrl: row.audio_url.trim(),
    duration: row.duration,
    artist: artist?.name || 'Origins Radio',
    artistSlug: artist?.slug || null,
  }
}
