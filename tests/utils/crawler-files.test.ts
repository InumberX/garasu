import { describe, expect, it } from 'vitest'

import { toRobotsTxt, toSitemapXml } from '../../src/utils/crawler-files'

const SITE = 'https://garasu.test'

describe('toRobotsTxt', () => {
  it('lets crawlers in on an indexable site and names the sitemap', () => {
    expect(toRobotsTxt({ site: SITE, indexable: true })).toBe(
      'User-agent: *\nAllow: /\nSitemap: https://garasu.test/sitemap.xml\n'
    )
  })

  it('keeps crawlers out of a site that is not to be indexed', () => {
    expect(toRobotsTxt({ site: SITE, indexable: false })).toContain('Disallow: /\n')
  })
})

describe('toSitemapXml', () => {
  const xml = toSitemapXml({
    site: SITE,
    works: {
      ja: [
        { id: 'myriad', publishedAt: new Date('2026-12-04') },
        { id: 'ja-only', publishedAt: new Date('2026-12-05') },
      ],
      en: [{ id: 'myriad', publishedAt: new Date('2026-12-04') }],
    },
  })
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc)

  it('lists the top page, the list and each article, in the languages they have', () => {
    expect(locs).toEqual([
      'https://garasu.test/',
      'https://garasu.test/works',
      'https://garasu.test/works/myriad',
      'https://garasu.test/works/ja-only',
      'https://garasu.test/en',
      'https://garasu.test/en/works',
      'https://garasu.test/en/works/myriad',
    ])
  })

  it('dates an article by its publication', () => {
    expect(xml).toContain(
      '<url><loc>https://garasu.test/works/myriad</loc><lastmod>2026-12-04</lastmod></url>'
    )
  })

  it('dates a changed article by its update', () => {
    const updated = toSitemapXml({
      site: SITE,
      works: {
        ja: [{ id: 'a', publishedAt: new Date('2026-01-01'), updatedAt: new Date('2026-02-03') }],
        en: [],
      },
    })
    expect(updated).toContain('<lastmod>2026-02-03</lastmod>')
  })

  it('escapes what XML reserves', () => {
    const escaped = toSitemapXml({
      site: SITE,
      works: { ja: [{ id: 'a&b', publishedAt: new Date('2026-01-01') }], en: [] },
    })
    expect(escaped).toContain('https://garasu.test/works/a&amp;b')
  })
})
