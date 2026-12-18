import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/thisweek/plan.ts'], bundle: true, platform: 'browser', format: 'esm', write: false,
})
const { createPickStore, parsePicks, pickedNights, togglePick, MAX_PICKS, PLAN_KEY } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

const night = (id, date, start = '23:00') => ({
  id, city: 'Ankara', venue: 'Örnek', date, timeZone: 'Europe/Istanbul', title: 'Gece ' + id,
  artists: [], genres: [], sources: [{ label: 'Bugece', url: 'https://bugece.co/e/' + id, start }],
})

function memoryStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[PLAN_KEY, initial]])
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  }
}

test('stored ids are validated, de-duplicated and capped', () => {
  assert.deepEqual(parsePicks(JSON.stringify(['a', 'b', 'a', 'c d', 7, '', 'x'.repeat(81), 'ok-1_2'])), ['a', 'b', 'ok-1_2'])
  for (const raw of [null, undefined, '', 'nope', '{"a":1}', '"a"', 'x'.repeat(6001)]) assert.deepEqual(parsePicks(raw), [])
  const many = Array.from({ length: MAX_PICKS + 5 }, (_, i) => 'n' + i)
  assert.deepEqual(parsePicks(JSON.stringify(many)), many.slice(-MAX_PICKS))
})

test('toggling adds and removes; a full plan refuses a new mark instead of dropping an old one', () => {
  assert.deepEqual(togglePick([], 'a'), ['a'])
  assert.deepEqual(togglePick(['a', 'b'], 'a'), ['b'])
  assert.deepEqual(togglePick(['a'], 'bad id'), ['a'])
  const full = Array.from({ length: MAX_PICKS }, (_, i) => 'n' + i)
  assert.deepEqual(togglePick(full, 'new'), full)
  assert.deepEqual(togglePick(full, 'n0'), full.slice(1))
})

test('marked nights come from all fourteen days in date and time order, missing ids are counted not dropped', () => {
  const nights = [
    night('late', '2026-12-30', '22:00'), night('tba', '2026-12-18', null), night('early', '2026-12-18', '21:00'),
    night('other', '2026-12-19'), night('late', '2026-12-30', '22:00'),
  ]
  const picks = ['late', 'tba', 'early', 'gone']
  const plan = pickedNights(picks, nights)
  assert.deepEqual(plan.nights.map(n => n.id), ['early', 'tba', 'late'])
  assert.equal(plan.missing, 1)
  assert.deepEqual(picks, ['late', 'tba', 'early', 'gone'])
  assert.deepEqual(pickedNights([], nights), { nights: [], missing: 0 })
})

function events() {
  const handlers = new Set()
  return {
    handlers,
    addEventListener: (type, handler) => type === 'storage' && handlers.add(handler),
    removeEventListener: (type, handler) => handlers.delete(handler),
    emit: event => handlers.forEach(handler => handler(event)),
  }
}

test('the store persists only ids, survives partial data and clears storage when empty', () => {
  const storage = memoryStorage(JSON.stringify(['kept']))
  const store = createPickStore(() => storage)
  let calls = 0
  const stop = store.subscribe(() => calls++)
  assert.deepEqual(store.getSnapshot(), ['kept'])
  assert.equal(store.getSnapshot(), store.getSnapshot())
  store.toggle('new')
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['kept', 'new'])
  store.toggle('kept')
  assert.deepEqual(store.getSnapshot(), ['new'])
  store.clear()
  assert.equal(storage.data.has(PLAN_KEY), false)
  assert.deepEqual(store.getSnapshot(), [])
  assert.equal(store.isSaved(), true)
  assert.equal(calls, 3)
  stop()
  store.toggle('quiet')
  assert.equal(calls, 3)
})

test('one storage listener serves all subscribers and leaves with the last one', () => {
  const storage = memoryStorage(JSON.stringify(['a']))
  const target = events()
  const store = createPickStore(() => storage, () => target)
  const counts = [0, 0, 0]
  const stops = counts.map((_, i) => store.subscribe(() => counts[i]++))
  assert.equal(target.handlers.size, 1)

  storage.data.set(PLAN_KEY, JSON.stringify(['a', 'from-tab', '<bad>']))
  target.emit({ key: PLAN_KEY, storageArea: storage })
  assert.deepEqual(store.getSnapshot(), ['a', 'from-tab'])
  assert.deepEqual(counts, [1, 1, 1])

  // Other keys, other storage areas and unchanged values do nothing.
  storage.data.set(PLAN_KEY, JSON.stringify(['ignored']))
  target.emit({ key: 'other', storageArea: storage })
  target.emit({ key: null, storageArea: { session: true } })
  target.emit({ key: PLAN_KEY, storageArea: { session: true } })
  assert.deepEqual(store.getSnapshot(), ['a', 'from-tab'])
  storage.data.set(PLAN_KEY, JSON.stringify(['a', 'from-tab']))
  target.emit({ key: PLAN_KEY, storageArea: storage })
  assert.deepEqual(counts, [1, 1, 1])

  // localStorage.clear() in another tab arrives with key null.
  storage.data.clear()
  target.emit({ key: null, storageArea: storage })
  assert.deepEqual(store.getSnapshot(), [])
  assert.deepEqual(counts, [2, 2, 2])

  stops[0]()
  stops[0]()
  assert.equal(target.handlers.size, 1)
  stops[1]()
  stops[2]()
  assert.equal(target.handlers.size, 0)
})

test('a change made while no guide was listening is found on return', () => {
  const storage = memoryStorage(JSON.stringify(['a']))
  const store = createPickStore(() => storage, () => events())
  store.subscribe(() => {})()
  assert.deepEqual(store.getSnapshot(), ['a'])
  storage.data.set(PLAN_KEY, JSON.stringify(['a', 'b']))
  const before = store.getSnapshot()
  store.subscribe(() => {})
  assert.deepEqual(store.getSnapshot(), ['a', 'b'])
  assert.notEqual(store.getSnapshot(), before)
})

test('blocked or throwing storage falls back to memory for the same tab', () => {
  const throwing = {
    getItem() { throw new Error('denied') }, setItem() { throw new Error('quota') }, removeItem() { throw new Error('denied') },
  }
  for (const getStorage of [() => null, () => throwing, () => { throw new Error('SecurityError') }]) {
    const store = createPickStore(getStorage)
    assert.deepEqual(store.getSnapshot(), [])
    assert.equal(store.isSaved(), false)
    store.toggle('a')
    store.toggle('b')
    assert.deepEqual(store.getSnapshot(), ['a', 'b'])
    store.subscribe(() => {})()
    store.subscribe(() => {})
    assert.deepEqual(store.getSnapshot(), ['a', 'b'])
    store.clear()
    assert.deepEqual(store.getSnapshot(), [])
  }
})

test('marks that did not fit in full storage are not replaced by the older stored list', () => {
  const storage = memoryStorage(JSON.stringify(['old']))
  let full = false
  const quota = { ...storage, setItem: (key, value) => { if (full) throw new Error('QuotaExceededError'); storage.setItem(key, value) } }
  const target = events()
  const store = createPickStore(() => quota, () => target)
  const stop = store.subscribe(() => {})
  full = true
  store.toggle('new')
  assert.deepEqual(store.getSnapshot(), ['old', 'new'])
  assert.equal(store.isSaved(), false)
  target.emit({ key: PLAN_KEY, storageArea: quota })
  stop()
  store.subscribe(() => {})
  assert.deepEqual(store.getSnapshot(), ['old', 'new'])
  full = false
  store.toggle('later')
  assert.equal(store.isSaved(), true)
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['old', 'new', 'later'])
})

test('a full store keeps every mark and reports no change for a refused add', () => {
  const ids = Array.from({ length: MAX_PICKS }, (_, i) => 'n' + i)
  const storage = memoryStorage(JSON.stringify(ids))
  const store = createPickStore(() => storage)
  let calls = 0
  store.subscribe(() => calls++)
  store.toggle('extra')
  assert.equal(calls, 0)
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ids)
})

test('a failed read never authorizes overwriting a plan saved in another tab', () => {
  const storage = memoryStorage(JSON.stringify(['elsewhere']))
  let blocked = true
  const flaky = { ...storage, getItem(key) {
    if (blocked) throw new Error('read blocked')
    return storage.getItem(key)
  } }
  const store = createPickStore(() => flaky)
  store.subscribe(() => {})
  store.toggle('mine')
  assert.equal(store.isSaved(), false)
  assert.deepEqual(store.getSnapshot(), ['mine'])
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['elsewhere'])
  blocked = false
  store.toggle('later')
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['elsewhere', 'mine', 'later'])
  assert.equal(store.isSaved(), true)
})

test('two tabs on one storage keep each other\'s marks when one acts on a stale list', () => {
  const storage = memoryStorage()
  const a = createPickStore(() => storage)
  const b = createPickStore(() => storage)
  a.subscribe(() => {})
  b.subscribe(() => {})
  // B has not seen A's storage event yet.
  a.toggle('from-a')
  b.toggle('from-b')
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['from-a', 'from-b'])
  assert.deepEqual(b.getSnapshot(), ['from-a', 'from-b'])

  // Both mark the same night; neither drops the other's earlier mark.
  a.toggle('both')
  b.toggle('both')
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['from-a', 'from-b', 'both'])

  // A removal from a stale list removes only that id.
  a.toggle('late-a')
  b.toggle('from-b')
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['from-a', 'both', 'late-a'])

  // Clearing removes what this tab showed, not a mark it never saw.
  a.toggle('unseen')
  b.clear()
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['unseen'])
})

test('a stale tab cannot push a full plan past the limit', () => {
  const ids = Array.from({ length: MAX_PICKS - 1 }, (_, i) => 'n' + i)
  const storage = memoryStorage(JSON.stringify(ids))
  const a = createPickStore(() => storage)
  const b = createPickStore(() => storage)
  a.subscribe(() => {})
  b.subscribe(() => {})
  a.toggle('a')
  b.toggle('b')
  const stored = JSON.parse(storage.data.get(PLAN_KEY))
  assert.equal(stored.length, MAX_PICKS)
  assert.deepEqual(stored, [...ids, 'a'])
  assert.deepEqual(b.getSnapshot(), stored)
})

test('a failed re-read keeps earlier marks and the saved state change is announced', () => {
  const storage = memoryStorage(JSON.stringify(['a']))
  let broken = false
  const flaky = { ...storage, getItem: key => { if (broken) throw new Error('denied'); return storage.getItem(key) } }
  const target = events()
  const store = createPickStore(() => flaky, () => target)
  let calls = 0
  store.subscribe(() => calls++)
  assert.deepEqual(store.getSnapshot(), ['a'])
  broken = true
  target.emit({ key: PLAN_KEY, storageArea: flaky })
  assert.deepEqual(store.getSnapshot(), ['a'])
  assert.equal(store.isSaved(), false)
  assert.equal(calls, 1)
  broken = false
  target.emit({ key: PLAN_KEY, storageArea: flaky })
  assert.deepEqual(store.getSnapshot(), ['a'])
  assert.equal(store.isSaved(), true)
  assert.equal(calls, 2)
})

test('marks kept in memory after a quota error merge with another tab\'s marks once storage works', () => {
  const storage = memoryStorage(JSON.stringify(['old']))
  let full = false
  const quota = { ...storage, setItem: (key, value) => { if (full) throw new Error('QuotaExceededError'); storage.setItem(key, value) } }
  const target = events()
  const store = createPickStore(() => quota, () => target)
  store.subscribe(() => {})
  full = true
  store.toggle('mine')
  store.toggle('old')
  assert.deepEqual(store.getSnapshot(), ['mine'])
  assert.equal(store.isSaved(), false)
  // Another tab adds a mark; this tab shows it and keeps its own changes.
  storage.data.set(PLAN_KEY, JSON.stringify(['old', 'other']))
  target.emit({ key: PLAN_KEY, storageArea: quota })
  assert.deepEqual(store.getSnapshot(), ['other', 'mine'])
  assert.equal(store.isSaved(), false)
  // A second change from the other tab arrives with no event before access returns.
  storage.data.set(PLAN_KEY, JSON.stringify(['old', 'other', 'quiet']))
  full = false
  store.toggle('later')
  assert.equal(store.isSaved(), true)
  assert.deepEqual(JSON.parse(storage.data.get(PLAN_KEY)), ['other', 'quiet', 'mine', 'later'])
})
