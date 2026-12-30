import { DEFAULT_LANG, LANGS, defineMessages, switchLangPath, type Lang } from './i18n'

// Set from the environment being built (site-env.mjs); it marks staging in every title.
export const SITE_NAME = process.env.SITE_NAME ?? 'garasu(development)'

// What a page that gives no title or description of its own shows.
const SITE_INFO = defineMessages({
  ja: {
    titleNote: '3DCG とシェーダー作品の展示室',
    ogImage: '/assets/img/img-ogp.jpg',
    description:
      'garasu（硝子）は、ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示室です。',
  },
  en: {
    titleNote: 'A gallery of 3DCG and shader works',
    ogImage: '/assets/img/img-ogp-en.jpg',
    description:
      'garasu (硝子, Japanese for glass) is a gallery of 3DCG and shader works, drawn live in your browser.',
  },
})

export type OgType = 'website' | 'article'

type PageMetaInput = {
  /** The page's own title; the site name is appended. Omit on the top page. */
  title?: string
  description?: string
  /** An image for link previews, as a path from the site root. Defaults to the site's OGP image. */
  image?: string
  /** What og:type says the page is: `article` for a work's article, `website` for the rest. */
  ogType?: OgType
  pathname: string
  lang: Lang
  /** Whether the page exists in every language, and so names them all as its alternates. */
  hasAlternates?: boolean
  site: URL | undefined
}

// The build writes each page as a file (`/works.html`, `/index.html`) and reports that as the
// page's path, but the page is served, and linked to, without the extension.
const toPublicPath = (pathname: string) =>
  pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '') || '/'

/**
 * True on staging and in a local build (site-env.mjs), so search engines leave them alone: the
 * pages carry noindex and robots.txt disallows everything.
 */
export const isNoIndex = () => process.env.NO_INDEX === 'true'

/** The values a page's <head> shows, worked out from what the page passes its layout. */
export const getPageMeta = ({
  title,
  description,
  image,
  ogType = 'website',
  pathname,
  lang,
  hasAlternates = false,
  site,
}: PageMetaInput) => ({
  siteName: SITE_NAME,
  title: title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — ${SITE_INFO[lang].titleNote}`,
  description: description ?? SITE_INFO[lang].description,
  canonical: new URL(toPublicPath(pathname), site),
  ogImage: new URL(image ?? SITE_INFO[lang].ogImage, site),
  ogType,
  // The page in each language, for <link rel="alternate" hreflang>: every language names all of
  // them, itself included, and the default language is also `x-default`.
  alternates: hasAlternates
    ? [...LANGS, 'x-default' as const].map((hreflang) => ({
        hreflang,
        href: new URL(
          switchLangPath(pathname, hreflang === 'x-default' ? DEFAULT_LANG : hreflang),
          site
        ),
      }))
    : [],
  noIndex: isNoIndex(),
})
