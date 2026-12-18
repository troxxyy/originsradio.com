import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/artists/[artistSlug]/archive.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
})
const { fetchArtistSetPage, fetchSharedSet, visibleSets } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

function clientFor(result) {
  const calls = []
  const client = { then: resolve => Promise.resolve(result).then(resolve) }
  for (const method of ['from', 'select', 'eq', 'neq', 'order', 'range', 'abortSignal', 'maybeSingle']) {
    client[method] = (...args) => { calls.push([method, ...args]); return client }
  }
  return { calls, client }
}

const signal = new AbortController().signal
const firstPage = [{ id: 's1' }, { id: 's2' }, { id: 's3' }]

test('a release inserted between page reads cannot duplicate a playable row', () => {
  const pageTwo = [{ id: 's3', title: 'also returned in page one' }, { id: 's4' }]
  const rows = visibleSets([{ items: firstPage }, { items: pageTwo }])
  assert.deepEqual(rows, [...firstPage, { id: 's4' }])
})

test('loads three playable sets in deterministic order, with no artist join or tracks dependency', async () => {
  const { client, calls } = clientFor({ data: firstPage, count: 7 })
  const page = await fetchArtistSetPage(client, 'dj', 0, signal)
  assert.deepEqual(page, { items: firstPage, count: 7, nextOffset: 3 })
  assert.deepEqual(calls, [
    ['from', 'sets'],
    ['select', 'id,title,release_date,audio_url,peaks_url,set_number,duration', { count: 'exact' }],
    ['eq', 'artist_id', 'dj'], ['neq', 'audio_url', ''],
    ['order', 'release_date', { ascending: false, nullsFirst: false }],
    ['order', 'id'], ['range', 0, 2], ['abortSignal', signal],
  ])
})

test('the archive ends after a partial page or when a full page reaches the count', async () => {
  const { client, calls } = clientFor({ data: firstPage, count: 6 })
  assert.equal((await fetchArtistSetPage(client, 'dj', 3, signal)).nextOffset, undefined)
  assert.deepEqual(calls.find(([step]) => step === 'range'), ['range', 3, 5])
  const last = clientFor({ data: [{ id: 'last' }], count: 7 })
  assert.equal((await fetchArtistSetPage(last.client, 'dj', 6, signal)).nextOffset, undefined)
  const empty = clientFor({ data: [], count: 0 })
  assert.deepEqual(await fetchArtistSetPage(empty.client, 'dj', 0, signal), { items: [], count: 0, nextOffset: undefined })
})

test('a failed request is distinguishable from an artist without sets', async () => {
  const { client } = clientFor({ error: new Error('service offline') })
  await assert.rejects(fetchArtistSetPage(client, 'dj', 0, signal), /service offline/)
  await assert.rejects(fetchArtistSetPage(null, 'dj', 0, signal), /archive unavailable/)
})

test('a shared set uses one cancellable artist-scoped read without loading older pages', async () => {
  const item = { id: 's5', artist_id: 'dj', audio_url: 'https://media.example/s5.mp3' }
  const { client, calls } = clientFor({ data: item })
  assert.deepEqual(await fetchSharedSet(client, 'dj', 's5', signal), item)
  assert.deepEqual(calls, [
    ['from', 'sets'], ['select', 'id,title,release_date,audio_url,peaks_url,set_number,duration,artist_id'],
    ['eq', 'artist_id', 'dj'], ['eq', 'id', 's5'], ['neq', 'audio_url', ''],
    ['abortSignal', signal], ['maybeSingle'],
  ])
})

test('a stale or unrelated shared row cannot supply a recording to this profile', async () => {
  const set = { id: 's5', artist_id: 'dj', audio_url: 'https://media.example/s5.mp3' }
  for (const data of [null, { ...set, id: 'other' }, { ...set, artist_id: 'elsewhere' },
    { ...set, audio_url: '   ' }, { ...set, audio_url: null }]) {
    assert.equal(await fetchSharedSet(clientFor({ data }).client, 'dj', 's5', signal), null)
  }
  const { client } = clientFor({ error: new Error('temporary outage') })
  await assert.rejects(fetchSharedSet(client, 'dj', 's5', signal), /temporary outage/)
  await assert.rejects(fetchSharedSet(null, 'dj', 's5', signal), /archive unavailable/)
})
