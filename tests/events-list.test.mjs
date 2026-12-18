import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/events/events-list.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
})
const { buildEventList, canRetryPoster, filterArchive } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const now = new Date('2026-12-18T11:00:00Z')
const project = (slug, date, extra = {}) => ({
  title: 'Late night', slug, date, location: 'İzmir,Karşıyaka', upcoming: false,
  image_url: 'https://example.org/covers/live.jpg', ...extra,
})
const links = entries => entries.map(entry => entry.href)

test('an empty catalogue stays empty and unresolvable paths never get a made-up slug', () => {
  const empty = { upcoming: [], archive: [] }
  assert.deepEqual(buildEventList([], now), empty)
  const invalid = [null, undefined, '  ', '.', '..', 'past/show', '..\\post', '#archive', '?test', '%2F']
  assert.deepEqual(buildEventList(invalid.map(slug => project(slug, null)), now), empty)
})

test('the archive uses exact public links, distinct events can have identical titles', () => {
  const list = buildEventList([
    project('b', '2021-01-01', { title: ' ' }),
    project('a', '2020-01-01'),
    project('b', '2020-06-01'),
    project('a', '2022-07-01'),
  ], now)
  assert.deepEqual(links(list.archive[0].entries), ['/events/b', '/events/a'])
  assert.equal(list.archive[0].entries[0].location, 'İzmir, Karşıyaka')
  assert.equal(list.archive.length, 1)
})

test('the list respects the editorial flag and rolls over at Istanbul midnight', () => {
  const shows = [
    project('later', '2026-12-21', { upcoming: true }),
    project('tonight', '2026-12-18', { upcoming: true }),
    project('closed', '2026-12-19'),
    project('expired', '2026-12-17', { upcoming: true }),
  ]
  const before = buildEventList(shows, new Date('2026-12-18T20:59:59Z'))
  assert.deepEqual(links(before.upcoming), ['/events/tonight', '/events/later'])
  assert.deepEqual(links(before.archive[0].entries), ['/events/closed', '/events/expired'])
  const after = buildEventList(shows, new Date('2026-12-18T21:00:00Z'))
  assert.deepEqual(links(after.upcoming), ['/events/later'])
  assert.deepEqual(links(after.archive[0].entries), ['/events/closed', '/events/tonight', '/events/expired'])
})

test('yearless and missing dates stay separate from the known years, in catalogue order', () => {
  const list = buildEventList([
    project('old', 'June 1, 2022'),
    project('annual', 'August 29, Friday'),
    project('recent', '2024-11-30'),
    project('unknown', null),
    project('weekly', 'Every Friday', { upcoming: true }),
  ], now)
  assert.deepEqual(list.archive.map(group => group.year), ['2024', '2022', null])
  assert.deepEqual(links(list.archive[2].entries), ['/events/annual', '/events/unknown'])
  assert.deepEqual(links(list.upcoming), ['/events/weekly'])
})

test('archive search combines Turkish venue spelling, title and date without affecting upcoming shows', () => {
  const list = buildEventList([
    project('one', '2024-04-03', { title: 'Gece / Kıyı' }),
    project('two', '2025-01-01', { location: 'Ankara' }),
    project('next', '2027-01-01', { upcoming: true }),
  ], now)
  const result = filterArchive(list.archive, 'KIYI   izmir karsiyaka 2024')
  assert.deepEqual(result.map(group => group.year), ['2024'])
  assert.deepEqual(links(result[0].entries), ['/events/one'])
  assert.deepEqual(filterArchive(list.archive, 'Ankara 2024'), [])
  assert.deepEqual(filterArchive(list.archive, '2027'), [])
  assert.equal(filterArchive(list.archive, '  '), list.archive)
})

test('list data omits stale sales copy, forms, pricing and broken poster URLs', () => {
  const list = buildEventList([
    project('old', null, {
      description: 'Reserve now', ticket_url: 'https://example.org/sale',
      price: 100, tiers: [], form_url: '/invite', image_url: 'javascript:void(0)',
    }),
    project('missing', null, { image_url: null }),
    project('poster', null, { image_url: '/ourwork/set.png' }),
  ], now)
  const [old, missing, poster] = list.archive[0].entries
  assert.deepEqual(old, { title: 'Late night', href: '/events/old', date: '', location: 'İzmir, Karşıyaka', image: null })
  assert.equal(missing.image, null)
  assert.equal(poster.image, '/ourwork/set.png')
})

test('only configured artwork reaches the responsive image loader', () => {
  const known = 'https://originsradio-media.sinacetin.workers.dev/images/cover.jpg'
  const sources = [known, 'https://example.org/cover.jpg', '//example.org/cover', 'https://example.supabase.co.other.test/show.jpg']
  const list = buildEventList(sources.map((image_url, i) => project('show-' + i, null, { image_url })), now)
  assert.deepEqual(list.archive[0].entries.map(e => e.image), [known, null, null, null])
})

test('only a failed optimizer can fall back to a public event poster', () => {
  const host = 'originsradio-media.sinacetin.workers.dev'
  const poster = `https://${host}/images/ourwork/a%20poster.PNG`
  for (const status of [504, 502, undefined, 0]) assert.equal(canRetryPoster(poster, status), true)
  for (const status of [200, 403, 404, 429]) assert.equal(canRetryPoster(poster, status), false)
  assert.equal(canRetryPoster(poster, 504, true), false)
  for (const src of ['/poster.jpg', `https://${host}.example.org/images/ourwork/test.jpg`,
    `https://${host}/images/ourwork/../artists/test.jpg`, `https://user@${host}/images/ourwork/x.jpg`,
    'https://example.supabase.co/images/ourwork/a.jpg']) {
    assert.equal(canRetryPoster(src, 504), false)
  }
})

test('opening a public event loads neither the ticket modal nor the session client', async () => {
  const entry = 'src/app/events/[eventSlug]/EventDetailClient.tsx'
  const { metafile } = await build({
    entryPoints: [entry], bundle: true, platform: 'browser', format: 'esm', splitting: true,
    write: false, outdir: 'test-output', metafile: true, packages: 'external', loader: { '.css': 'empty' },
  })
  const loaded = new Set()
  function visit(chunk) {
    if (loaded.has(chunk)) return
    loaded.add(chunk)
    for (const item of metafile.inputs[chunk].imports) {
      if (!item.external && item.kind !== 'dynamic-import') visit(item.path)
    }
  }
  visit(entry)
  assert.ok(!loaded.has('src/app/components/events/TicketPurchaseModal.tsx'))
  assert.ok(!loaded.has('src/app/lib/supabase.ts'))
})
