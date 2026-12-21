import { z } from 'zod'

export const BOOKING_EMAIL = 'info@originsradio.com'
export const bookingKinds = ['night', 'artist'] as const
export type BookingKind = (typeof bookingKinds)[number]
export type BookingLanguage = 'tr' | 'en'

export const istanbulDay = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(now)

const line = (max: number) => z.string().trim().max(max).transform(value => value.replace(/[\r\n\t]+/g, ' '))
const optional = (max: number) => line(max).optional().transform(value => value || null)

function realDay(value: string) {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const bookingSchema = z.object({
  kind: z.enum(bookingKinds),
  lang: z.enum(['tr', 'en']),
  artistSlug: optional(120),
  city: line(80).pipe(z.string().min(2)),
  // Empty means the date is still open.
  date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(realDay)]).transform(value => value || null),
  venue: optional(120),
  capacity: z.union([z.literal(''), z.coerce.number().int().min(1).max(200000)]).optional().transform(value => value || null),
  genre: optional(120),
  budget: optional(80),
  notes: z.string().trim().max(2000).optional().transform(value => value || null),
  name: line(120).pipe(z.string().min(2)),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email()),
  phone: optional(40),
  consent: z.literal(true),
}).superRefine((value, context) => {
  if (value.kind === 'artist' && !value.artistSlug) context.addIssue({ code: 'custom', path: ['artistSlug'], message: 'required' })
  if (value.date && value.date < istanbulDay()) context.addIssue({ code: 'custom', path: ['date'], message: 'past' })
})

export type BookingRequest = z.output<typeof bookingSchema>

// Plain text only, so nothing a visitor types can become markup in an inbox.
export function teamEmail(request: BookingRequest, artistName: string | null) {
  const rows: [string, string | number | null][] = [
    ['Talep', request.kind === 'artist' ? 'Origins sanatçısı istiyor' : 'Gecesine sanatçı arıyor'],
    ['Sanatçı', artistName], ['Şehir', request.city], ['Tarih', request.date ?? 'Henüz belli değil'],
    ['Mekân', request.venue], ['Kapasite', request.capacity], ['Tür', request.genre], ['Bütçe', request.budget],
    ['Not', request.notes], ['Ad', request.name], ['E-posta', request.email], ['Telefon', request.phone],
  ]
  return {
    subject: `Booking: ${artistName ?? request.city} · ${request.date ?? 'tarih açık'}`,
    text: rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n'),
  }
}

// Sent to an address nobody has verified yet, so it repeats none of the
// free text and cannot be used to pass a message to someone else.
export function receiptEmail(lang: BookingLanguage) {
  return lang === 'en'
    ? { subject: 'We received your booking request', text: `Hi,\n\nWe received your booking request at Origins Radio. We will reply to this address after reading it. This message does not confirm a booking.\n\nIf you did not send a request, you can ignore this email.\n\nOrigins Radio\n${BOOKING_EMAIL}` }
    : { subject: 'Booking talebini aldık', text: `Merhaba,\n\nOrigins Radio'ya gönderdiğin booking talebi bize ulaştı. Okuyup bu adrese döneceğiz. Bu mesaj rezervasyon onayı değildir.\n\nTalebi sen göndermediysen bu e-postayı dikkate alma.\n\nOrigins Radio\n${BOOKING_EMAIL}` }
}
