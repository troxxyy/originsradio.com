import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

async function load() {
  const { outputFiles } = await build({
    entryPoints: ['src/app/artists/[artistSlug]/profile.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
  })
  // A fresh module per test keeps the once-per-page-load view guard isolated.
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}#${Math.random()}`)
}

function rpcClient(result) {
  const calls = []
  return { calls, client: { rpc: async (...args) => { calls.push(args); return typeof result === 'function' ? result() : result } } }
}

test('likes keep the three existing RPC names and arguments', async () => {
  const { fetchLikeCount, fetchLikeStatus, toggleLike } = await load()
  const count = rpcClient({ data: 12, error: null })
  assert.equal(await fetchLikeCount(count.client, 'a1'), 12)
  assert.deepEqual(count.calls, [['get_artist_like_count', { artist_uuid: 'a1' }]])
  const status = rpcClient({ data: true, error: null })
  assert.equal(await fetchLikeStatus(status.client, 'a1', 'user_x'), true)
  assert.deepEqual(status.calls, [['is_artist_liked_by_user', { artist_uuid: 'a1', user_identifier: 'user_x' }]])
  const toggle = rpcClient({ data: false, error: null })
  assert.equal(await toggleLike(toggle.client, 'a1', 'user_x'), false)
  assert.deepEqual(toggle.calls, [['toggle_artist_like', { artist_uuid: 'a1', user_identifier: 'user_x' }]])
})

test('a failed, unconfigured or identity-less like is an error, never a silent unlike', async () => {
  const { fetchLikeCount, fetchLikeStatus, toggleLike } = await load()
  const offline = rpcClient({ data: null, error: new Error('network down') })
  await assert.rejects(toggleLike(offline.client, 'a1', 'u'), /network down/)
  await assert.rejects(fetchLikeCount(offline.client, 'a1'), /network down/)
  await assert.rejects(fetchLikeStatus(offline.client, 'a1', 'u'), /network down/)
  assert.equal(offline.calls.length, 3, 'each failure is attempted exactly once')
  await assert.rejects(toggleLike(null, 'a1', 'u'), /unavailable/)
  await assert.rejects(fetchLikeCount(null, 'a1'), /unavailable/)
  const ok = rpcClient({ data: true, error: null })
  await assert.rejects(toggleLike(ok.client, 'a1', ''), /unavailable/)
  assert.equal(ok.calls.length, 0)
  await assert.rejects(toggleLike(rpcClient({ data: null, error: null }).client, 'a1', 'u'), /Unexpected/)
})

test('unavailable like data never replaces a visitor’s real status with an invented zero', async () => {
  const { fetchLikeCount, fetchLikeStatus } = await load()
  const rpc = data => rpcClient({ data, error: null }).client
  for (const malformed of [null, -2, false, [], '', '12?', Infinity, 2.1]) {
    await assert.rejects(fetchLikeCount(rpc(malformed), 'dj'), /Unexpected/)
  }
  assert.equal(await fetchLikeCount(rpc('12'), 'dj'), 12)
  assert.equal(await fetchLikeCount(rpc(0), 'dj'), 0)
  await assert.rejects(fetchLikeStatus(rpc(null), 'dj', 'user'), /Unexpected/)
  await assert.rejects(fetchLikeStatus(rpc(false), 'dj', ''), /unavailable/)
  assert.equal(await fetchLikeStatus(rpc(false), 'dj', 'user'), false)
})

test('a visit is counted once per page load through the database function', async () => {
  const { recordProfileView } = await load()
  const visits = rpcClient({ data: null, error: null })
  assert.equal(await recordProfileView(visits.client, 'dj'), true)
  assert.equal(await recordProfileView(visits.client, 'dj'), false)
  assert.deepEqual(visits.calls, [['record_artist_view', { artist_uuid: 'dj' }]])
})

test('a refused, failed or missing client ends quietly', async () => {
  const denied = rpcClient({ data: null, error: { code: '42501' } })
  assert.equal(await (await load()).recordProfileView(denied.client, 'dj'), false)
  const offline = rpcClient(() => { throw new TypeError('Failed to fetch') })
  assert.equal(await (await load()).recordProfileView(offline.client, 'dj'), false)
  assert.equal(await (await load()).recordProfileView(null, 'dj'), false)
})

test('the profile never loads the session-managing client or shared auth hooks', async () => {
  const sources = await Promise.all([
    'src/app/artists/[artistSlug]/ArtistDetailClient.tsx',
    'src/app/artists/[artistSlug]/archive.ts',
    'src/app/artists/[artistSlug]/profile.ts',
  ].map(file => readFile(file, 'utf8')))
  for (const source of sources) {
    const imports = [...source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+'([^']+)'/gm)].map(match => match[1])
    for (const forbidden of ['@/lib/supabase', '@/hooks/use-supabase', '@/lib/supabase-utils']) {
      assert.ok(!imports.includes(forbidden), `${forbidden} must not be imported at runtime`)
    }
  }
  assert.match(sources[0], /from '@\/lib\/public-catalogue'/)
  assert.doesNotMatch(sources[0], /views_count:\s*\(artist\.views_count/)
})
