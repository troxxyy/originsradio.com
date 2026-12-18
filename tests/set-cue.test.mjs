import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  entryPoints: ['src/app/components/music/set-cue.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
})
const { readSetCue, setCueHref } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

const id = '3f2b8c1e-9a4d-4e6f-8b7a-0c1d2e3f4a5b'

test('a cue link round-trips through the artist page fragment', () => {
  const href = setCueHref('dj-İnci ü', id.toUpperCase(), 754.9)
  assert.equal(href, `/artists/${encodeURIComponent('dj-İnci ü')}#set=${id}&t=754`)
  assert.deepEqual(readSetCue(href.slice(href.indexOf('#'))), { id, seconds: 754 })
  assert.equal(setCueHref('a', id, 0), `/artists/a#set=${id}&t=0`)
  assert.equal(setCueHref('a', id, 86_399.99), `/artists/a#set=${id}&t=86399`)
  assert.deepEqual(readSetCue(`#set=${id.toUpperCase()}&t=86399`), { id, seconds: 86_399 })
  assert.equal(setCueHref('a?b#c&d', id, 1), `/artists/a%3Fb%23c%26d#set=${id}&t=1`)
  assert.equal(setCueHref('%2F', id, 1), `/artists/%252F#set=${id}&t=1`)
})

test('existing anchors and malformed or invented fragments are ignored', () => {
  for (const hash of [
    '', '#', '#sets', '#set', `set=${id}&t=1`, `#set=${id}`, `#t=1&set=${id}`,
    `#set=${id}&t=1&t=2`, `#set=${id}&t=1&autoplay=1`, `#set=${id}&set=${id}&t=1`,
    `#set=${id}&t=-1`, `#set=${id}&t=1.5`, `#set=${id}&t=1e3`, `#set=${id}&t=01`, `#set=${id}&t=+1`,
    `#set=${id}&t=Infinity`, `#set=${id}&t=NaN`, `#set=${id}&t=86400`, `#set=${id}&t=999999`,
    `#set=${id}&t= 1`, `#set=${id}&t=1 `, `#set=${id}&t=1%0A`, `#set=${id}&t=1\n`, `#set=${id}%26t=1`,
    '#set=42&t=1', '#set=3f2b8c1e9a4d4e6f8b7a0c1d2e3f4a5b&t=1', `#set=${id}x&t=1`,
    '#set=https://cdn.example/a.mp3&t=1', `#set=${id.replace('a', '%61')}&t=1`, `##set=${id}&t=1`,
  ]) assert.equal(readSetCue(hash), null, hash)
  assert.equal(readSetCue(undefined), null)
  assert.equal(readSetCue(42), null)
})

test('unsafe slugs, ids and positions never produce a link', () => {
  for (const slug of ['', '   ', '.', '..', 'a/b', '/a', 'a\\b', '\\', 'a\nb', 'a\u0000', 'a\u007f', 'a\u0085',
    'a‮b', 'a\ud800', '\udc00a', 'https://evil.example/x', '//evil.example', undefined, 7]) {
    assert.equal(setCueHref(slug, id, 10), null, JSON.stringify(slug))
  }
  for (const bad of ['', 'sets', 'a.mp3', `${id}&t=9`, `${id}#x`, '3f2b8c1e9a4d4e6f8b7a0c1d2e3f4a5b', 1]) {
    assert.equal(setCueHref('a', bad, 10), null, String(bad))
  }
  for (const seconds of [-1, -0.5, 86_400, Infinity, -Infinity, NaN, '10', null]) {
    assert.equal(setCueHref('a', id, seconds), null, String(seconds))
  }
})
