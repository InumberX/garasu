import { afterEach, describe, expect, it, vi } from 'vitest'

import { getPageMeta } from '../../src/utils/meta'

const SITE = new URL('https://garasu.test')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getPageMeta', () => {
  it('uses the site title, description and OGP image on a page that gives none', () => {
    const meta = getPageMeta({ pathname: '/', site: SITE })
    expect(meta.title).toBe('garasu(development) — 3DCG とシェーダー作品の展示室')
    expect(meta.description).toContain('展示室')
    expect(meta.ogImage.href).toBe('https://garasu.test/assets/img/img-ogp.jpg')
    expect(meta.ogType).toBe('website')
  })

  it('appends the site name to a page title and marks the page as an article', () => {
    const meta = getPageMeta({ title: 'MYRIAD', pathname: '/works/myriad', site: SITE })
    expect(meta.title).toBe('MYRIAD | garasu(development)')
    expect(meta.ogType).toBe('article')
  })

  it('resolves the canonical URL and a page image against the site', () => {
    const meta = getPageMeta({
      title: 'MYRIAD',
      image: '/_astro/thumb.jpg',
      pathname: '/works/myriad',
      site: SITE,
    })
    expect(meta.canonical.href).toBe('https://garasu.test/works/myriad')
    expect(meta.ogImage.href).toBe('https://garasu.test/_astro/thumb.jpg')
  })

  it('names the page as it is served, without the file name the build gives it', () => {
    const canonical = (pathname: string) => getPageMeta({ pathname, site: SITE }).canonical.href
    expect(canonical('/index.html')).toBe('https://garasu.test/')
    expect(canonical('/works.html')).toBe('https://garasu.test/works')
    expect(canonical('/works/myriad.html')).toBe('https://garasu.test/works/myriad')
    expect(canonical('/works')).toBe('https://garasu.test/works')
  })

  it('asks search engines to stay away only when NO_INDEX is true', () => {
    vi.stubEnv('NO_INDEX', 'false')
    expect(getPageMeta({ pathname: '/', site: SITE }).noIndex).toBe(false)
    vi.stubEnv('NO_INDEX', 'true')
    expect(getPageMeta({ pathname: '/', site: SITE }).noIndex).toBe(true)
  })
})
