import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/components/home/station-badge.ts'], platform: 'browser',
  bundle: true, format: 'esm', write: false,
})
const { stationBadge } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const slot = { item: {}, isLiveStream: true, startedAtUtc: new Date(1000), endsAtUtc: new Date(2000) }

test('the home page keeps the schedule link neutral while loading or offline', () => {
  assert.equal(stationBadge(null, true, false).label, 'Radio schedule')
  assert.equal(stationBadge(slot, false, true, 1500).label, 'Radio schedule')
  assert.equal(stationBadge(null, false, false).label, 'Off air')
})

test('a show is on air only inside its slot and only with a playable source', () => {
  const badge = (now, changes) => stationBadge({ ...slot, ...changes }, false, false, now)
  assert.equal(badge(999).onAir, false)
  assert.deepEqual(badge(1000), { label: 'On air', onAir: true })
  assert.deepEqual(badge(1200, { isLiveStream: false }), { label: 'Scheduled now', onAir: false })
  assert.equal(badge(1500, { item: { streamUrl: '  ' } }).label, 'On air')
  assert.equal(badge(1999, { item: { streamUrl: 'https://example.com/live' } }).label, 'Now live')
  assert.equal(badge(2000).onAir, false)
})
