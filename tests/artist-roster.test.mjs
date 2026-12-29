import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/artists/roster.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
})
const { artistPath, buildRoster, filterRoster, readRosterFilters, relatedArtists, rosterHref } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

const { entries, genres } = buildRoster([
  { id: '1', name: 'Deniz Şener', slug: 'deniz-test', genre: ['House', ' house ', 'Tech House'], featured: true,
    location: 'İzmir', bio: 'İlk albüm, Kıyı', social_links: {}, views_count: 500 },
  { id: '2', name: 'ØMER FLUX', slug: 'omer-flux', genre: [' house ', 'Drum & Bass'], featured: false },
  { id: '3', name: 'OMER FLUX', slug: 'omer-flux-1', genre: ['Tech House'], featured: true },
  { id: '4', name: 'Guest', slug: 'guest', genre: null, featured: false, location: null, bio: null },
  { id: '5', name: 'Unpublished', slug: '', genre: ['Unlisted'] },
])
const read = params => readRosterFilters(genres, params)
const ids = (params, search) => filterRoster(entries, read(params), search).map(artist => artist.id)

test('profiles keep their stored slug even when names match after folding', () => {
  assert.deepEqual(entries.map(artist => artistPath(artist.slug)),
    ['/artists/deniz-test', '/artists/omer-flux', '/artists/omer-flux-1', '/artists/guest'])
  assert.equal(artistPath('müzik#1'), '/artists/m%C3%BCzik%231')
  for (const slug of ['', undefined, null, '   ', '.', '..', 'a/b', 'a\\b']) assert.equal(artistPath(slug), null)
  assert.equal('social_links' in entries[0], false)
  assert.equal('views_count' in entries[0], false)
  assert.equal('bio' in entries[0], false)
})

test('genre links use exact catalogue tags and count each artist just once', () => {
  assert.deepEqual(genres, [
    { name: 'House', count: 2 }, { name: 'Tech House', count: 2 }, { name: 'Drum & Bass', count: 1 },
  ])
  assert.deepEqual(ids({ genre: ' hOuSe ' }), ['1', '2'])
  assert.deepEqual(ids({ genre: 'tech  house' }), ['1', '3'])
  assert.deepEqual(ids({ genre: 'house', resident: '1' }), ['1'])
  assert.deepEqual(ids({ genre: 'drum & bass', resident: '1' }), [])
  assert.deepEqual(ids({ genre: ['house', 'tech house'], resident: ['0', '1'] }), ['1', '2'])
})

test('local search combines Turkish names, locations, genres and biography without losing aliases', () => {
  assert.deepEqual(ids({}, 'Deniz SENER'), ['1'])
  assert.deepEqual(ids({}, 'kiyi   izmiR TECH'), ['1'])
  assert.deepEqual(ids({}, 'omer flux'), ['2', '3'])
  assert.deepEqual(ids({ resident: '1' }, 'ømer'), ['3'])
  assert.deepEqual(ids({}, '    '), ['1', '2', '3', '4'])
  assert.deepEqual(ids({}, 'no matches'), [])
})

test('only filters and language travel in a shared roster URL', () => {
  const filters = read({ genre: 'drum & bass', lang: 'tr', resident: '1' })
  const url = rosterHref({ ...filters, search: 'local only' })
  assert.equal(url, '/artists?genre=Drum+%26+Bass&resident=1&lang=tr#roster')
  assert.deepEqual(read(Object.fromEntries(new URL(url, 'https://test.invalid').searchParams)), filters)
  assert.equal(rosterHref(read({})), '/artists#roster')
  assert.equal(rosterHref(read({ genre: 'house' }), 'booking'), '/artists?genre=House#booking')
  assert.equal(rosterHref(read({ lang: 'en' }), ''), '/artists')
})

test('outdated genre links explain the fallback and retain valid filters', () => {
  assert.deepEqual(read({ genre: 'old tag', lang: 'xx', resident: '1' }), {
    genre: null, resident: true, lang: 'en', unknownGenre: true,
  })
  assert.deepEqual(ids({ genre: 'old tag', resident: '1' }), ['1', '3'])
  assert.equal(read({ genre: '   ' }).unknownGenre, false)
})

test('recommendations rank exact shared genres and never rely on a folded name', () => {
  const artist = entries[0]
  const peers = [
    artist,
    { id: '2', slug: 'house', name: 'Guest', genre: ['house', 'House'] },
    { id: '3', slug: 'deep-house', name: 'Guest', genre: ['Deep House'] },
    { id: '4', slug: 'both', name: 'Guest', genre: ['tech house', 'House'] },
    { id: '5', slug: '', name: 'Unpublished', genre: ['House'] },
    { id: '6', slug: 'third', name: 'Guest', genre: ['Tech House'] },
    { id: '7', slug: 'fourth', name: 'Guest', genre: ['Tech House'] },
    { id: '8', slug: 'none', name: 'Guest', genre: null },
  ]
  assert.deepEqual(relatedArtists(artist, peers), [
    { slug: 'both', name: 'Guest', genres: ['tech house', 'House'] },
    { slug: 'house', name: 'Guest', genres: ['House'] },
    { slug: 'third', name: 'Guest', genres: ['Tech House'] },
  ])
  assert.deepEqual(relatedArtists(entries[3], peers), [])
})


test('former roster members are hidden without deleting their catalogue record', () => {
  const former = { id: 'former', name: 'Deniz Şener', slug: 'deniz', genre: ['House', 'Tech House'], featured: true }
  const active = { id: 'active', name: 'Active artist', slug: 'active', genre: ['House'], featured: true }
  const catalogue = [former, active]
  const roster = buildRoster(catalogue)
  assert.deepEqual(roster.entries.map(a => a.slug), ['active'])
  assert.deepEqual(roster.genres, [{ name: 'House', count: 1 }])
  assert.deepEqual(filterRoster(roster.entries, { genre: null, resident: false, lang: 'en' }, 'Deniz'), [])
  assert.deepEqual(relatedArtists(active, catalogue), [])
  assert.equal(catalogue[0], former)
  assert.equal(artistPath(former.slug), '/artists/deniz')
})
