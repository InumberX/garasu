import { afterEach, describe, expect, it, vi } from 'vitest'

import { getPageMeta } from '../../src/utils/meta'

const SITE = new URL('https://garasu.test')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getPageMeta', () => {
  it('uses the site title, description and OGP image on a page that gives none', () => {
    const meta = getPageMeta({ lang: 'ja', pathname: '/', site: SITE })
    expect(meta.title).toBe('garasu(development) — 3DCG とシェーダー作品の展示室')
    expect(meta.description).toContain('展示室')
    expect(meta.ogImage.href).toBe('https://garasu.test/assets/img/img-ogp.jpg')
    expect(meta.ogType).toBe('website')
  })

  it('uses the English title and description on an English page', () => {
    const meta = getPageMeta({ lang: 'en', pathname: '/en', site: SITE })
    expect(meta.title).toBe('garasu(development) — A gallery of 3DCG and shader works')
    expect(meta.description).toContain('gallery')
    expect(meta.canonical.href).toBe('https://garasu.test/en')
    expect(meta.ogImage.href).toBe('https://garasu.test/assets/img/img-ogp-en.jpg')
  })

  it('appends the site name to a page title', () => {
    const meta = getPageMeta({ lang: 'ja', title: 'MYRIAD', pathname: '/works/myriad', site: SITE })
    expect(meta.title).toBe('MYRIAD | garasu(development)')
  })

  it('calls a page an article only when the page says so, not because it has a title', () => {
    const input = { lang: 'ja', title: 'MYRIAD', pathname: '/works/myriad', site: SITE } as const
    expect(getPageMeta(input).ogType).toBe('website')
    expect(getPageMeta({ ...input, ogType: 'article' }).ogType).toBe('article')
  })

  it('resolves the canonical URL and a page image against the site', () => {
    const meta = getPageMeta({
      lang: 'ja',
      title: 'MYRIAD',
      image: '/_astro/thumb.jpg',
      pathname: '/works/myriad',
      site: SITE,
    })
    expect(meta.canonical.href).toBe('https://garasu.test/works/myriad')
    expect(meta.ogImage.href).toBe('https://garasu.test/_astro/thumb.jpg')
  })

  it('names the page as it is served, without the file name the build gives it', () => {
    const canonical = (pathname: string) =>
      getPageMeta({ lang: 'ja', pathname, site: SITE }).canonical.href
    expect(canonical('/index.html')).toBe('https://garasu.test/')
    expect(canonical('/works.html')).toBe('https://garasu.test/works')
    expect(canonical('/works/myriad.html')).toBe('https://garasu.test/works/myriad')
    expect(canonical('/works')).toBe('https://garasu.test/works')
    expect(canonical('/en.html')).toBe('https://garasu.test/en')
    expect(canonical('/en/works.html')).toBe('https://garasu.test/en/works')
  })

  it('names the page in every language, and the Japanese one as the default', () => {
    const expected = [
      { hreflang: 'ja', href: 'https://garasu.test/works/myriad' },
      { hreflang: 'en', href: 'https://garasu.test/en/works/myriad' },
      { hreflang: 'x-default', href: 'https://garasu.test/works/myriad' },
    ]
    for (const [lang, pathname] of [
      ['ja', '/works/myriad.html'],
      ['en', '/en/works/myriad.html'],
    ] as const) {
      const { alternates } = getPageMeta({ lang, pathname, site: SITE, hasAlternates: true })
      expect(alternates.map(({ hreflang, href }) => ({ hreflang, href: href.href }))).toEqual(
        expected
      )
    }
  })

  it('names no alternates for a page that says it has none', () => {
    expect(getPageMeta({ lang: 'ja', pathname: '/404.html', site: SITE }).alternates).toEqual([])
  })

  it('asks search engines to stay away only when NO_INDEX is true', () => {
    vi.stubEnv('NO_INDEX', 'false')
    expect(getPageMeta({ lang: 'ja', pathname: '/', site: SITE }).noIndex).toBe(false)
    vi.stubEnv('NO_INDEX', 'true')
    expect(getPageMeta({ lang: 'ja', pathname: '/', site: SITE }).noIndex).toBe(true)
  })
})
