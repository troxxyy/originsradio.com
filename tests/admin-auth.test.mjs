import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/app/lib/admin-auth-policy.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { allowedAdminIds, combinedAdminIds, isAuthorizedAdmin, adminReturnPath, isAdminSameOrigin, verifyAdmin } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))

const admin = { id: 'admin-id', email: 'admin@example.invalid', is_anonymous: false }
const ordinary = { id: 'ordinary-id', email: 'ordinary@example.invalid', is_anonymous: false }

test('allowlist uses exact user IDs, not email, substring or client metadata', () => {
  assert.deepEqual([...allowedAdminIds(' admin-id, ,another-id,admin-id ')], ['admin-id', 'another-id'])
  assert.equal(isAuthorizedAdmin(admin, 'admin-id'), true)
  assert.equal(isAuthorizedAdmin(ordinary, 'admin-id'), false)
  assert.equal(isAuthorizedAdmin(admin, 'prefix-admin-id'), false)
  assert.equal(isAuthorizedAdmin(admin, ''), false)
  assert.equal(isAuthorizedAdmin({ ...admin, is_anonymous: true }, 'admin-id'), false)
  assert.equal(isAuthorizedAdmin({ id: admin.id }, 'admin-id'), false)
  assert.equal(isAuthorizedAdmin({ ...ordinary, email: admin.email }, 'admin-id'), false)
})

test('only a verified non-anonymous allowlisted user is accepted', async () => {
  assert.deepEqual(await verifyAdmin('valid', 'admin-id', async token => token === 'valid' ? admin : null), admin)
  assert.equal(await verifyAdmin('ordinary', 'admin-id', async () => ordinary), null)
  assert.equal(await verifyAdmin('anonymous', 'admin-id', async () => ({ ...admin, is_anonymous: true })), null)
  assert.equal(await verifyAdmin('invalid', 'admin-id', async () => null), null)
  assert.equal(await verifyAdmin('expired', 'admin-id', async () => { throw new Error('expired') }), null)
})

test('no token or missing allowlist fails closed without a verification request', async () => {
  let calls = 0
  const lookup = async () => { calls++; return admin }
  assert.equal(await verifyAdmin(undefined, 'admin-id', lookup), null)
  assert.equal(await verifyAdmin('valid', '', lookup), null)
  assert.equal(await verifyAdmin('x'.repeat(4000), 'admin-id', lookup), null)
  assert.equal(calls, 0)
})

test('post-login redirects are limited to known admin pages', () => {
  assert.equal(adminReturnPath('/artistcontrolsecret/schedule'), '/artistcontrolsecret/schedule')
  for (const value of [null, '', '/', '//external.example', 'https://external.example', '/artistcontrolsecret/schedule?x=1']) {
    assert.equal(adminReturnPath(value), '/artistcontrolsecret/artists')
  }
})

test('admin session mutations require the browser-visible origin and HTTPS in production', () => {
  assert.equal(isAdminSameOrigin('https://originsradio.com', 'originsradio.com', true), true)
  assert.equal(isAdminSameOrigin('https://preview.example', 'preview.example', true), true)
  assert.equal(isAdminSameOrigin('http://127.0.0.1:18764', '127.0.0.1:18764', false), true)
  assert.equal(isAdminSameOrigin('http://originsradio.com', 'originsradio.com', true), false)
  assert.equal(isAdminSameOrigin('https://foreign.example', 'originsradio.com', true), false)
  assert.equal(isAdminSameOrigin('https://originsradio.com:444', 'originsradio.com', true), false)
  assert.equal(isAdminSameOrigin('null', 'originsradio.com', true), false)
  assert.equal(isAdminSameOrigin(null, 'originsradio.com', true), false)
})

test('separate panel admin allowlist preserves legacy authorized users', () => {
  const value = combinedAdminIds('legacy-admin', 'new-admin')
  assert.equal(isAuthorizedAdmin({ id: 'legacy-admin', is_anonymous: false }, value), true)
  assert.equal(isAuthorizedAdmin({ id: 'new-admin', is_anonymous: false }, value), true)
  assert.equal(isAuthorizedAdmin({ id: 'unrelated-admin', is_anonymous: false }, value), false)
  assert.equal(combinedAdminIds(undefined, 'new-admin'), 'new-admin')
  assert.equal(combinedAdminIds(undefined, undefined), '')
})
