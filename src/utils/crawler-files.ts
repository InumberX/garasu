import { formatDate } from './date'
import { LANGS, toLangPath, type Lang } from './i18n'

// The bodies of /robots.txt and /sitemap.xml (src/pages/robots.txt.ts, sitemap.xml.ts), kept
// here so that they can be tested without the content collections.

/** Disallows everything on a site that is not to be indexed, in step with the pages' noindex. */
export const toRobotsTxt = ({ site, indexable }: { site: string; indexable: boolean }) =>
  [
    'User-agent: *',
    indexable ? 'Allow: /' : 'Disallow: /',
    `Sitemap: ${new URL('/sitemap.xml', site).href}`,
    '',
  ].join('\n')

const escapeXml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

type SitemapWork = { id: string; publishedAt: Date; updatedAt?: Date }
export type SitemapWorks = Record<Lang, SitemapWork[]>

/**
 * The top page and the list in every language, then each work's article in the languages it
 * has, dated by its last update (`updatedAt`) or, without one, its publication. The play pages
 * are left out: they are noindex and name the article as canonical.
 */
export const toSitemapXml = ({ site, works }: { site: string; works: SitemapWorks }) => {
  const urls = LANGS.flatMap((lang) => [
    { path: toLangPath(lang, '/') },
    { path: toLangPath(lang, '/works') },
    ...works[lang].map((work) => ({
      path: toLangPath(lang, `/works/${work.id}`),
      lastmod: formatDate(work.updatedAt ?? work.publishedAt),
    })),
  ])
  const entries = urls.map(({ path, lastmod }: { path: string; lastmod?: string }) =>
    [
      '<url>',
      `<loc>${escapeXml(new URL(path, site).href)}</loc>`,
      ...(lastmod ? [`<lastmod>${lastmod}</lastmod>`] : []),
      '</url>',
    ].join('')
  )
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n')
}
