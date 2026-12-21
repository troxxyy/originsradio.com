import { Resend } from 'resend'
import { getPublicArtists } from '@/lib/public-content'
import { getSupabaseAdminClient } from '@/lib/supabase'
import { BOOKING_EMAIL, bookingSchema, receiptEmail, teamEmail } from '../../booking/request'

const FROM = 'OriginsRadio <hello@originsradio.com>'
const MAX_BODY = 12_000
const PER_EMAIL_A_DAY = 3
const TOTAL_AN_HOUR = 30

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && URL.parse(origin)?.host !== request.headers.get('host')) return reply(403, { error: 'invalid' })

  let input: unknown
  try {
    const raw = await request.text()
    if (raw.length > MAX_BODY) return reply(413, { error: 'invalid' })
    input = JSON.parse(raw)
  } catch {
    return reply(400, { error: 'invalid' })
  }
  // A field people never see. Answer as usual so a bot learns nothing.
  if (input && typeof input === 'object' && 'website' in input && input.website) return reply(200, { ok: true })

  const parsed = bookingSchema.safeParse(input)
  if (!parsed.success) {
    return reply(400, { error: 'invalid', fields: [...new Set(parsed.error.issues.map(issue => String(issue.path[0])))] })
  }
  const booking = parsed.data

  let artist: { id: string; name: string } | null = null
  if (booking.kind === 'artist') {
    try {
      artist = (await getPublicArtists()).find(({ slug }) => slug === booking.artistSlug) ?? null
    } catch {
      return reply(503, { error: 'unavailable' })
    }
    if (!artist) return reply(400, { error: 'invalid', fields: ['artistSlug'] })
  }

  const database = getSupabaseAdminClient()
  if (!database) return reply(503, { error: 'unavailable' })
  const since = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString()
  const count = () => database.from('booking_requests').select('id', { count: 'exact', head: true })
  const [mine, all] = await Promise.all([
    count().eq('email', booking.email).gte('created_at', since(24)),
    count().gte('created_at', since(1)),
  ])
  if (mine.error || all.error) {
    console.error('Booking limit check failed', (mine.error ?? all.error)?.code)
    return reply(503, { error: 'unavailable' })
  }
  if ((mine.count ?? 0) >= PER_EMAIL_A_DAY || (all.count ?? 0) >= TOTAL_AN_HOUR) return reply(429, { error: 'limit' })

  const { error } = await database.from('booking_requests').insert({
    kind: booking.kind, lang: booking.lang, artist_id: artist?.id ?? null, artist_name: artist?.name ?? null,
    city: booking.city, event_date: booking.date, venue: booking.venue, capacity: booking.capacity,
    genre: booking.genre, budget: booking.budget, notes: booking.notes,
    name: booking.name, email: booking.email, phone: booking.phone,
  })
  if (error) {
    console.error('Booking request was not saved', error.code)
    return reply(503, { error: 'unavailable' })
  }

  // The request is safe in the admin list from here on. Mail is a courtesy.
  const key = process.env.RESEND_API_KEY
  if (key) {
    const resend = new Resend(key)
    const results = await Promise.allSettled([
      resend.emails.send({ from: FROM, to: [BOOKING_EMAIL], replyTo: booking.email, ...teamEmail(booking, artist?.name ?? null) }),
      resend.emails.send({ from: FROM, to: [booking.email], replyTo: BOOKING_EMAIL, ...receiptEmail(booking.lang) }),
    ])
    results.forEach((result, index) => {
      if (result.status === 'rejected' || result.value.error) console.error('Booking email failed', index ? 'receipt' : 'team')
    })
  } else {
    console.warn('RESEND_API_KEY is missing. Booking emails were not sent.')
  }
  return reply(200, { ok: true })
}
