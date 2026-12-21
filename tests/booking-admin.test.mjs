import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)

// Bundle a server file with its backends replaced, so nothing leaves the test.
async function load(entry, stubs, env = {}) {
  const { outputFiles } = await build({
    entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', write: false, external: Object.keys(stubs), tsconfig: 'tsconfig.json',
  })
  const module = { exports: {} }
  vm.runInThisContext(`(function (module, exports, require, process, console) {${outputFiles[0].text}\n})`)(
    module, module.exports, name => stubs[name] ?? require(name), { env }, { ...console, warn() {}, error() {} })
  return module.exports
}

function backend({ counts = [0, 0], insertError = null, artists = [{ id: 'a1', slug: 'dj-one', name: 'DJ One' }], configured = true } = {}) {
  const saved = [], sent = []
  let query = 0
  const result = () => ({ count: counts[query++ % 2], error: null })
  const database = {
    from(table) {
      assert.equal(table, 'booking_requests')
      return {
        select: () => {
          const chain = { eq: () => chain, gte: async () => result() }
          return chain
        },
        insert: async row => { if (!insertError) saved.push(row); return { error: insertError } },
      }
    },
  }
  return { saved, sent, stubs: {
    '@/lib/public-content': { getPublicArtists: async () => artists },
    '@/lib/supabase': { getSupabaseAdminClient: () => (configured ? database : null) },
    resend: { Resend: class { emails = { send: async mail => { sent.push(mail); return { error: null } } } } },
  } }
}

const valid = { kind: 'night', lang: 'tr', city: ' Ankara ', date: '2099-01-02', name: 'Test Kişi', email: 'Person@Example.com', consent: true, notes: '<b>not</b>' }
const post = (body, headers = {}) => new Request('https://originsradio.com/api/booking', {
  method: 'POST', headers: { host: 'originsradio.com', origin: 'https://originsradio.com', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
})
const route = (state, env = { RESEND_API_KEY: 'test' }) => load('src/app/api/booking/route.ts', state.stubs, env)

test('a request is saved first, then mailed to the team and acknowledged', async () => {
  const state = backend()
  const response = await (await route(state)).POST(post(valid))
  assert.equal(response.status, 200)
  assert.equal(state.saved[0].city, 'Ankara')
  assert.equal(state.saved[0].email, 'person@example.com')
  assert.equal(state.saved[0].artist_id, null)
  assert.deepEqual(state.sent.map(mail => mail.to[0]), ['info@originsradio.com', 'person@example.com'])
  assert.equal(state.sent[0].replyTo, 'person@example.com')
  assert.ok(state.sent.every(mail => !mail.html), 'mail is plain text')
  assert.doesNotMatch(state.sent[1].text, /not<|Test Kişi|Ankara/, 'the receipt repeats no visitor text')
})

test('an Origins artist must exist in the public roster', async () => {
  const state = backend()
  const { POST } = await route(state)
  assert.equal((await POST(post({ ...valid, kind: 'artist', artistSlug: 'dj-one' }))).status, 200)
  assert.equal(state.saved[0].artist_name, 'DJ One')
  const unknown = await POST(post({ ...valid, kind: 'artist', artistSlug: 'nobody' }))
  assert.deepEqual([unknown.status, (await unknown.json()).fields], [400, ['artistSlug']])
  assert.equal((await POST(post({ ...valid, kind: 'artist' }))).status, 400)
  assert.equal(state.saved.length, 1)
})

test('wrong details name the field; bots and other sites save nothing', async () => {
  const state = backend()
  const { POST } = await route(state)
  for (const [change, field] of [[{ email: 'x' }, 'email'], [{ city: ' ' }, 'city'], [{ date: '2020-01-01' }, 'date'],
    [{ date: '2099-02-31' }, 'date'], [{ consent: false }, 'consent'], [{ capacity: '-4' }, 'capacity'], [{ name: 'a' }, 'name']]) {
    const response = await POST(post({ ...valid, ...change }))
    assert.equal(response.status, 400)
    assert.deepEqual((await response.json()).fields, [field])
  }
  assert.equal((await POST(post({ ...valid, website: 'spam' }))).status, 200)
  assert.equal((await POST(post(valid, { origin: 'https://example.com' }))).status, 403)
  assert.equal((await POST(post('{'))).status, 400)
  assert.equal((await POST(post('x'.repeat(13_000)))).status, 413)
  assert.equal(state.saved.length + state.sent.length, 0)
})

test('an empty date and empty optional fields are kept as unknown', async () => {
  const state = backend()
  await (await route(state)).POST(post({ ...valid, date: '', venue: '', capacity: '', budget: ' ' }))
  const { event_date, venue, capacity, budget } = state.saved[0]
  assert.deepEqual([event_date, venue, capacity, budget], [null, null, null, null])
})

test('limits stop repeated requests; a failed save is never reported as success', async () => {
  for (const counts of [[3, 0], [0, 30]]) {
    const state = backend({ counts })
    assert.equal((await (await route(state)).POST(post(valid))).status, 429)
    assert.equal(state.saved.length + state.sent.length, 0)
  }
  for (const options of [{ insertError: { code: '42P01' } }, { configured: false }]) {
    const state = backend(options)
    assert.equal((await (await route(state)).POST(post(valid))).status, 503)
    assert.equal(state.sent.length, 0)
  }
  const quiet = backend()
  assert.equal((await (await route(quiet, {})).POST(post(valid))).status, 200, 'saved even without mail')
  assert.equal(quiet.saved.length, 1)
})

test('only a verified account on the server list is an admin', async () => {
  const users = { good: { id: 'admin-1' }, other: { id: 'user-2' }, anonymous: { id: 'admin-1', is_anonymous: true } }
  const stubs = { '@supabase/supabase-js': { createClient: () => ({ auth: {
    getUser: async token => (users[token] ? { data: { user: users[token] }, error: null } : { data: {}, error: { code: 'bad' } }),
  } }) } }
  const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'k', MEDIA_ADMIN_USER_IDS: ' admin-1 ,' }
  const ask = async (settings, token) => {
    const { GET } = await load('src/app/api/admin/session/route.ts', stubs, settings)
    const response = await GET(new Request('https://originsradio.com/api/admin/session', token ? { headers: { authorization: `Bearer ${token}` } } : {}))
    return [response.status, (await response.json()).admin]
  }
  assert.deepEqual(await ask(env, 'good'), [200, true])
  assert.deepEqual(await ask(env, 'other'), [403, false])
  for (const token of ['anonymous', 'forged', '']) assert.deepEqual(await ask(env, token), [401, false])
  assert.deepEqual(await ask({ ...env, MEDIA_ADMIN_USER_IDS: '' }, 'good'), [503, false])
})

test('admin pages share the checked guard and never create anonymous editors', async () => {
  const read = file => readFile(file, 'utf8')
  for (const area of ['artistcontrolsecret', 'uploads']) assert.match(await read(`src/app/${area}/layout.tsx`), /<ArtistControlGuard>/)
  const guard = await read('src/app/components/admin/ArtistControlGuard.tsx')
  assert.doesNotMatch(guard, /localStorage|password\s*===/)
  for (const file of ['src/app/artistcontrolsecret/schedule/page.tsx', 'src/app/uploads/page.tsx', 'src/app/lib/supabase-utils.ts']) {
    assert.doesNotMatch(await read(file), /signInAnonymously/, file)
  }
})
