import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

async function load(name) {
  const { outputFiles } = await build({
    entryPoints: [`src/app/thisweek/${name}.ts`], bundle: true, platform: 'node', format: 'esm', write: false,
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
}
const { loadGuide } = await load('atlas')
const { addDays, cityRoutes, formatDay, formatGuideUpdate, guideUrl, istanbulDay, listedTimes, matchesNight, readFilters } = await load('guide')

const now = new Date('2026-12-17T22:00:00Z')
const meta = { publishedAt: '2026-12-17T10:00:00Z', sourceUpdatedAt: '2026-12-17T09:30:00Z', stale: false }
const example = {
  city: 'İzmir', venue: 'Örnek', title: 'Night Shift', date: '2026-12-18', localStart: '23:15',
  timeZone: 'Europe/Istanbul', sourceUrl: 'https://bugece.co/tr/event/example',
  genres: ['house'], artists: ['Kıyı', 'DJ Ø'],
}
const response = (items, extra = {}) => Response.json({
  meta, items, total: items.length, offset: 0, limit: 25, nextOffset: null, ...extra,
})
const guideOf = (items, extra) => loadGuide(now, async () => response(items, extra))
const sample = await guideOf([example])

test('the guide rolls at Istanbul midnight across years and leap days', () => {
  assert.equal(istanbulDay(new Date('2026-12-31T20:59:59Z')), '2026-12-31')
  assert.equal(istanbulDay(new Date('2026-12-31T21:00:00Z')), '2027-01-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(addDays('2026-12-30', 6), '2027-01-05')
})

test('the guide has a stable short month and local timestamp across ICU versions', () => {
  const instant = '2026-08-31T21:08:00.000Z'
  assert.equal(formatGuideUpdate(instant, 'en'), '1 Sep 2026 · 00:08')
  assert.equal(formatGuideUpdate(instant, 'tr'), '1 Eyl 2026 · 00:08')
  assert.equal(formatDay('2026-09-18', 'en', { day: 'numeric', month: 'short' }), '18 Sep')
  assert.equal(formatDay('2026-09-18', 'en', { month: 'long' }), 'September')
})

test('fetches one fixed public window and follows bounded pages, regardless of filters', async () => {
  const seen = []
  const guide = await loadGuide(now, async (input, options) => {
    const url = new URL(input)
    assert.equal(url.origin + url.pathname, 'https://turne-atlasi.vercel.app/api/v1/events')
    assert.deepEqual([...url.searchParams.keys()], ['from', 'to', 'limit', 'offset'])
    assert.equal(url.searchParams.get('from'), '2026-12-18')
    assert.equal(url.searchParams.get('to'), '2026-12-31')
    assert.equal(url.searchParams.get('limit'), '25')
    assert.equal(options.redirect, 'error')
    assert.equal(options.next.revalidate, 900)
    const offset = Number(url.searchParams.get('offset'))
    seen.push(offset)
    const items = Array.from({ length: Math.min(25, 52 - offset) }, (_, i) => ({
      ...example, title: 'Show ' + (offset + i), sourceUrl: example.sourceUrl + (offset + i),
    }))
    return response(items, { total: 52, offset, nextOffset: offset < 50 ? offset + 25 : null })
  })
  assert.deepEqual(seen, [0, 25, 50])
  assert.equal(guide.nights.length, 52)
  assert.equal(guide.status, 'ready')
  assert.equal(guide.stale, false)
})

test('caps large totals and never combines a different publication or failed page', async () => {
  let calls = 0
  const guide = await loadGuide(now, async input => {
    calls++
    const offset = Number(new URL(input).searchParams.get('offset'))
    if (offset === 25) throw new Error('timeout')
    return response([{ ...example, title: 'Show ' + offset }], {
      total: 2000, offset, nextOffset: offset + 25,
      meta: offset === 0 ? meta : { ...meta, publishedAt: '2026-12-17T12:00:00Z' },
    })
  })
  assert.equal(calls, 6)
  assert.equal(guide.status, 'partial')
  assert.deepEqual(guide.nights.map(n => n.title), ['Show 0'])
})

test('errors, valid empty results and stale coverage are different states', async () => {
  for (const read of [() => new Response('unavailable', { status: 503 }), () => Response.json({}), () => { throw new Error() }]) {
    const guide = await loadGuide(now, read)
    assert.equal(guide.status, 'unavailable')
    assert.equal(guide.nights.length, 0)
  }
  assert.equal((await guideOf([])).status, 'ready')
  for (const fields of [{ stale: true }, { sourceUpdatedAt: null }, { sourceUpdatedAt: '2026-12-10T00:00:00Z' }]) {
    const guide = await guideOf([example], { meta: { ...meta, ...fields } })
    assert.equal(guide.stale, true)
    assert.equal(guide.nights.length, 1)
  }
})

test('drops malformed dates, times, unknown publishers and unsafe links without discarding good rows', async () => {
  const badUrls = [
    'http://bugece.co/show', 'https://bugece.co.evil.test/show', 'https://bugece.co:123/show',
    'https://a:password@bugece.co/show', 'https://example.org/show', 'javascript:alert(1)', 'https://bugece.co/',
    'https://bugece.co/show\r\nother', 'https://bugece.co/show%0aother', 'https://bugece.co/bad%',
    'https:///bugece.co/test', 'https://bugece.co\\@elsewhere.example/show', 'https://bugece.co/' + 'a'.repeat(2048),
  ]
  const badFields = [
    ...badUrls.map(sourceUrl => ({ sourceUrl })), { date: '2026-12-17' }, { date: '2027-01-01' },
    { localStart: '25:00' }, { timeZone: 'unknown' }, { title: '  ' }, { artists: 'a' }, { city: null },
  ]
  const guide = await guideOf([example, ...badFields.map(fields => ({ ...example, ...fields }))])
  assert.equal(guide.status, 'partial')
  assert.deepEqual(guide.nights, sample.nights)
  const venue = await guideOf([{ ...example, sourceUrl: 'https://drugstorebeograd.com/', localStart: null }])
  assert.deepEqual(listedTimes(venue.nights[0]), [])
  const city = await guideOf([{ ...example, sourceUrl: 'https://www.bugece.co/tr/şehir%20gecesi' }])
  assert.deepEqual(city.nights[0].sources, [{
    label: 'Bugece', url: 'https://www.bugece.co/tr/%C5%9Fehir%20gecesi', start: '23:15',
  }])
})

test('coalesces exact billing across providers, keeping both conflicting times, URLs and genres', async () => {
  const other = {
    ...example, artists: [...example.artists].reverse(), title: 'night shift', genres: ['deep house'],
    sourceUrl: 'https://biletinial.com/example', localStart: '23:00',
  }
  const guide = await guideOf([example, other, example])
  assert.equal(guide.nights.length, 1)
  const [night] = guide.nights
  assert.deepEqual(listedTimes(night), ['23:00', '23:15'])
  assert.deepEqual(night.sources.map(s => s.url), [example.sourceUrl, other.sourceUrl])
  assert.deepEqual(night.genres, ['house', 'deep house'])
  assert.equal(night.id, (await guideOf([other, example])).nights[0].id)
})

test('different lineups, stages, dates and separate showings stay separate', async () => {
  const guide = await guideOf([example, { ...example, title: '2' }, { ...example, venue: 'Stage 2' },
    { ...example, artists: ['Kıyı'] }, { ...example, date: '2026-12-19' },
    { ...example, sourceUrl: example.sourceUrl + '-late', localStart: '23:45' }])
  assert.equal(guide.nights.length, 6)
  assert.equal(new Set(guide.nights.map(n => n.id)).size, 6)
  assert.deepEqual(cityRoutes(guide.nights), [])
})

test('a repeated show cannot silently switch to another source when pages are reordered', async () => {
  const entries = [example, { ...example, sourceUrl: example.sourceUrl + '-early', localStart: '20:00' },
    { ...example, sourceUrl: 'https://biletinial.com/example', localStart: '20:15' }]
  const a = await guideOf(entries)
  const b = await guideOf([...entries].reverse())
  assert.equal(a.nights.length, 3)
  assert.deepEqual(a.nights, b.nights)
})

test('forgiving search does not join different billed names across cities', async () => {
  const guide = await guideOf([example, { ...example, city: 'Ankara', date: '2026-12-19', artists: ['Kıyı', 'DJ O'] }])
  assert.ok(matchesNight(sample.nights[0], 'Kiyi izmir örnek HOUSE'))
  assert.ok(matchesNight(sample.nights[0], 'dj o'))
  assert.equal(matchesNight(sample.nights[0], 'house Berlin'), false)
  const routes = cityRoutes(guide.nights)
  assert.deepEqual(routes.map(r => r.name), ['Kıyı'])
  assert.deepEqual(routes[0].stops.map(n => n.city), ['İzmir', 'Ankara'])
})

test('cities share one filter, one URL and one tour stop across spelling variants', async () => {
  const guide = await guideOf([
    { ...example, city: 'Istanbul' },
    { ...example, city: 'İstanbul', sourceUrl: 'https://biletinial.com/test' },
    { ...example, city: 'İSTANBUL', title: 'Another event' },
  ])
  const filters = readFilters(new URLSearchParams('city=istanbul'), guide)
  assert.equal(filters.city, 'İstanbul')
  assert.equal(filters.cities.length, 4)
  assert.deepEqual(guide.nights.map(n => n.city), [filters.city, filters.city])
  assert.deepEqual(cityRoutes(guide.nights), [])
  assert.equal(guideUrl(filters), '/thisweek?city=istanbul')
})

test('city and exact date deep links survive a week change, invalid links are flagged', () => {
  const filters = readFilters(new URLSearchParams('city=izmir&date=2026-12-26&lang=en'), sample)
  assert.equal(filters.city, 'İzmir')
  assert.equal(filters.secondWeek, true)
  assert.equal(filters.dates[0], '2026-12-25')
  assert.equal(filters.invalid, false)
  assert.equal(guideUrl(filters), '/thisweek?city=izmir&date=2026-12-26&lang=en')
  const later = readFilters(new URLSearchParams('date=2026-12-26'), { ...sample, today: '2026-12-24' })
  assert.equal(later.secondWeek, false)
  assert.equal(later.date, '2026-12-26')
  const invalid = readFilters(new URLSearchParams('date=2025-01-01&city=unknown&lang=xx'), sample)
  assert.equal(invalid.invalid, true)
  assert.equal(guideUrl(invalid), '/thisweek')
})
