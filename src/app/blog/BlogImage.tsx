import Image from 'next/image'
import { useState } from 'react'

type Props = {
  src: string | null
  fallback: string
  alt?: string
  sizes?: string
  className?: string
  eager?: boolean
}

// Optimise bundled photos and the Origins CDN. Previously published external
// covers (including Unsplash) still load directly from the article's source.
export default function BlogImage({ src, fallback, alt = '', sizes = '(max-width: 568px) 88vw, 500px', className, eager }: Props) {
  const [failed, setFailed] = useState<string | null>(null)
  if (failed === fallback) return null
  const url = src && failed !== src ? src : fallback
  const optimize = url.startsWith('/BLOGIMAGES/') || url.startsWith('https://originsradio-media.sinacetin.workers.dev/')

  return (
    <Image key={url} src={url} alt={alt} fill sizes={sizes} unoptimized={!optimize}
      loading={eager ? 'eager' : 'lazy'} className={className ?? 'object-cover'}
      onError={() => setFailed(url)} />
  )
}
