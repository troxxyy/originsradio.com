import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  entryPoints: ['src/app/lib/radioSchedule.ts'], bundle: true, platform: 'node', format: 'esm', write: false,
})
const { buildRadioWeek, radioClock, radioPosition, resolveCurrentSlot } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

const monday = '2026-12-14'
const show = (id, time, duration = 60, overrides = {}) => ({
  id, title: id, weekStartDate: monday, dayOfWeek: 0, startTimeLocal: time, durationMinutes: duration,
  timezone: 'Europe/Istanbul', contentType: 'set', set: { audio_url: '/test.mp3' }, ...overrides,
})
const instant = (time, day = monday) => new Date(`${day}T${time}+03:00`)
const at = (rows, time, day) => resolveCurrentSlot(rows, instant(time, day))

test('broadcasts respect the exact start and exclusive end, including seconds', () => {
  const rows = [show('a', '19:00'), show('b', '20:00:30')]
  assert.equal(at(rows, '18:59:59.999'), null)
  assert.equal(at(rows, '19:00').secondsSinceStart, 0)
  assert.equal(at(rows, '19:58').item.id, 'a')
  assert.equal(at(rows, '19:59:59.999').secondsSinceStart, 3599)
  assert.equal(at(rows, '20:00'), null)
  assert.equal(at(rows, '20:00:30').item.id, 'b')
  assert.equal(at(rows, '21:00:30'), null)
})

test('a later start interrupts the previous recording permanently, even inside one hour', () => {
  const rows = [show('short', '19:40', 6), show('long', '19:15', 120)]
  const { days, slots } = buildRadioWeek(rows, monday)
  assert.deepEqual(days[0].slots.map(slot => slot.item.id), ['long', 'short'])
  assert.deepEqual(slots[0].endsAtUtc, instant('19:40'))
  assert.equal(at(rows, '19:39').item.id, 'long')
  assert.equal(at(rows, '19:40').item.id, 'short')
  assert.equal(at(rows, '19:46'), null)
  assert.equal(at(rows, '20:50'), null)
})

test('a scheduled row without audio is not marked on air, even when another show precedes it', () => {
  const rows = [
    show('recording', '19:00', 70),
    show('placeholder', '20:00', 60, { streamUrl: ' ', set: { audio_url: '' } }),
    show('stream', '21:00', 60, { contentType: 'stream', streamUrl: '/live', set: null }),
  ]
  assert.equal(at(rows, '19:59:59').isLiveStream, true)
  assert.equal(at(rows, '20:00').item.id, 'placeholder')
  assert.equal(at(rows, '20:00').isLiveStream, false)
  assert.equal(at(rows, '21:00').isLiveStream, true)
})

test('simultaneous listings remain visible without selecting two sources or depending on row order', () => {
  const rows = [show('unavailable', '19:00', 60, { set: null }), show('b', '19:00'), show('a', '19:00', 30)]
  for (const input of [rows, [...rows].reverse()]) {
    const { slots } = buildRadioWeek(input, monday)
    assert.equal(slots.length, 1)
    assert.equal(slots[0].item.id, 'a')
    assert.deepEqual(slots[0].simultaneous.map(item => item.id), ['b', 'unavailable'])
    assert.equal(at(input, '19:45'), null)
  }
})

test('last Sunday can still play on Monday without overwriting the new week or repeating dated shows', () => {
  const last = show('old', '23:00', 78, { dayOfWeek: 6, weekStartDate: '2026-12-07' })
  const rows = [last, show('new', '23:00', 61, { dayOfWeek: 6 })]
  const { days, slots } = buildRadioWeek(rows, monday)
  assert.deepEqual(days.flatMap(day => day.slots.map(slot => slot.item.id)), ['new'])
  const { currentSlot, nextSlot } = radioPosition(slots, instant('00:17:59'))
  assert.equal(currentSlot.item.id, 'old')
  assert.equal(currentSlot.secondsSinceStart, 4679)
  assert.equal(nextSlot.item.id, 'new')
  assert.equal(at(rows, '00:18'), null)
  assert.equal(at([last], '23:15', '2026-12-20'), null)
})

test('recurring templates cross Sunday midnight, even at New Year', () => {
  const rows = [show('repeat', '23:30', 120, { dayOfWeek: 6, weekStartDate: null })]
  assert.equal(at(rows, '00:20', '2027-01-04').secondsSinceStart, 3000)
  assert.equal(at(rows, '01:30', '2027-01-04'), null)
  const week = buildRadioWeek(rows, '2026-12-28')
  assert.equal(week.days[6].date, '2027-01-03')
  assert.equal(week.days[6].slots.length, 1)
})

test('previous query data keeps Sunday on air while the new Monday schedule loads', () => {
  const oldRows = [
    show('previous Monday', '21:00', 60, { weekStartDate: '2026-12-07' }),
    show('Sun 23', '23:00', 78, { dayOfWeek: 6, weekStartDate: '2026-12-07' }),
  ]
  const oldWeek = buildRadioWeek(oldRows, '2026-12-07')
  const before = radioPosition(oldWeek.slots, instant('23:59:59', '2026-12-13')).currentSlot
  const pending = buildRadioWeek(oldRows, monday)
  const handoff = radioPosition(pending.slots, instant('00:00'))
  assert.equal(handoff.currentSlot.item.id, before.item.id)
  assert.equal(handoff.currentSlot.secondsSinceStart, before.secondsSinceStart + 1)
  assert.equal(handoff.nextSlot, null)
  assert.equal(pending.days.flatMap(day => day.slots).length, 0)
  const fresh = buildRadioWeek([...oldRows, show('Monday', '00:10')], monday)
  assert.equal(radioPosition(fresh.slots, instant('00:10')).currentSlot.item.id, 'Monday')
})

test('programme days use Istanbul dates even when source rows have another timezone', () => {
  const rows = [show('late', '22:50', 45, { timezone: 'UTC' })]
  const { days } = buildRadioWeek(rows, monday)
  assert.equal(days[0].slots.length, 0)
  assert.equal(days[1].slots[0].item.id, 'late')
  assert.equal(at(rows, '01:55', '2026-12-15').secondsSinceStart, 300)
})

test('duration is elapsed time through daylight saving changes and nonexistent starts are skipped', () => {
  const spring = { dayOfWeek: 6, weekStartDate: '2026-03-23', timezone: 'Europe/Berlin' }
  const rows = [show('on time', '01:30', 60, spring), show('no such hour', '02:30', 90, spring)]
  const current = resolveCurrentSlot(rows, new Date('2026-03-29T01:10:00Z'))
  assert.equal(current.item.id, 'on time')
  assert.equal(current.secondsSinceStart, 2400)
  assert.equal(current.endsAtUtc.toISOString(), '2026-03-29T01:30:00.000Z')
  assert.equal(resolveCurrentSlot(rows, new Date('2026-03-29T01:30:00Z')), null)
  const autumn = show('long', '01:30', 120, { ...spring, weekStartDate: '2026-10-19' })
  assert.equal(resolveCurrentSlot([autumn], new Date('2026-10-25T01:20:00Z')).secondsSinceStart, 6600)
  assert.equal(resolveCurrentSlot([autumn], new Date('2026-10-25T01:30:00Z')), null)
})

test('malformed rows cannot create phantom midnight programmes or suppress the rest of the week', () => {
  const rows = [
    ...['TBD', '24:00', '19:60', '19:00:75', ''].map(time => show('bad time', time)),
    show('bad week', '19:00', 60, { weekStartDate: '2026-02-30' }),
    show('not Monday', '19:00', 60, { weekStartDate: '2026-12-15' }),
    show('bad day', '19:00', 60, { dayOfWeek: 7 }),
    show('bad timezone', '19:00', 60, { timezone: 'Invalid/Zone', weekStartDate: null }),
    show('bad length', '19:00', -1), show('good', '20:0'),
  ]
  assert.deepEqual(buildRadioWeek(rows, monday).slots.map(slot => slot.item.id), ['good'])
  assert.equal(at(rows, '00:10'), null)
  assert.equal(at(rows, '20:30').item.id, 'good')
  assert.equal(resolveCurrentSlot(rows, new Date('invalid')), null)
})

test('seven three-show nights retain real gaps, midnight endings and every announced start', () => {
  const durations = [[70, 77, 61], [60, 71, 60], [71, 77, 180], [56, 58, 114], [61, 114, 60], [6, 70, 61], [78, 61, 78]]
  const rows = durations.flatMap((lengths, dayOfWeek) => lengths.map((duration, index) =>
    show(`${dayOfWeek}-${index}`, `${index + 21}:00:00`, duration, { dayOfWeek })))
  const { slots, days } = buildRadioWeek(rows, monday)
  assert.deepEqual(days.map(day => day.slots.length), Array(7).fill(3))
  for (const slot of slots) {
    const { currentSlot } = radioPosition(slots, slot.startedAtUtc)
    assert.equal(currentSlot.item.id, slot.item.id)
    assert.equal(currentSlot.secondsSinceStart, 0)
  }
  assert.equal(at(rows, '22:00').item.id, '0-1')
  assert.equal(at(rows, '01:59:59', '2026-12-17').item.id, '2-2')
  assert.equal(at(rows, '02:00', '2026-12-17'), null)
  const gap = radioPosition(slots, instant('21:06', '2026-12-19'))
  assert.equal(gap.currentSlot, null)
  assert.equal(gap.nextSlot.item.id, '5-1')
  assert.equal(radioPosition(slots, instant('23:05', '2026-12-20')).nextSlot, null)
})

test('an Istanbul show keeps its real start when this time is skipped on the listener’s clock', () => {
  for (const [weekStartDate, day] of [['2026-03-02', '2026-03-08'], ['2026-03-23', '2026-03-29']]) {
    const rows = [show('early', '02:15', 45, { dayOfWeek: 6, weekStartDate })]
    const current = at(rows, '02:20', day)
    assert.equal(current?.secondsSinceStart, 300)
    assert.equal(radioClock(current.startedAtUtc), '02:15')
  }
})
