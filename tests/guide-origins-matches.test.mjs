import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/thisweek/origins-matches.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
})
const { archiveGenres, planGenres, matchGenres, archiveHref, MAX_ARCHIVE_GENRES } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

const night = (id, genres = [], artists = []) => ({
  id, artists, genres, title: 'DJ Ø plays House', venue: 'Kıyı', city: 'İzmir',
  date: '2026-12-18', timeZone: 'Europe/Istanbul', sources: [],
})
const artist = (slug, genre = null, extra = {}) => ({ name: 'Private name', slug, genre, ...extra })

test('the index holds only unique public genre labels of listed artists', () => {
  const genres = archiveGenres([
    artist('uno', [' Tech House ', 'Drum & Bass', '', null, 'Électro', 'x'.repeat(81)], { bio: 'secret', location: 'Kadıköy', id: 7 }),
    artist('dos', ['TECH HOUSE', 'tech  house', 'E\u0301lectro']),
    ...[null, '', ' ', '.', '..', 'bad/path', 'bad\\path'].map(slug => artist(slug, ['Unlisted'])),
  ])
  assert.deepEqual(genres, ['Tech House', 'Drum & Bass', 'Électro'])
  assert.deepEqual(archiveGenres([]), [])
})

test('plan genres come only from the chosen nights, once each, in plan order', () => {
  assert.deepEqual(planGenres([night('a', ['Techno', 'house']), night('b', ['House', ' ', 'Disco']), night('c')]),
    ['Techno', 'house', 'Disco'])
  assert.deepEqual(planGenres([night('only-artists', [], ['Tech House'])]), [])
})

test('only exact tag overlaps match, in archive spelling, capped', () => {
  const archive = ['Tech House', 'Drum & Bass', 'Électro', 'Techno', 'Disco', 'Ambient', 'Jazz']
  assert.deepEqual(matchGenres(['tech   house', 'House', 'Drum and Bass', 'E\u0301LECTRO', 'Tech'], archive),
    ['Tech House', 'Électro'])
  const many = matchGenres(['Jazz', 'Ambient', 'Disco', 'Techno', 'Électro', 'Tech House'], archive)
  assert.equal(many.length, MAX_ARCHIVE_GENRES)
  assert.deepEqual(many, ['Jazz', 'Ambient', 'Disco', 'Techno', 'Électro'])
})

test('an unavailable, empty or malformed index yields no links', () => {
  for (const archive of [null, undefined, [], {}, 'Techno', [1, null, {}, ' ', 'x'.repeat(81)]]) {
    assert.deepEqual(matchGenres(['Techno', 'x'.repeat(81)], archive), [])
  }
  assert.deepEqual(matchGenres([], ['Techno']), [])
})

test('links follow the archive filter address with English as the default', () => {
  assert.equal(archiveHref('Tech House', 'en'), '/artists?genre=Tech+House#roster')
  assert.equal(archiveHref('Tech House', 'tr'), '/artists?genre=Tech+House&lang=tr#roster')
  assert.equal(archiveHref('Drum & Bass', 'tr'), '/artists?genre=Drum+%26+Bass&lang=tr#roster')
  assert.equal(archiveHref('Électro', 'en'), '/artists?genre=%C3%89lectro#roster')
})
