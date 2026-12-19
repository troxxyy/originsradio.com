import type { Blog } from '@/data/blogs-supabase'

export const BLOG_IMAGES = [
  '/BLOGIMAGES/BLOGIMAGE1.jpeg',
  '/BLOGIMAGES/BLOGIMAGE2.jpeg',
  '/BLOGIMAGES/BLOGIMAGE3.jpeg',
  '/BLOGIMAGES/BLOGIMAGE4.jpeg',
  '/BLOGIMAGES/BLOGIMAGE5.jpeg',
]

// Client components only receive the fields their cards render.
export type BlogCard = Pick<Blog, 'id' | 'slug' | 'title' | 'cover_image_url'>
export type RelatedBlogCard = BlogCard & Pick<Blog, 'excerpt'>

export const toBlogCard = ({ id, slug, title, cover_image_url }: BlogCard): BlogCard =>
  ({ id, slug, title, cover_image_url })

export const toRelatedBlogCard = ({ id, slug, title, cover_image_url, excerpt }: RelatedBlogCard): RelatedBlogCard =>
  ({ id, slug, title, cover_image_url, excerpt })
