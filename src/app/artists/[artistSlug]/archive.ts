import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase'

type Tables = Database['public']['Tables']
type ArtistSet = Pick<Tables['sets']['Row'], 'id' | 'title' | 'release_date' | 'audio_url' | 'peaks_url' | 'set_number' | 'duration'>

const pageSize = 3
const setFields = 'id,title,release_date,audio_url,peaks_url,set_number,duration'

// A new release can move the last row of a previous page into the next one.
// Keep the original card in place so loading more never duplicates a control.
export function visibleSets(pages: { items: ArtistSet[] }[]) {
  const unique = new Map<string, ArtistSet>()
  for (const { items } of pages) {
    for (const item of items) {
      if (!unique.has(item.id)) unique.set(item.id, item)
    }
  }
  return [...unique.values()]
}

export async function fetchArtistSetPage(client: SupabaseClient | null, artistId: string, offset: number, signal: AbortSignal) {
  if (!client) throw new Error('Set archive unavailable')
  const { data, count, error } = await client.from('sets')
    .select(setFields, { count: 'exact' })
    .eq('artist_id', artistId)
    .neq('audio_url', '')
    .order('release_date', { ascending: false, nullsFirst: false })
    .order('id')
    .range(offset, offset + pageSize - 1)
    .abortSignal(signal)
  if (error) throw error
  const items = (data ?? []) as ArtistSet[]
  const next = offset + items.length
  return {
    items,
    count,
    nextOffset: items.length === pageSize && (count == null || next < count) ? next : undefined,
  }
}

// A link can point further back than the loaded pages. Read just that row,
// with the same artist and playability filters as the normal archive.
export async function fetchSharedSet(client: SupabaseClient | null, artistId: string, id: string, signal: AbortSignal) {
  if (!client) throw new Error('Set archive unavailable')
  const { data, error } = await client.from('sets')
    .select(`${setFields},artist_id` as const)
    .eq('artist_id', artistId)
    .eq('id', id)
    .neq('audio_url', '')
    .abortSignal(signal)
    .maybeSingle()
  if (error) throw error
  const row = data as (ArtistSet & { artist_id: string }) | null
  if (row?.artist_id !== artistId || row.id !== id || !row.audio_url?.trim()) return null
  return row
}
