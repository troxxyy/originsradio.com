'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { artistPath, rosterHref, type relatedArtists } from '../roster'
import { fetchArtistSetPage, visibleSets } from './archive'
import { useSharedSet } from './use-shared-set'
import type { SetCue } from '@/components/music/set-cue'
import { fetchLikeCount, fetchLikeStatus, recordProfileView, toggleLike } from './profile'
import styles from '../roster.module.css'
import tone from './profile.module.css'
import type { PublicArtist } from '@/lib/public-content'
import { motion } from 'framer-motion'
import { 
  ArrowLeft, 
  MapPin, 
  ExternalLink, 
  ArrowUpRight,
  Instagram,
  Star,
  Heart,
  Share2,
  Headphones,
  Eye
} from 'lucide-react'
import PageLayout from '@/components/layout/PageLayout'
import ArtistSetItem, { type ArtistSetEvent } from '@/components/music/ArtistSetItem'
import { player, useSetPlayback } from '@/components/music/playback'
// Public reads and anonymous likes need no sign-in: use the shared session-less
// client, never @/lib/supabase or @/hooks/use-supabase (GoTrue's lock in Firefox).
import { publicCatalogue } from '@/lib/public-catalogue'
import { generateUserId } from '@/lib/browser-identity'
import { publicMediaUrl } from '@/lib/media-url'

type Props = { initialArtist: PublicArtist; related: ReturnType<typeof relatedArtists> }

function initials(name: string) {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0] ?? '')
  return letters.join('').toLocaleUpperCase('en-GB') || 'OR'
}

// Subscribe once, below the profile. Progress ticks only update the selected
// card, even after loading another page or returning from a different artist.
function ProfileSetList({ recordings, cue }: { recordings: ArtistSetEvent[]; cue: SetCue | null }) {
  const playback = useSetPlayback()
  return (
    <div className="space-y-4">
      {recordings.map(recording => (
        <ArtistSetItem key={recording.id} event={recording} onToggle={playback.toggleSet}
          cueSeconds={recording.id === cue?.id ? cue.seconds : undefined} onPlayCue={player.playSetAt}
          current={recording.id === playback.activeSetId ? playback : null} />
      ))}
    </div>
  )
}

export default function ArtistDetailClient({ initialArtist: artist, related }: Props) {
  // The server already resolved the canonical profile. Give these narrower
  // paged reads their own cache keys, separate from full admin/catalogue rows.
  const archive = useInfiniteQuery({
    queryKey: ['artist-archive', 'sets', artist.id],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => fetchArtistSetPage(publicCatalogue, artist.id, pageParam, signal),
    getNextPageParam: page => page.nextOffset,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  })
  const loaded = useMemo(() => visibleSets(archive.data?.pages ?? []), [archive.data])
  const { sets, cue, unavailable } = useSharedSet(artist.id, loaded, !!archive.data, archive.hasNextPage)
  const totalSets = archive.data?.pages[0]?.count

  // Anonymous likes: same RPCs and cache keys as the shared hooks. The browser
  // identity is read after hydration and survives blocked storage in memory.
  const queryClient = useQueryClient()
  const [userId, setUserId] = useState('')
  useEffect(() => { setUserId(generateUserId()) }, [])
  const countKey = ['artist-like-count', artist.id]
  const statusKey = ['artist-like-status', artist.id, userId]
  const { data: likeCount } = useQuery({
    queryKey: countKey,
    queryFn: () => fetchLikeCount(publicCatalogue, artist.id),
    enabled: !!publicCatalogue,
    staleTime: 30 * 1000,
    retry: 1,
  })
  const { data: isLiked, isError: likeStatusUnavailable, refetch: checkLike } = useQuery({
    queryKey: statusKey,
    queryFn: () => fetchLikeStatus(publicCatalogue, artist.id, userId),
    enabled: !!publicCatalogue && !!userId,
    staleTime: 30 * 1000,
    retry: 1,
  })

  const computePeaksUrlFromAudio = (audioUrl: string | null | undefined): string | undefined => {
    if (!audioUrl) return undefined
    try {
      const url = new URL(audioUrl)
      const parts = url.pathname.split('/')
      const fileName = parts[parts.length - 1]
      if (!fileName) return undefined
      const base = decodeURIComponent(fileName).replace(/\.[^.]+$/, '')
      return publicMediaUrl('waveforms', `${base}.json`)
    } catch {
      return undefined
    }
  }

  const recordings: ArtistSetEvent[] = sets.map(set => ({
    id: set.id,
    title: set.title || 'DJ set',
    artist: artist.name,
    artistSlug: artist.slug,
    artistPhoto: artist.photo_url,
    artistLocation: artist.location,
    audioUrl: set.audio_url.trim(),
    duration: set.duration,
    date: set.release_date,
    peaksUrl: set.peaks_url || computePeaksUrlFromAudio(set.audio_url),
    setNumber: set.set_number,
  }))

  const socialLinks = Object.entries(artist.social_links ?? {})
    .filter(([platform, url]) => ['instagram', 'soundcloud'].includes(platform) &&
      typeof url === 'string' && /^https?:\/\//i.test(url))

  const bookingMailto = (() => {
    const subject = encodeURIComponent(`DJ booking request - ${artist?.name ?? 'artist'}`)
    const genres = Array.isArray(artist?.genre) && artist?.genre.length > 0 ? artist?.genre.join(', ') : 'open'
    const location = artist?.location ? ` (${artist.location})` : ''
    const body = encodeURIComponent(
      [
        `artist: ${artist?.name ?? ''}${location}`,
        `genre / vibe: ${genres}`,
        '',
        'event date:',
        'venue / city:',
        'set time (warmup / peak / closing):',
        'budget:',
        'notes:',
      ].join('\n')
    )
    return `mailto:info@originsradio.com?subject=${subject}&body=${body}`
  })()

  // Count the visit against the live total, never the server-rendered snapshot.
  useEffect(() => { void recordProfileView(publicCatalogue, artist.id) }, [artist.id])

  const getSocialIcon = (platform: string) => {
    switch (platform) {
      case 'instagram':
        return <Instagram className="w-5 h-5" />
      case 'soundcloud':
        return <ExternalLink className="w-5 h-5" />
      default:
        return <ExternalLink className="w-5 h-5" />
    }
  }

  // A failed portrait falls back to its initials once; no placeholder retries.
  // An error that fired before hydration is caught from the element itself.
  const photoRef = useRef<HTMLImageElement>(null)
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const showPhoto = !!artist.photo_url && failedPhoto !== artist.photo_url
  useEffect(() => {
    const img = photoRef.current
    if (artist.photo_url && img?.complete && img.naturalWidth === 0) setFailedPhoto(artist.photo_url)
  }, [artist.photo_url])

  const [shareMessage, setShareMessage] = useState('')
  const shareProfile = async () => {
    const url = new URL(artistPath(artist.slug), window.location.origin).href
    setShareMessage('')
    try {
      if (navigator.share) await navigator.share({ title: artist.name, url })
      else {
        await navigator.clipboard.writeText(url)
        setShareMessage('Profile link copied')
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setShareMessage(url)
    }
  }

  // One toggle per click: no retries (the RPC is not idempotent), and a ref
  // blocks a second click that lands before the disabled state renders.
  const likeInFlight = useRef(false)
  const toggleLikeMutation = useMutation({
    // A slow background read started before this tap must not revert it.
    onMutate: async () => {
      await Promise.all([statusKey, countKey].map(queryKey => queryClient.cancelQueries({ queryKey })))
    },
    mutationFn: () => toggleLike(publicCatalogue, artist.id, userId),
    retry: 0,
    onSuccess: liked => {
      const before = queryClient.getQueryData<boolean>(statusKey)
      queryClient.setQueryData(statusKey, liked)
      if (before !== undefined && before !== liked) {
        queryClient.setQueryData<number>(countKey, count => count == null ? count : Math.max(0, count + (liked ? 1 : -1)))
      }
    },
    onError: () => {
      // The server may still have applied it: show the stored state, not a guess.
      setShareMessage('Could not confirm your like. Check the status before trying again.')
      void queryClient.invalidateQueries({ queryKey: statusKey })
    },
    onSettled: () => {
      likeInFlight.current = false
      void queryClient.invalidateQueries({ queryKey: countKey })
    },
  })
  const likesReady = !!publicCatalogue && !!userId

  const handleToggleLike = () => {
    if (!likesReady || likeInFlight.current) return
    if (likeStatusUnavailable || isLiked === undefined) {
      void checkLike()
      return
    }
    likeInFlight.current = true
    setShareMessage('')
    toggleLikeMutation.mutate()
  }

  return (
    <PageLayout>
      {/* Warm ink background, shared with the rest of the site */}
      <div className="fixed inset-0 -z-10 pointer-events-none">
        <div className={`absolute inset-0 ${tone.backdrop}`}></div>

        {/* Subtle noise/grain overlay for organic texture */}
        <div className="absolute inset-0 opacity-[0.025] bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMDAiIGhlaWdodD0iMzAwIj48ZmlsdGVyIGlkPSJhIiB4PSIwIiB5PSIwIj48ZmVUdXJidWxlbmNlIGJhc2VGcmVxdWVuY3k9Ii43NSIgc3RpdGNoVGlsZXM9InN0aXRjaCIgdHlwZT0iZnJhY3RhbE5vaXNlIi8+PGZlQ29sb3JNYXRyaXggdHlwZT0ic2F0dXJhdGUiIHZhbHVlcz0iMCIvPjwvZmlsdGVyPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbHRlcj0idXJsKCNhKSIvPjwvc3ZnPg==')]"></div>
      </div>
      

      <main className={`${styles.archive} min-h-screen break-words`} lang="en">
        <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Back Button */}
          <div className="pt-8">
            <Link href="/artists#roster" prefetch={false}
              className="inline-flex items-center gap-3 text-white/80 hover:text-white transition-all duration-200 mb-8 group"
            >
              <div className="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center group-hover:bg-white/20 transition-all">
                <ArrowLeft className="w-5 h-5" />
              </div>
              <span className="font-medium">Back to DJs</span>
            </Link>
          </div>

          {/* Hero Section */}
          <div className="pb-16">
            <motion.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="relative"
            >
              <div className="glass backdrop-blur-sm rounded-3xl overflow-hidden border border-white/10 hover:border-white/20 transition-all duration-200 hover:shadow-[0_0_30px_rgba(255,255,255,0.1)] transform-gpu">
                <div className={`relative w-full h-[500px] sm:h-[600px] lg:h-[700px] overflow-hidden ${tone.portrait}`}>
                  <span aria-hidden="true" className={tone.monogram}>{initials(artist.name)}</span>
                  {showPhoto && (
                    <img
                      ref={photoRef}
                      src={artist.photo_url!}
                      alt={artist.name}
                      className="relative w-full h-full object-cover"
                      style={{ objectPosition: 'center center' }}
                      onError={() => setFailedPhoto(artist.photo_url)}
                    />
                  )}
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  
                  {/* Keep the badge at the top unless the like count needs the space. */}
                  <div className="absolute inset-x-3 min-[360px]:inset-x-4 top-4 flex flex-row-reverse flex-wrap items-start gap-x-2 gap-y-4">
                    <div className={`${styles.enhanced} ml-auto flex gap-2 sm:mt-2 sm:mr-2 sm:gap-3`}>
                      <div className="flex items-center gap-1 sm:gap-2">
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          type="button"
                          aria-label={likeStatusUnavailable ? 'Check like status again' : isLiked ? 'Unlike artist' : 'Like artist'}
                          aria-pressed={isLiked}
                          onClick={handleToggleLike}
                          disabled={!likesReady || (isLiked === undefined && !likeStatusUnavailable) || toggleLikeMutation.isPending}
                          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full backdrop-blur-sm border border-white/20 flex items-center justify-center transition-all touch-manipulation ${
                            isLiked ? tone.liked : 'bg-white/10 text-white hover:bg-white/20'
                          } ${toggleLikeMutation.isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isLiked ? 'fill-current' : ''}`} />
                        </motion.button>
                        {likeCount != null && (
                          <span className="bg-black/70 px-2 sm:px-3 py-1 rounded-full text-white text-xs sm:text-sm font-medium border border-white/20">
                            {likeCount.toLocaleString('en-GB')}
                          </span>
                        )}
                      </div>

                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        type="button"
                        aria-label="Share artist profile"
                        onClick={shareProfile}
                        className="w-10 h-10 sm:w-12 sm:h-12 rounded-full backdrop-blur-sm bg-white/10 border border-white/20 flex items-center justify-center text-white hover:bg-white/20 transition-all touch-manipulation"
                      >
                        <Share2 className="w-4 h-4 sm:w-5 sm:h-5" />
                      </motion.button>
                    </div>

                    {artist.featured && (
                      <motion.div
                        initial={false}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.2, delay: 0.05, ease: "easeOut" }}
                        className="mr-auto z-20"
                      >
                        <div className={`${tone.resident} flex items-center gap-1 rounded-full border-2 px-2 py-3 text-xs font-bold shadow-lg backdrop-blur-sm min-[360px]:gap-2 min-[360px]:px-3 min-[360px]:text-sm min-[390px]:px-6`}>
                          <Star className="w-4 h-4 fill-current" />
                          <span>RESIDENT DJ</span>
                        </div>
                      </motion.div>
                    )}
                  </div>

                  <p role="status" className="absolute bottom-4 right-4 left-4 w-fit max-w-[90%] bg-black/80 rounded-lg p-2 text-sm text-white select-all empty:hidden">
                    {shareMessage}
                  </p>
                </div>

                {/* DJ Info */}
                <div className="p-6 sm:p-8 lg:p-12">
                  <div className={related.length ? 'grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8' : ''}>
                    {/* Main Info */}
                    <div className="lg:col-span-2 min-w-0">
                      <motion.h1
                        initial={false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-4 bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent"
                      >
                        {artist.name}
                      </motion.h1>
                      
                      <motion.div
                        initial={false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.15, delay: 0.02, ease: "easeOut" }}
                        className="flex flex-wrap items-center gap-2 sm:gap-4 mb-6"
                      >
                        {artist.location && (
                          <div className="flex items-center gap-2 text-gray-300 bg-white/5 px-3 sm:px-4 py-2 rounded-full border border-white/10">
                            <MapPin className="w-3 h-3 sm:w-4 sm:h-4" />
                            <span className="font-medium text-sm sm:text-base">{artist.location}</span>
                          </div>
                        )}
                        {artist.views_count != null && (
                          <div className="flex items-center gap-2 text-gray-300 bg-white/5 px-3 sm:px-4 py-2 rounded-full border border-white/10">
                            <Eye aria-hidden="true" className="w-3 h-3 sm:w-4 sm:h-4" />
                            <span className="font-medium text-sm sm:text-base">{artist.views_count.toLocaleString('en-GB')} profile views</span>
                          </div>
                        )}
                      </motion.div>

                      {artist.genre && artist.genre.length > 0 && (
                        <motion.div
                          initial={false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.15, delay: 0.03, ease: "easeOut" }}
                          className="flex flex-wrap gap-3 mb-6"
                        >
                          {[...new Set(artist.genre.filter(Boolean))].map(genre => (
                            <Link key={genre} prefetch={false}
                              href={rosterHref({ genre, resident: false, lang: 'en' })}
                              className={`inline-flex items-center min-h-11 px-4 py-2 bg-white/5 rounded-full text-sm text-white font-medium border border-white/10 backdrop-blur-sm ${tone.genre} transition-colors`}>
                              {genre}
                            </Link>
                          ))}
                        </motion.div>
                      )}

                      <motion.div
                        initial={false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.15, delay: 0.05, ease: "easeOut" }}
                        className="flex flex-col sm:flex-row sm:flex-wrap gap-3 mb-8"
                      >
                        <a
                          href={bookingMailto}
                          className={`inline-flex items-center justify-center px-7 py-3 rounded-full font-semibold transition-colors ${tone.book}`}
                        >
                          book this DJ
                        </a>
                        <Link href="/artists#booking" prefetch={false}
                          className="inline-flex items-center justify-center px-7 py-3 rounded-full bg-white/5 border border-white/15 text-white font-semibold hover:bg-white/10 transition-colors">
                          browse by genre
                        </Link>
                        {sets.length > 0 && (
                          <a href="#sets" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-white/5 border border-white/15 text-white font-semibold hover:bg-white/10 transition-colors">
                            <Headphones aria-hidden="true" size={18} /> Listen to sets
                          </a>
                        )}
                      </motion.div>

                      {artist.bio && (
                        <motion.p
                          initial={false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.15, delay: 0.06, ease: "easeOut" }}
                          className="text-gray-300 text-lg leading-relaxed mb-6"
                        >
                          {artist.bio}
                        </motion.p>
                      )}

                      {/* Social Links */}
                      {socialLinks.length > 0 && (
                        <motion.div
                          initial={false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.15, delay: 0.1, ease: "easeOut" }}
                          className="flex gap-3"
                        >
                          {socialLinks.map(([platform, url]) => (
                              <motion.a
                                key={platform}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                href={url}
                                aria-label={platform === 'instagram' ? 'Instagram' : 'SoundCloud'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-3 bg-white/10 border border-white/20 rounded-xl text-white hover:bg-white/20 transition-all"
                              >
                                {getSocialIcon(platform)}
                              </motion.a>
                            ))}
                        </motion.div>
                      )}
                    </div>

                    {related.length > 0 && (
                      <aside aria-labelledby="related-title" className="glass rounded-2xl p-5 self-start">
                        <h2 id="related-title" className="text-xl font-semibold text-white">Shared genres</h2>
                        <ul className="mt-3 divide-y divide-white/10">
                          {related.map(other => (
                            <li key={other.slug}>
                              <Link href={artistPath(other.slug)} prefetch={false}
                                className={`flex items-center justify-between gap-3 py-3 text-white transition-colors ${tone.related}`}>
                                <span className="min-w-0 font-semibold">
                                  {other.name}
                                  <span className="block text-sm font-normal text-gray-300">{other.genres.join(' · ')}</span>
                                </span>
                                <ArrowUpRight size={16} className="shrink-0" aria-hidden="true" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </aside>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          <section id="sets" aria-labelledby="sets-title" className="pb-12 sm:pb-16 scroll-mt-28" tabIndex={-1}>
            <div className="flex items-center gap-3 sm:gap-4 mb-6 sm:mb-8">
              <div className={`w-1 h-6 sm:h-8 rounded-full ${tone.rule}`} />
              <h2 id="sets-title" className="text-2xl sm:text-3xl font-bold text-white">DJ sets</h2>
              <div className="flex-1 h-px bg-gradient-to-r from-white/20 to-transparent" />
              <span role="status" className="text-sm text-gray-300">
                {totalSets != null && totalSets > 0 && `${sets.length} of ${totalSets}`}
              </span>
            </div>
            <noscript><p className="text-gray-300">Enable JavaScript to load and play DJ sets.</p></noscript>
            {archive.isPending && <p className={`${styles.enhanced} text-gray-300`} role="status">Loading DJ sets…</p>}
            {archive.isSuccess && !sets.length && (
              <p className="text-gray-300">
                No sets have been published here yet.{' '}
                <Link href="/radio/schedule" prefetch={false} className="underline underline-offset-4">Explore the radio schedule</Link>
              </p>
            )}
            {unavailable && <p className="mb-4 text-sm text-gray-300" role="status">This shared set is unavailable on this profile.</p>}
            <ProfileSetList recordings={recordings} cue={cue} />
            {archive.isError && (
              <p className="text-gray-300 mt-4" role="status">
                {sets.length ? 'Could not load more sets.' : 'The set archive is temporarily unavailable.'}
              </p>
            )}
            {(archive.hasNextPage || archive.isError) && (
              <button type="button" disabled={archive.isFetching}
                className="inline-flex mt-6 rounded-full border border-white/20 px-5 py-3 text-white hover:bg-white/10 disabled:opacity-60"
                onClick={() => archive.hasNextPage ? archive.fetchNextPage() : archive.refetch()}>
                {archive.isFetching ? 'Loading…' : archive.isError ? 'Try again' : 'Load more sets'}
              </button>
            )}
          </section>
        </div>
      </main>
    </PageLayout>
  )
}
