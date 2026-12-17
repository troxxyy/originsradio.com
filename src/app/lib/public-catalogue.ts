import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

// The public programme is identical for visitors and signed-in artists.
// Supplying an external token callback skips GoTrue's session manager, and
// returning null makes the SDK use its anonymous key for each public read.
// Never import the authenticated client into this module.
export const publicCatalogue = url && key
  ? createClient(url, key, { accessToken: async () => null })
  : null
