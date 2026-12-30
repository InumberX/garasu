import { TAGS, type TagId } from '../data/tags'
import { formatDate } from './date'
import type { Lang } from './i18n'
import { SITE_NAME } from './meta'

type WorkJsonLdInput = {
  title: string
  summary: string
  publishedAt: Date
  updatedAt?: Date
  tags: TagId[]
  /** The work's still, as a path from the site root. */
  image: string
  /** The article's path. */
  pathname: string
  lang: Lang
  site: URL | undefined
}

/** The structured data (schema.org) of a work's article. */
export const getWorkJsonLd = ({
  title,
  summary,
  publishedAt,
  updatedAt,
  tags,
  image,
  pathname,
  lang,
  site,
}: WorkJsonLdInput) => ({
  '@context': 'https://schema.org',
  '@type': 'CreativeWork',
  name: title,
  description: summary,
  url: new URL(pathname, site).href,
  image: new URL(image, site).href,
  datePublished: formatDate(publishedAt),
  dateModified: formatDate(updatedAt ?? publishedAt),
  inLanguage: lang,
  keywords: tags.map((tag) => TAGS[tag].label),
  creator: { '@type': 'Person', name: 'NiNE', url: 'https://afterworks.jp' },
  isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: new URL('/', site).href },
})

/** JSON to write inside a <script>: no `<` is left, so no text can close the element early. */
export const toJsonLdText = (jsonLd: object) => JSON.stringify(jsonLd).replaceAll('<', '\\u003c')
