import { describe, expect, it } from 'vitest'

import { getWorkJsonLd, toJsonLdText } from '../../src/utils/json-ld'

const input = {
  title: 'MYRIAD',
  summary: 'A summary',
  publishedAt: new Date('2026-12-01'),
  tags: ['glass', 'particles'] as const,
  image: '/_astro/thumb.jpg',
  pathname: '/en/works/myriad',
  lang: 'en',
  site: new URL('https://garasu.test'),
} as const

describe('getWorkJsonLd', () => {
  it('describes the work, with every address resolved against the site', () => {
    expect(getWorkJsonLd({ ...input, tags: [...input.tags] })).toMatchObject({
      '@type': 'CreativeWork',
      name: 'MYRIAD',
      description: 'A summary',
      url: 'https://garasu.test/en/works/myriad',
      image: 'https://garasu.test/_astro/thumb.jpg',
      datePublished: '2026-12-01',
      dateModified: '2026-12-01',
      inLanguage: 'en',
      keywords: ['glass', 'particles'],
      isPartOf: { url: 'https://garasu.test/' },
    })
  })

  it('dates a changed work by its last update', () => {
    const jsonLd = getWorkJsonLd({
      ...input,
      tags: [...input.tags],
      updatedAt: new Date('2026-12-06'),
    })
    expect(jsonLd.datePublished).toBe('2026-12-01')
    expect(jsonLd.dateModified).toBe('2026-12-06')
  })
})

describe('toJsonLdText', () => {
  it('leaves nothing that could close the script element, and still parses to the same text', () => {
    const name = '</script><script>alert(1)</script>'
    const text = toJsonLdText({ name })
    expect(text).not.toContain('<')
    expect(JSON.parse(text)).toEqual({ name })
  })
})
