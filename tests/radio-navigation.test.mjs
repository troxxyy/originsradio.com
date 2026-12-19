import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import nextConfig from '../next.config.mjs'

const require = createRequire(import.meta.url)
const { getRedirectUrl, unstable_getResponseFromNextConfig } = require('next/experimental/testing/server')
const origin = 'https://originsradio.com'
const route = path => unstable_getResponseFromNextConfig({ url: origin + path, nextConfig })

test('the short radio URL preserves campaign parameters and points to the programme', async () => {
  const response = await route('/radio?utm_source=poster')
  assert.equal(response.status, 308)
  assert.equal(getRedirectUrl(response), origin + '/radio/schedule?utm_source=poster')
})

test('programme, legacy profiles and sibling routes are not redirected by the shortcut', async () => {
  for (const path of ['/radio/schedule', '/radio/other', '/radiohead', '/artists/furk', '/thisweek']) {
    assert.equal((await route(path)).headers.get('location'), null, path)
  }
})
