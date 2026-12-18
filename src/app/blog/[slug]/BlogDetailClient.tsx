'use client'

import Link from 'next/link';
import { ArrowLeft, Calendar, User, Tag } from 'lucide-react';
import PageLayout from '@/components/layout/PageLayout';
import type { Blog } from '@/data/blogs-supabase';
import { BLOG_IMAGES, type RelatedBlogCard } from '../blog-summaries';
import BlogImage from '../BlogImage';
import styles from './BlogDetail.module.css';

export default function BlogDetailClient({ blog, relatedBlogs }: { blog: Blog; relatedBlogs: RelatedBlogCard[] }) {
  const formatDate = (dateString: string | null) => dateString
    ? new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Europe/Istanbul' })
    : 'No date';

  return (
    <PageLayout showFooter={false}>
      {/* Background for blog detail pages */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className={`absolute inset-0 ${styles.backdrop}`} />
        <div className={`absolute inset-0 ${styles.wash}`} />
        <div className={`absolute -left-40 -top-40 w-[620px] h-[620px] rounded-full blur-[160px] ${styles.glowWarm}`} />
        <div className={`absolute right-0 top-1/3 w-[520px] h-[520px] rounded-full blur-[140px] ${styles.glowEmber}`} />
        <div className={`absolute -left-16 bottom-0 w-[420px] h-[420px] rounded-full blur-[120px] ${styles.glowAsh}`} />
      </div>

      <main className={`min-h-screen relative z-10 ${styles.page}`}>
        {/* Back Button */}
        <div className={styles.back}>
          <Link
            href="/blog"
            className={`inline-flex items-center gap-2 px-4 py-2 backdrop-blur-sm rounded-full transition-all ${styles.backLink}`}
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span>Back<span className="sr-only"> to blog</span></span>
          </Link>
        </div>

        {/* Hero Section */}
        <div className="relative h-[50vh] overflow-hidden">
          <BlogImage src={blog.cover_image_url} fallback={BLOG_IMAGES[0]} alt={blog.title} sizes="100vw" eager />
          <div className={`absolute inset-0 ${styles.heroFade}`} />
        </div>

        {/* Content */}
        <div className="relative -mt-16 z-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className={`p-8 md:p-12 rounded-2xl backdrop-blur-sm shadow-2xl shadow-[#000000]/30 ${styles.panel}`}>
                {/* Featured Badge */}
                {blog.featured && (
                  <div className={`inline-block px-4 py-1.5 text-xs font-bold rounded-full mb-6 uppercase tracking-wider ${styles.badge}`}>
                    Featured
                  </div>
                )}

                {/* Title */}
                <h1 className={`text-4xl md:text-5xl font-bold mb-8 leading-tight ${styles.title}`}>
                  {blog.title}
                </h1>

                {/* Meta Info */}
                <div className={`flex flex-wrap items-center gap-6 mb-10 pb-8 border-b ${styles.meta}`}>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${styles.avatar}`}>
                      <User className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className={`text-xs uppercase tracking-wide ${styles.label}`}>Author</div>
                      <div className={`font-medium ${styles.value}`}>{blog.author}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${styles.iconRing}`}>
                      <Calendar className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className={`text-xs uppercase tracking-wide ${styles.label}`}>Published</div>
                      <time className={`block font-medium ${styles.value}`} dateTime={blog.published_at ?? undefined}>{formatDate(blog.published_at)}</time>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="mb-10">
                  <div className={`text-lg leading-relaxed whitespace-pre-wrap ${styles.body}`}>
                    {blog.content}
                  </div>
                </div>

                {/* Tags */}
                {blog.tags && blog.tags.length > 0 && (
                  <div className={`flex flex-wrap items-center gap-3 pt-8 border-t ${styles.divider}`}>
                    <div className={`flex items-center gap-2 mr-2 ${styles.body}`}>
                      <Tag className="w-5 h-5" aria-hidden="true" />
                      <span className="text-sm font-medium">Tags:</span>
                    </div>
                    {blog.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className={`px-4 py-2 text-sm rounded-full ${styles.tag}`}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
            </div>

            {/* Related Posts */}
            {relatedBlogs.length > 0 && (
              <div className="mt-16">
                <h2 className={`text-3xl md:text-4xl font-bold mb-10 ${styles.title}`}>
                  Related Stories
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {relatedBlogs.map((relatedBlog, idx) => (
                    <Link
                      key={relatedBlog.id}
                      href={`/blog/${relatedBlog.slug}`}
                      prefetch={false}
                      className={`block backdrop-blur-sm rounded-xl overflow-hidden transition-all group ${styles.relatedCard}`}
                    >
                      <div className="relative w-full h-48 overflow-hidden">
                        <BlogImage
                          src={relatedBlog.cover_image_url}
                          fallback={BLOG_IMAGES[idx % BLOG_IMAGES.length]}
                          sizes="(max-width: 767px) 100vw, (max-width: 1152px) 33vw, 350px"
                          className="object-cover motion-safe:group-hover:scale-110 transition-transform duration-500"
                        />
                      </div>
                      <div className="p-6">
                        <h3 className={`text-xl font-bold mb-3 transition-colors line-clamp-2 ${styles.relatedTitle}`}>
                          {relatedBlog.title}
                        </h3>
                        {relatedBlog.excerpt && (
                          <p className={`text-sm line-clamp-3 leading-relaxed ${styles.relatedExcerpt}`}>
                            {relatedBlog.excerpt}
                          </p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </PageLayout>
  );
}
