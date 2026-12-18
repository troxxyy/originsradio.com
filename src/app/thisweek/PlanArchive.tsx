import Link from 'next/link'
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Language, Night } from './guide'
import { archiveHref, matchGenres, planGenres } from './origins-matches'
import styles from './guide.module.css'

const INDEX = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/thisweek/artist-index'

// Every plan reads the same list of public genre labels. Selections and the
// address of the guide stay out of the request, including the referrer.
async function loadGenres(signal: AbortSignal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = window.setTimeout(abort, 4000)
  try {
    const response = await fetch(INDEX, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
    })
    if (!response.ok) throw new Error('Could not read archive genres')
    const result: { genres?: unknown } | null = await response.json()
    if (!Array.isArray(result?.genres)) throw new Error('Missing archive genres')
    return result.genres
  } finally {
    window.clearTimeout(timer)
    signal.removeEventListener('abort', abort)
  }
}

// Mounted only while the plan is open. An unavailable index never blocks
// calendar export and can be requested again on the next visit.
export function PlanArchive({ nights, lang }: { nights: Night[]; lang: Language }) {
  const wanted = useMemo(() => planGenres(nights), [nights])
  const { data } = useQuery({
    queryKey: ['public-archive-genres'],
    queryFn: ({ signal }) => loadGenres(signal),
    enabled: wanted.length > 0,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  const genres = matchGenres(wanted, data)
  if (!genres.length) return null
  return (
    <p className={styles.planArchive}>
      <span>{lang === 'tr' ? 'Arşivde keşfet' : 'Explore in the archive'}</span>
      {genres.map(genre => (
        <Link key={genre} href={archiveHref(genre, lang)} prefetch={false}>{genre}</Link>
      ))}
    </p>
  )
}
