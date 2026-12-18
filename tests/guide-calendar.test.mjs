import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/app/thisweek/calendar.ts'], bundle: true, platform: 'browser', format: 'esm', write: false,
})
const { buildCalendar, checkPlan } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const now = new Date('2026-12-17T21:01:02.123Z')
const url = 'https://bugece.co/tr/event/gece?city=ankara&lang=tr'
const source = (start, link = url) => ({ label: 'Bugece', start, url: link })
function night(id, fields = {}) {
  return {
    id, city: 'Ankara', venue: 'Örnek', date: '2026-12-18', timeZone: 'Europe/Istanbul',
    title: 'Gece', artists: [], genres: [], sources: [source('00:30')], ...fields,
  }
}
const exportList = nights => buildCalendar(nights, 'en', now)
const shared = nights => checkPlan(nights).shared
const unfold = text => text.replace(/\r\n /g, '')

test('a local midnight rolls back to UTC the previous day, with a stable UID and no invented end', () => {
  const row = night('b7f415bff884441df111')
  const { text, included, skipped } = exportList([row])
  assert.deepEqual(included, [row.id])
  assert.deepEqual(skipped, [])
  const lines = unfold(text).split('\r\n')
  assert.deepEqual(lines.slice(0, 2), ['BEGIN:VCALENDAR', 'VERSION:2.0'])
  assert.deepEqual(lines.slice(-3), ['END:VEVENT', 'END:VCALENDAR', ''])
  for (const line of [
    'DTSTAMP:20261217T210102Z', 'DTSTART:20261217T213000Z', 'UID:' + row.id + '@originsradio.com',
    'SUMMARY:Gece', 'LOCATION:Örnek\\, Ankara', 'URL:' + url,
  ]) assert.ok(lines.includes(line), line)
  assert.doesNotMatch(text, /DTEND|DURATION|TZID=|VALARM/)
  const later = buildCalendar([{ ...row, sources: [source('20:15')] }], 'tr', new Date('2026-12-18T12:30:00Z'))
  assert.equal(later.text.match(/UID:.+/)[0], text.match(/UID:.+/)[0])
  assert.match(unfold(later.text), /Duyurulan yerel saat 20:15 \(Europe\/Istanbul\)/)
})

test('different dates, daylight rules and non-hour offsets use the venue clock only', () => {
  const { text, skipped } = exportList([
    night('summer', { date: '2026-07-01', timeZone: 'Europe/Bucharest', sources: [source('21:30')] }),
    night('winter', { timeZone: 'Europe/Bucharest', sources: [source('21:30')] }),
    night('west', { timeZone: 'America/New_York', date: '2026-12-31', sources: [source('23:45')] }),
    night('east', { timeZone: 'Asia/Kathmandu', date: '2028-02-29', sources: [source('05:45')] }),
  ])
  assert.deepEqual(skipped, [])
  assert.deepEqual(text.match(/DTSTART:.+/g), [
    'DTSTART:20260701T183000Z', 'DTSTART:20261218T193000Z', 'DTSTART:20270101T044500Z', 'DTSTART:20280229T000000Z',
  ])
})

test('gaps and overlaps including thirty-minute clock changes are not silently normalized', () => {
  const rows = [
    night('gap', { date: '2026-03-29', timeZone: 'Europe/Berlin', sources: [source('02:15')] }),
    night('overlap', { date: '2026-10-25', timeZone: 'Europe/Berlin', sources: [source('02:15')] }),
    night('half-gap', { date: '2026-10-04', timeZone: 'Australia/Lord_Howe', sources: [source('02:15')] }),
    night('half-overlap', { date: '2026-04-05', timeZone: 'Australia/Lord_Howe', sources: [source('01:45')] }),
    night('before', { date: '2026-03-29', timeZone: 'Europe/Berlin', sources: [source('01:59')] }),
    night('after', { date: '2026-03-29', timeZone: 'Europe/Berlin', sources: [source('03:00')] }),
  ]
  const { included, skipped, text } = exportList(rows)
  assert.deepEqual(included, ['before', 'after'])
  assert.deepEqual(skipped, ['gap', 'overlap', 'half-gap', 'half-overlap'])
  assert.deepEqual(text.match(/DTSTART:.+/g), ['DTSTART:20260329T005900Z', 'DTSTART:20260329T010000Z'])
})

test('each id is reported once, even when repeated, disputed or missing a start', () => {
  const { text, included, skipped } = exportList([
    night('agreed', { sources: [source(null, 'https://khidi.ge/night'), source('00:30')] }),
    night('agreed'), night('unknown', { sources: [source(null)] }), night('missing', { sources: [] }),
    night('disputed', { sources: [source('23:45'), source('23:59')] }),
    night('duplicate'), night('duplicate', { sources: [source('00:45')] }),
    night('moved'), night('moved', { date: '2026-12-19' }),
  ])
  assert.deepEqual(included, ['agreed'])
  assert.deepEqual(skipped, ['unknown', 'missing', 'disputed', 'duplicate', 'moved'])
  assert.equal(text.match(/BEGIN:VEVENT/g).length, 1)
  assert.ok(unfold(text).includes('URL:' + url))
  assert.doesNotMatch(text, /khidi/)
})

test('invalid dates, clocks, ids and venue fields produce no calendar', () => {
  const invalid = [
    night('bad-day', { date: '2026-02-29' }), night('bad-month', { date: '2026-13-01' }),
    night('yearless', { date: 'December 18' }), night('zone', { timeZone: 'Not/A_Zone' }),
    night('offset', { timeZone: '+03:00' }), night('hours', { sources: [source('24:00')] }),
    night('minutes', { sources: [source('22:60')] }), night('blank', { title: ' ' }),
    night('incomplete', { city: '' }), night('invalid\r\nX-ATTACH:malicious'),
  ]
  assert.deepEqual(exportList(invalid), { text: '', included: [], skipped: invalid.map(n => n.id) })
  assert.deepEqual(exportList([]), { text: '', included: [], skipped: [] })
  assert.equal(buildCalendar([night('empty')], 'en', new Date(NaN)).text, '')
})

test('the URL must be an allowed HTTPS listing for the published time', () => {
  const urls = [
    'https://bugece.co.evil.test/event', 'http://bugece.co/event', 'https://a@bugece.co/event',
    'https://bugece.co:123/event', 'https://bugece.co/', 'file:///var/data', 'javascript:alert(1)',
    'https://bugece.co/event\r\nBEGIN:VALARM', 'https://bugece.co\\@other.test/event',
    'https://bugece.co/event%0D%0Ax', 'https://bugece.co/%zz', 'https:///bugece.co/event',
  ]
  const rejected = urls.map((link, i) => night('bad-' + i, { sources: [source('20:00', link), source(null)] }))
  assert.equal(exportList(rejected).text, '')
  for (const link of ['https://www.biletinial.com/tr/event', 'https://drugstorebeograd.com/']) {
    const { text } = exportList([night('url', { sources: [source('20:00', link)] })])
    assert.ok(unfold(text).includes('URL:' + link))
  }
})

test('folds at UTF-8 boundaries, escapes TEXT separators and prevents content-line injection', () => {
  const title = 'İzmir 🎧 界'.repeat(22) + '\\;,\r\nBEGIN:VALARM\nX-OTHER:\u0000'
  const { text } = exportList([night('multibyte', {
    title, venue: 'A;B\\C', city: 'Bükreş\rEND:VEVENT', sources: [source('02:00', url + '&a=' + 'a'.repeat(225))],
  })])
  const lines = text.split('\r\n')
  assert.ok(lines.filter(line => line.startsWith(' ')).length >= 5)
  for (const line of lines) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75)
    assert.equal(Buffer.from(line).toString('utf8'), line)
    assert.doesNotMatch(line, /\p{Cc}/u)
  }
  const logical = unfold(text).split('\r\n')
  assert.ok(logical.includes('SUMMARY:' + 'İzmir 🎧 界'.repeat(22) + '\\\\' + '\\;' + '\\,' + '\\nBEGIN:VALARM\\nX-OTHER: '))
  assert.ok(logical.includes('LOCATION:A\\;B\\\\C\\, Bükreş\\nEND:VEVENT'))
  assert.equal(logical.filter(line => line === 'END:VEVENT').length, 1)
  assert.ok(!logical.includes('BEGIN:VALARM'))
  assert.ok(logical.includes('URL:' + url + '&a=' + 'a'.repeat(225)))
})

test('same-start notes compare verified UTC instants across venues and time zones', () => {
  const rows = [
    night('ankara', { venue: 'Kulüp A' }),
    // 23:30 in Bucharest is 21:30 UTC, the same instant as 00:30 in Ankara.
    night('bucharest', { city: 'Bükreş', venue: 'Club B', date: '2026-12-17', timeZone: 'Europe/Bucharest', sources: [source('23:30')] }),
    // Same wall clock in another zone is a different instant.
    night('belgrade', { city: 'Belgrad', venue: 'Club C', timeZone: 'Europe/Belgrade', sources: [source('00:30')] }),
    // A second id at the same venue and instant may be one event listed twice.
    night('ankara-copy', { venue: ' kulüp  a ', title: 'Gece tekrar' }),
    // Disputed, missing, invalid and gap starts are never compared.
    night('disputed', { venue: 'D', sources: [source('00:30'), source('00:45')] }),
    night('unknown', { venue: 'E', sources: [source(null)] }),
    night('bad-zone', { venue: 'F', timeZone: 'Not/A_Zone' }),
    night('gap', { venue: 'G', date: '2026-03-29', timeZone: 'Europe/Berlin', sources: [source('02:15')] }),
    // A repeated record of one id keeps its single start and is counted once.
    night('repeat', { venue: 'H' }), night('repeat', { venue: 'H' }),
  ]
  const notes = shared(rows)
  assert.deepEqual(Object.fromEntries(notes), { ankara: 2, bucharest: 2, 'ankara-copy': 2, repeat: 2 })
  // Notes use exactly the starts written to the calendar file.
  const { text, included } = exportList(rows)
  const starts = Object.fromEntries(included.map((id, i) => [id, text.match(/DTSTART:.+/g)[i]]))
  for (const id of notes.keys()) assert.equal(starts[id], 'DTSTART:20261217T213000Z')
  assert.equal(starts.belgrade, 'DTSTART:20261217T233000Z')
})

test('a lone night, or nights at distinct instants, get no same-start note', () => {
  assert.equal(shared([night('alone')]).size, 0)
  assert.equal(shared([]).size, 0)
  assert.equal(shared([night('a', { venue: 'A' }), night('b', { venue: 'B', sources: [source('00:45')] })]).size, 0)
  // A moved duplicate of one id has no verified start, so nothing is compared.
  assert.equal(shared([night('m', { venue: 'A' }), night('m', { date: '2026-12-19' }), night('n', { venue: 'B' })]).size, 0)
})

test('the on-screen check matches the calendar file without building its text', () => {
  const rows = [
    night('a', { venue: 'A' }), night('b', { venue: 'B' }), night('c', { venue: 'C' }),
    night('d', { venue: 'D', sources: [source(null)] }), night('e', { venue: 'E', date: '2026-02-29' }),
  ]
  const check = checkPlan(rows)
  const file = exportList(rows)
  assert.deepEqual([check.included, check.skipped], [file.included, file.skipped])
  assert.deepEqual(Object.keys(check), ['included', 'skipped', 'shared'])
  // Counts are other venues, not other nights: three venues give two each.
  assert.deepEqual(Object.fromEntries(check.shared), { a: 2, b: 2, c: 2 })
  assert.deepEqual(checkPlan([]), { included: [], skipped: [], shared: new Map() })
})

test('many listings at one venue and instant stay a single venue', () => {
  const rows = Array.from({ length: 3000 }, (_, i) => night('same-' + i, { venue: i % 2 ? 'Örnek' : ' örnek ' }))
  assert.equal(shared(rows).size, 0)
  rows.push(night('other', { venue: 'Başka' }))
  const notes = shared(rows)
  assert.equal(notes.size, 3001)
  assert.ok([...notes.values()].every(n => n === 1))
})
