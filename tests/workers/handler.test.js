import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { NOT_FOUND_PATH, createHandleWorkerRequest } from '../../workers/handler.ts'

const NOT_FOUND_HTML = '<!doctype html><title>not found</title>'
const NOT_FOUND_ETAG = '"not-found-etag"'
const HTML_ACCEPT = 'text/html,application/xhtml+xml,*/*;q=0.8'

// An ASSETS that has /works and the 404 page, and answers 404 for the rest
// (`not_found_handling: "none"`).
const createEnv = (env = {}) => {
  const requests = []
  const fetch = async (request) => {
    requests.push(request)
    const { pathname } = new URL(request.url)
    if (pathname === NOT_FOUND_PATH) {
      // Like the real ASSETS: an ETag, and a 304 for a matching If-None-Match.
      if (request.headers.get('If-None-Match') === NOT_FOUND_ETAG) {
        return new Response(null, { status: 304, headers: { ETag: NOT_FOUND_ETAG } })
      }
      return new Response(NOT_FOUND_HTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: NOT_FOUND_ETAG },
      })
    }
    if (pathname === '/works') {
      return new Response('works page', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    }
    return new Response('Not Found', { status: 404 })
  }
  return { requests, env: { ASSETS: { fetch }, ...env } }
}

const handle = createHandleWorkerRequest()
const page = (path, headers = {}) =>
  new Request(`https://garasu.test${path}`, { headers: { Accept: HTML_ACCEPT, ...headers } })
const basic = (user, pass) => `Basic ${btoa(`${user}:${pass}`)}`

describe('pages and files', () => {
  it('returns a page ASSETS has as it is', async () => {
    const { env } = createEnv()
    const response = await handle(page('/works'), env)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), 'works page')
  })

  it('answers an unknown page with the 404 page and a 404 status', async () => {
    const { env } = createEnv()
    const response = await handle(page('/nope'), env)
    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type'), /text\/html/)
    assert.equal(await response.text(), NOT_FOUND_HTML)
  })

  it('sends no validators with the 404 page, and still sends it to a conditional request', async () => {
    const { env } = createEnv()
    const first = await handle(page('/nope'), env)
    assert.equal(first.headers.get('ETag'), null)
    const second = await handle(page('/nope', { 'If-None-Match': NOT_FOUND_ETAG }), env)
    assert.equal(second.status, 404)
    assert.equal(await second.text(), NOT_FOUND_HTML)
  })

  it('answers a HEAD for an unknown page with a 404 and no body', async () => {
    const { env } = createEnv()
    const response = await handle(
      new Request('https://garasu.test/nope', { method: 'HEAD', headers: { Accept: HTML_ACCEPT } }),
      env
    )
    assert.equal(response.status, 404)
    assert.equal(await response.text(), '')
  })

  it('answers an unknown file with a plain 404, not a page', async () => {
    const { env } = createEnv()
    const response = await handle(
      new Request('https://garasu.test/downloads/gone.zip', { headers: { Accept: '*/*' } }),
      env
    )
    assert.equal(response.status, 404)
    assert.equal(await response.text(), 'Not Found')
  })

  for (const path of ['/404', '/404.html', '/404/']) {
    it(`treats the 404 page's own URL ${path} as missing`, async () => {
      const { env } = createEnv()
      const response = await handle(page(path), env)
      assert.equal(response.status, 404)
      assert.equal(await response.text(), NOT_FOUND_HTML)
    })
  }
})

describe('Basic auth', () => {
  const secrets = { BASIC_AUTH_USER: 'user', BASIC_AUTH_PASS: 'pass' }

  it('is off when neither secret is set', async () => {
    const { env } = createEnv()
    assert.equal((await handle(page('/works'), env)).status, 200)
  })

  it('asks for credentials before anything reaches ASSETS', async () => {
    const { env, requests } = createEnv(secrets)
    const response = await handle(page('/works'), env)
    assert.equal(response.status, 401)
    assert.match(response.headers.get('WWW-Authenticate'), /Basic realm="garasu"/)
    assert.equal(requests.length, 0)
  })

  it('rejects wrong credentials', async () => {
    const { env } = createEnv(secrets)
    const response = await handle(page('/works', { Authorization: basic('user', 'nope') }), env)
    assert.equal(response.status, 401)
  })

  it('lets the right credentials through, to pages and to the 404 page', async () => {
    const { env } = createEnv(secrets)
    const headers = { Authorization: basic('user', 'pass') }
    assert.equal((await handle(page('/works', headers), env)).status, 200)
    assert.equal((await handle(page('/nope', headers), env)).status, 404)
  })

  it('covers the 404 page too', async () => {
    const { env } = createEnv(secrets)
    assert.equal((await handle(page('/nope'), env)).status, 401)
    assert.equal((await handle(page('/404'), env)).status, 401)
  })

  it('fails closed when only one secret is set', async () => {
    const { env } = createEnv({ BASIC_AUTH_USER: 'user' })
    assert.equal((await handle(page('/works'), env)).status, 503)
  })
})
