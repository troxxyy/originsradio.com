import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase'

type Tables = Database['public']['Tables']
type ArtistSet = Pick<Tables['sets']['Row'], 'id' | 'title' | 'release_date' | 'audio_url' | 'peaks_url' | 'set_number' | 'duration'>

const pageSize = 3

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
    .select('id,title,release_date,audio_url,peaks_url,set_number,duration', { count: 'exact' })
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
