import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/contexts/player-analysis.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
})
const { createPlayerAnalysis } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

function setup(t) {
  const calls = { contexts: 0, sources: [], resumed: 0, closed: 0, disconnected: 0 }
  const node = () => ({ connect() {}, disconnect() { calls.disconnected++ } })
  class AudioContext {
    constructor() { calls.contexts++ }
    state = 'suspended'
    destination = {}
    createAnalyser() { return node() }
    createMediaElementSource(element) { calls.sources.push(element); return node() }
    async resume() { calls.resumed++; this.state = 'running' }
    async close() { calls.closed++; this.state = 'closed' }
  }
  globalThis.window = { AudioContext }
  globalThis.document = new EventTarget()
  t.after(() => { delete globalThis.window; delete globalThis.document })
  const audio = Object.assign(new EventTarget(), { paused: true, muted: true, currentTime: 85, playbackRate: 1 })
  return { store: createPlayerAnalysis(), audio, calls }
}

test('ordinary playback, mute changes and user gestures never open a Web Audio graph', async t => {
  const { store, audio, calls } = setup(t)
  const unregister = store.attach(audio)
  await Promise.resolve()
  document.dispatchEvent(new Event('click'))
  audio.dispatchEvent(new Event('play'))
  audio.muted = false
  audio.dispatchEvent(new Event('volumechange'))
  assert.equal(calls.contexts, 0)
  assert.equal(calls.sources.length, 0)
  assert.equal(store.getSnapshot(), store.getServerSnapshot())
  assert.equal(audio.currentTime, 85)
  assert.equal(audio.playbackRate, 1)
  unregister()
})

test('a visualizer connects once and the player remains audible when that view closes', async t => {
  const { store, audio, calls } = setup(t)
  const unregister = store.attach(audio)
  let changes = 0
  const leave = store.subscribe(() => changes++)
  const leaveSecond = store.subscribe(() => {})
  await Promise.resolve()
  assert.equal(changes, 1)
  assert.equal(calls.contexts, 1)
  assert.deepEqual(calls.sources, [audio])
  assert.equal(store.getSnapshot().analyser.fftSize, 2048)
  assert.equal(store.getServerSnapshot().analyser, null)
  assert.equal(audio.muted, true)
  audio.dispatchEvent(new Event('play'))
  assert.equal(calls.resumed, 1)
  leave()
  leaveSecond()
  assert.equal(calls.closed, 0)
  const returnToView = store.subscribe(() => changes++)
  await Promise.resolve()
  assert.equal(calls.contexts, 1)
  unregister()
  assert.equal(calls.closed, 1)
  assert.equal(calls.disconnected, 2)
  assert.equal(changes, 2)
  assert.equal(store.getSnapshot().analyser, null)
  returnToView()
})

test('visualizer-first rendering survives a transient mount and releases all old listeners', async t => {
  const { store, audio, calls } = setup(t)
  const stop = store.subscribe(() => {})
  await Promise.resolve()
  assert.equal(calls.contexts, 0)
  const probe = store.attach(audio)
  probe()
  const unregister = store.attach(audio)
  await Promise.resolve()
  assert.equal(calls.contexts, 1)
  unregister()
  document.dispatchEvent(new Event('keydown'))
  audio.dispatchEvent(new Event('play'))
  assert.equal(calls.resumed, 0)
  const second = Object.assign(new EventTarget(), { paused: false })
  const release = store.attach(second)
  await Promise.resolve()
  assert.deepEqual(calls.sources, [audio, second])
  assert.equal(calls.resumed, 1)
  stop()
  release()
  assert.equal(calls.closed, 2)
})

test('absent or blocked Web Audio leaves native playback and mute alone', async t => {
  const { store, audio, calls } = setup(t)
  const unregister = store.attach(audio)
  for (const Ctor of [undefined, class { constructor() { throw new Error('blocked') } }]) {
    window.AudioContext = Ctor
    const stop = store.subscribe(() => {})
    await Promise.resolve()
    assert.equal(store.getSnapshot().analyser, null)
    stop()
  }
  assert.deepEqual(calls.sources, [])
  assert.equal(audio.muted, true)
  assert.equal(audio.currentTime, 85)
  unregister()
})
