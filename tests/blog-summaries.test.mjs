import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/blog/blog-summaries.ts'], platform: 'neutral',
  bundle: true, format: 'esm', write: false,
})
const { toBlogCard, toRelatedBlogCard } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const blog = {
  id: '1', slug: 'night-shift', title: 'Night Shift', cover_image_url: null, excerpt: 'Short.',
  content: 'Full article body', author: 'Origins', status: 'published', featured: true, tags: ['ankara'],
  seo_title: 'SEO', seo_description: 'SEO description', published_at: '2026-01-01', created_at: '2026-01-01', updated_at: '2026-01-02',
}

test('gallery cards carry only the rendered fields', () => {
  assert.deepEqual(toBlogCard(blog), { id: '1', slug: 'night-shift', title: 'Night Shift', cover_image_url: null })
})

test('related cards add the excerpt but never the article body', () => {
  assert.deepEqual(toRelatedBlogCard(blog), { id: '1', slug: 'night-shift', title: 'Night Shift', cover_image_url: null, excerpt: 'Short.' })
})
