import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: "export * from './player-controller'; export * from './latest-set'",
    resolveDir: 'src/app/components/music',
  },
  bundle: true, platform: 'node', format: 'esm', write: false,
})
const { createPlayer, broadcastFor, latestPlayableSet } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

const set = { id: 'first', title: 'Test mix', artist: 'Artist', audioUrl: 'a.mp3' }
const second = { ...set, id: 'second', audioUrl: 'b.mp3' }
const now = Date.now()
const radio = { ...set, id: 'radio', audioUrl: 'radio.mp3', kind: 'scheduled', startsAt: now - 90_000, endsAt: now + 90_000 }
const stream = { ...radio, id: 'stream', kind: 'stream', audioUrl: 'live.mp3' }

class AudioStub extends EventTarget {
  assigned = []
  seeks = []
  paused = true
  ended = false
  error = null
  duration = NaN
  position = 0
  playCount = 0

  get src() { return this.url }
  set src(value) { this.url = value; this.assigned.push(value) }
  hasAttribute(name) { return name === 'src' && !!this.url }
  removeAttribute(name) { if (name === 'src') this.url = undefined }
  get currentTime() { return this.position }
  set currentTime(value) { this.seeks.push(value); this.position = value }
  emit(name) { this.dispatchEvent(new Event(name)) }
  load() { this.duration = NaN; this.position = 0; this.ended = false; this.error = null }
  play() { this.paused = false; this.playCount++; return this.deferred ?? Promise.resolve() }
  pause() { this.paused = true }
  ready(seconds) { this.duration = seconds; this.emit('durationchange'); this.emit('loadedmetadata') }
}

function setup(t) {
  const audio = new AudioStub()
  const player = createPlayer(url => '/resolved/' + url)
  const detach = player.attach(audio)
  t.after(detach)
  return { audio, player, snapshot: player.getSnapshot, detach }
}

test('no media is requested until a gesture, and schedule refreshes never repeat a seek or undo pause', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(radio)
  player.setRadio({ ...radio })
  assert.deepEqual(audio.assigned, [])
  player.toggleRadio()
  audio.ready(3600)
  await Promise.resolve()
  assert.equal(snapshot().phase, 'playing')
  assert.equal(audio.seeks.length, 1)
  assert.ok(audio.seeks[0] >= 90 && audio.seeks[0] < 100)
  player.setRadio({ ...radio, title: 'Corrected title' })
  assert.equal(snapshot().radio.title, 'Corrected title')
  assert.equal(audio.seeks.length, 1)
  player.toggleRadio()
  player.setRadio(radio)
  player.setRadio({ ...radio })
  assert.equal(snapshot().phase, 'paused')
  assert.equal(audio.playCount, 1)
  assert.equal(audio.src, undefined)
  player.setRadio(stream)
  assert.equal(audio.playCount, 1)
})

test('a tuned radio follows the next slot, never seeks a stream and releases the old source when off air', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(radio)
  player.toggleRadio()
  await Promise.resolve()
  player.setRadio(stream)
  audio.ready(300)
  await Promise.resolve()
  assert.equal(snapshot().phase, 'playing')
  assert.deepEqual(audio.assigned, ['/resolved/radio.mp3', '/resolved/live.mp3'])
  assert.deepEqual(audio.seeks, [])
  player.setRadio(null)
  assert.equal(audio.paused, true)
  assert.equal(audio.src, undefined)
  assert.equal(snapshot().phase, 'idle')
  player.setRadio(radio)
  assert.equal(audio.playCount, 2)
})

test('an expired listing cannot be restarted from a stale tab', t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio({ ...radio, endsAt: now - 1 })
  player.toggleRadio()
  assert.equal(snapshot().radio, null)
  assert.deepEqual(audio.assigned, [])
})

test('returning to an expired broadcast preserves the current archive and playhead', async t => {
  t.mock.timers.enable({ apis: ['Date'], now })
  const { player, audio, snapshot } = setup(t)
  player.setRadio(radio)
  player.toggleSet(set)
  audio.ready(180)
  await Promise.resolve()
  player.seekSet(set.id, 50)
  // A background tab may receive a gesture before the schedule refreshes.
  t.mock.timers.tick(90_000)
  player.toggleRadio()
  assert.equal(snapshot().radio, null)
  assert.equal(snapshot().set.id, set.id)
  assert.equal(audio.paused, false)
  assert.equal(audio.currentTime, 90)
  assert.equal(audio.playCount, 1)
})

test('a native resume restores archive controls without a Media Session handler', async t => {
  const { player, audio, snapshot } = setup(t)
  player.toggleSet(set)
  await Promise.resolve()
  player.pause()
  audio.emit('playing') // stale event while the element is still paused
  assert.equal(snapshot().phase, 'paused')
  await audio.play()
  audio.emit('playing')
  assert.equal(snapshot().phase, 'playing')
  player.toggleSet(set)
  assert.equal(audio.paused, true)
})

test('a native pause while seeking keeps the loaded recording available for native resume', async t => {
  const { player, audio, snapshot } = setup(t)
  player.toggleSet(set)
  audio.ready(180)
  await Promise.resolve()
  audio.position = 45
  audio.emit('waiting')
  audio.pause()
  audio.emit('pause')
  assert.equal(snapshot().phase, 'paused')
  assert.equal(audio.src, '/resolved/a.mp3')
  assert.equal(audio.currentTime, 45)
  await audio.play()
  audio.emit('playing')
  assert.equal(snapshot().phase, 'playing')
})

test('archive playback wins until the listener returns to radio, then discards its position', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(radio)
  player.toggleRadio()
  player.toggleSet(set)
  audio.ready(240)
  await Promise.resolve()
  player.setRadio(stream)
  assert.equal(audio.src, '/resolved/a.mp3')
  assert.equal(snapshot().set.id, 'first')
  player.seekSet(second.id, 72)
  player.seekSet(set.id, NaN)
  assert.deepEqual(audio.seeks, [])
  player.seekSet(set.id, 25)
  assert.equal(audio.currentTime, 60)
  player.toggleSet(set)
  assert.equal(audio.paused, true)
  player.toggleSet(set)
  await Promise.resolve()
  assert.equal(audio.currentTime, 60)
  assert.equal(audio.assigned.length, 2)
  player.toggleRadio()
  await Promise.resolve()
  assert.equal(audio.src, '/resolved/live.mp3')
  assert.equal(snapshot().set, null)
  assert.equal(snapshot().elapsed, 0)
  assert.equal(snapshot().duration, 0)
  assert.equal(snapshot().phase, 'playing')
})

test('archive time updates and completion restore radio controls without unrequested audio', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(stream)
  player.toggleSet(set)
  await Promise.resolve()
  audio.ready(7200)
  audio.position = 2_045.5
  audio.emit('timeupdate')
  assert.equal(snapshot().elapsed, 2_045.5)
  assert.equal(snapshot().duration, 7200)
  audio.ended = true
  audio.emit('ended')
  assert.equal(snapshot().set, null)
  assert.equal(snapshot().radio, stream)
  assert.equal(audio.src, undefined)
  assert.equal(audio.playCount, 1)
})

test('cancelling a slow load ignores a late failure and a superseded play promise', async t => {
  const { player, audio, snapshot } = setup(t)
  let reject
  audio.deferred = new Promise((_, fail) => { reject = fail })
  player.toggleSet(set)
  assert.equal(snapshot().phase, 'loading')
  player.toggleSet(set)
  assert.equal(snapshot().phase, 'paused')
  assert.equal(audio.src, undefined)
  audio.deferred = undefined
  player.toggleSet(second)
  reject(new Error('aborted'))
  await Promise.resolve()
  assert.equal(snapshot().error, null)
  assert.equal(snapshot().phase, 'playing')
  assert.equal(snapshot().set.id, second.id)
})

test('a browser pause stays paused, and stream disconnects are recoverable with one explicit retry', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(stream)
  player.toggleRadio()
  await Promise.resolve()
  audio.pause()
  audio.emit('pause')
  player.setRadio({ ...stream })
  assert.equal(snapshot().phase, 'paused')
  assert.equal(audio.playCount, 1)
  player.toggleRadio()
  await Promise.resolve()
  audio.ended = true
  audio.emit('ended')
  assert.equal(snapshot().phase, 'error')
  assert.equal(audio.src, undefined)
  player.toggleRadio()
  await Promise.resolve()
  assert.equal(snapshot().phase, 'playing')
  assert.equal(snapshot().error, null)
})

test('a failed recording retries at the last position and never leaks the media URL into errors', async t => {
  const { player, audio, snapshot } = setup(t)
  player.toggleSet(set)
  audio.ready(500)
  await Promise.resolve()
  player.seekSet(set.id, 40)
  audio.error = new Error('a.mp3')
  audio.emit('error')
  assert.equal(snapshot().phase, 'error')
  assert.doesNotMatch(snapshot().error, /a\.mp3/)
  player.toggleSet(set)
  audio.ready(500)
  await Promise.resolve()
  assert.equal(audio.currentTime, 200)
  assert.equal(snapshot().phase, 'playing')
})

test('stalled audio times out, releases the network and can be retried', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { player, audio, snapshot } = setup(t)
  player.toggleSet(set)
  await Promise.resolve()
  audio.emit('waiting')
  assert.equal(snapshot().phase, 'loading')
  t.mock.timers.tick(15_000)
  audio.emit('waiting')
  t.mock.timers.tick(5_001)
  assert.equal(snapshot().phase, 'error')
  assert.equal(audio.src, undefined)
  player.toggleSet(set)
  await Promise.resolve()
  t.mock.timers.tick(20_001)
  assert.equal(snapshot().phase, 'playing')
})

test('a hidden player unmount releases audio and stale callbacks cannot resume it', async t => {
  const { player, audio, snapshot, detach } = setup(t)
  player.toggleSet(set)
  detach()
  audio.emit('playing')
  await Promise.resolve()
  assert.equal(audio.src, undefined)
  assert.equal(audio.paused, true)
  assert.equal(snapshot().phase, 'idle')
})

test('a gesture during a slow layout import is consumed exactly once after mount', async t => {
  const player = createPlayer(url => url)
  const audio = new AudioStub()
  player.toggleSet(set)
  assert.equal(player.getSnapshot().phase, 'loading')
  t.after(player.attach(audio))
  await Promise.resolve()
  assert.equal(audio.playCount, 1)
  assert.equal(player.getSnapshot().phase, 'playing')
})

test('blocked playback is a visible, recoverable error and never automatically retries', async t => {
  const { player, audio, snapshot } = setup(t)
  audio.deferred = Promise.reject(new Error('denied'))
  player.setRadio(radio)
  player.toggleRadio()
  await Promise.resolve()
  player.setRadio({ ...radio })
  assert.equal(snapshot().phase, 'error')
  assert.equal(audio.playCount, 1)
  audio.deferred = undefined
  player.toggleRadio()
  await Promise.resolve()
  assert.equal(audio.playCount, 2)
  assert.equal(snapshot().phase, 'playing')
})

test('the active archive accepts bounded keyboard seeks even before metadata arrives', async t => {
  const { player, audio, snapshot } = setup(t)
  player.toggleSet({ ...set, duration: 120 })
  player.seekSet(set.id, 50)
  assert.equal(snapshot().elapsed, 60)
  audio.ready(120)
  assert.equal(audio.currentTime, 60)
  await Promise.resolve()
  player.seekSet(set.id, -2)
  assert.equal(audio.currentTime, 0)
  player.seekSet(set.id, 112)
  assert.equal(audio.currentTime, 120)
})

test('a shared cue plays a new recording in the same gesture and seeks once when metadata arrives', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(radio)
  player.toggleRadio()
  await Promise.resolve()
  player.playSetAt(set, 90.5)
  assert.equal(audio.playCount, 2) // synchronously, inside the gesture
  assert.deepEqual(audio.assigned, ['/resolved/radio.mp3', '/resolved/a.mp3'])
  assert.equal(snapshot().set.id, set.id)
  assert.equal(snapshot().elapsed, 90.5)
  const radioSeeks = audio.seeks.length
  audio.ready(180)
  audio.ready(180)
  await Promise.resolve()
  assert.deepEqual(audio.seeks.slice(radioSeeks), [90.5])
  assert.equal(snapshot().phase, 'playing')
  assert.equal(snapshot().radio, radio)
})

test('a cue on the loaded recording seeks without reloading, resumes a pause and never pauses playback', async t => {
  const { player, audio, snapshot } = setup(t)
  player.toggleSet(set)
  audio.ready(300)
  await Promise.resolve()
  player.playSetAt({ ...set }, 120)
  assert.equal(audio.paused, false)
  assert.equal(audio.currentTime, 120)
  assert.equal(snapshot().phase, 'playing')
  assert.equal(snapshot().elapsed, 120)
  assert.equal(audio.playCount, 1)
  player.pause()
  assert.equal(audio.paused, true)
  player.playSetAt(set, 30)
  await Promise.resolve()
  assert.equal(audio.currentTime, 30)
  assert.equal(audio.paused, false)
  assert.equal(snapshot().phase, 'playing')
  assert.deepEqual(audio.assigned, ['/resolved/a.mp3'])
  assert.equal(audio.playCount, 2)
})

test('a cue beyond the real duration restarts from the beginning instead of ending', async t => {
  const { player, audio, snapshot } = setup(t)
  player.playSetAt({ ...set, duration: 900 }, 600)
  audio.ready(180)
  audio.ready(180)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [0])
  assert.equal(snapshot().elapsed, 0)
  assert.equal(snapshot().phase, 'playing')
  assert.equal(snapshot().set.id, set.id)
  player.playSetAt(set, 180)
  assert.deepEqual(audio.seeks, [0, 0])
  assert.equal(audio.playCount, 1)
})

test('a pending cue never moves a recording or broadcast the listener picked meanwhile', async t => {
  const { player, audio, snapshot } = setup(t)
  player.setRadio(stream)
  player.playSetAt(set, 90)
  player.toggleSet(second)
  audio.ready(180)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [])
  assert.equal(snapshot().set.id, second.id)
  assert.equal(snapshot().elapsed, 0)
  player.playSetAt(set, 90)
  player.toggleRadio()
  audio.ready(3600)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [])
  assert.equal(audio.src, '/resolved/live.mp3')
  assert.equal(snapshot().set, null)
})

test('a scrub before metadata replaces the pending cue and keeps its normal clamp', async t => {
  const { player, audio, snapshot } = setup(t)
  player.playSetAt({ ...set, duration: 120 }, 100)
  player.seekSet(set.id, 25)
  audio.ready(120)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [30])
  assert.equal(snapshot().elapsed, 30)
})

test('a cue survives a cancelled load, a pre-mount gesture and ignores invalid seconds', async t => {
  const player = createPlayer(url => url)
  const audio = new AudioStub()
  player.playSetAt(set, 45)
  assert.equal(player.getSnapshot().phase, 'loading')
  t.after(player.attach(audio))
  assert.equal(audio.playCount, 1)
  player.pause()
  assert.equal(audio.src, undefined)
  player.toggleSet(set)
  audio.ready(180)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [45])
  for (const value of [-5, NaN, Infinity]) player.playSetAt(second, value)
  audio.ready(180)
  await Promise.resolve()
  assert.deepEqual(audio.seeks, [45])
  assert.equal(player.getSnapshot().elapsed, 0)
  assert.equal(player.getSnapshot().set.id, second.id)
})

test('radio mapping prefers a stream and uses the published artist slug for a scheduled mix', () => {
  const slot = {
    isLiveStream: true, startedAtUtc: new Date(now), endsAtUtc: new Date(now + 1000),
    item: { id: 'r', title: 'A', set: { audio_url: '  test.mp3 ', artists: { name: 'İ', slug: 'custom' } } },
  }
  assert.equal(broadcastFor(slot, now - 1), null)
  assert.equal(broadcastFor(slot, now + 1000), null)
  assert.equal(broadcastFor(slot, now).artistSlug, 'custom')
  assert.equal(broadcastFor(slot, now).kind, 'scheduled')
  assert.equal(broadcastFor(slot, now).audioUrl, 'test.mp3')
  slot.item.streamUrl = ' station '
  assert.equal(broadcastFor(slot, now).kind, 'stream')
  assert.equal(broadcastFor(slot, now).audioUrl, 'station')
  assert.equal(broadcastFor({ ...slot, isLiveStream: false }), null)
  assert.equal(broadcastFor(null), null)
})

test('latest fallback selects one row and only the columns needed by the player', async () => {
  const calls = []
  const query = {
    select(fields) { calls.push(fields); return this },
    neq() { return this },
    order() { return this },
    limit(count) {
      calls.push(count)
      return { data: [{ id: 'a', title: 'Set', audio_url: ' set.mp3 ', artists: [{ name: 'İ', slug: 'custom' }] }] }
    },
  }
  const latest = await latestPlayableSet({ from: table => { assert.equal(table, 'sets'); return query } })
  assert.deepEqual(calls, ['id,title,audio_url,duration,artists(name,slug)', 1])
  assert.equal(latest.artistSlug, 'custom')
  assert.equal(latest.audioUrl, 'set.mp3')
  assert.equal(await latestPlayableSet(null), null)
})

test('the fallback request can be cancelled when the player leaves the page', async () => {
  const controller = new AbortController()
  const query = {
    select() { return this }, neq() { return this }, order() { return this }, limit() { return this },
    abortSignal(signal) {
      assert.equal(signal, controller.signal)
      return { data: [] }
    },
  }
  assert.equal(await latestPlayableSet({ from: () => query }, controller.signal), null)
})
