import { type AssetFetcher, createWorkerFetch } from '@inumberx/cloudflare-workers-basic-auth'

import { getLangFromPathname, toLangPath } from '../src/utils/i18n.ts'

// Mirror of the bindings in `wrangler.jsonc` plus the Worker secrets set with
// `wrangler secret put`. Keep it in sync by hand; nothing regenerates it.
export type WorkerEnv = {
  BASIC_AUTH_USER?: string
  BASIC_AUTH_PASS?: string
  ASSETS: AssetFetcher
}

// Astro writes each language's 404 page to 404.html and en/404.html; ASSETS serves them at /404
// and /en/404 (html_handling drops `.html`). A missing path gets the page of its own language:
// whatever is under /en is English.
export const getNotFoundPath = (pathname: string) =>
  toLangPath(getLangFromPathname(pathname), '/404')

// The 404 page is a file in the build output, so ASSETS would answer its own URL with a 200.
// Treat it as missing, so that opening it directly is a 404 like any other unknown path.
const isNotFoundPagePath = (pathname: string) => /^(?:\/en)?\/404(?:\.html|\/)?$/.test(pathname)

const plainNotFound = () => new Response('Not Found', { status: 404 })

// What ASSETS does not have. `not_found_handling` is "none" in wrangler.jsonc, so ASSETS answers
// a plain 404 and the page is put together here:
// - a page navigation (Accept has text/html) gets the site's 404 page, with a 404 status;
// - anything else (an image, a script, a stale download link) gets a plain 404, since a whole
//   page is no use to whatever asked for it.
const createNotFoundResponse = async (request: Request, env: WorkerEnv) => {
  const isPageRequest =
    (request.method === 'GET' || request.method === 'HEAD') &&
    (request.headers.get('Accept') ?? '').includes('text/html')
  if (!isPageRequest) return plainNotFound()

  // The visitor's headers are left out: with an If-None-Match, ASSETS would answer 304 and
  // there would be no page to send.
  const notFoundPath = getNotFoundPath(new URL(request.url).pathname)
  const page = await env.ASSETS.fetch(new Request(new URL(notFoundPath, request.url)))
  if (!page.ok) return plainNotFound()

  // No validators on a 404: they would make the next request conditional for nothing.
  const headers = new Headers(page.headers)
  headers.delete('ETag')
  headers.delete('Last-Modified')
  return new Response(request.method === 'HEAD' ? null : page.body, { status: 404, headers })
}

// garasu is a static site. createWorkerFetch runs Basic auth, then ASSETS for GET/HEAD, then the
// handler for whatever ASSETS answered 404 to. The gate is on only where both secrets are set
// (staging); one without the other fails closed with a 503. The handler is not given `env`, so
// it is built per request with `env` closed over.
export const createHandleWorkerRequest = () => {
  return (request: Request, env: WorkerEnv) => {
    const workerFetch = createWorkerFetch<WorkerEnv>({
      handler: (notFoundRequest) => createNotFoundResponse(notFoundRequest, env),
      realm: 'garasu',
      basicAuth: (workerEnv) => ({
        user: workerEnv.BASIC_AUTH_USER,
        pass: workerEnv.BASIC_AUTH_PASS,
      }),
      // Wrapped here, not before the gate, so that the 404 page's own URL is still behind auth.
      assets: (workerEnv): AssetFetcher => ({
        fetch: (assetRequest) =>
          isNotFoundPagePath(new URL(assetRequest.url).pathname)
            ? plainNotFound()
            : workerEnv.ASSETS.fetch(assetRequest),
      }),
    })
    return workerFetch(request, env)
  }
}
