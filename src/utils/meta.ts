// Set from the environment being built (site-env.mjs); it marks staging in every title.
export const SITE_NAME = process.env.SITE_NAME ?? 'garasu(development)'

const DEFAULT_TITLE = `${SITE_NAME} — 3DCG とシェーダー作品の展示室`
const DEFAULT_DESCRIPTION =
  'garasu（硝子）は、ブラウザの中でその場で描かれる 3DCG とシェーダー作品の展示室です。'
const DEFAULT_OG_IMAGE = '/assets/img/img-ogp.jpg'

type PageMetaInput = {
  /** The page's own title; the site name is appended. Omit on the top page. */
  title?: string
  description?: string
  /** An image for link previews, as a path from the site root. Defaults to the site's OGP image. */
  image?: string
  pathname: string
  site: URL | undefined
}

// The build writes each page as a file (`/works.html`, `/index.html`) and reports that as the
// page's path, but the page is served, and linked to, without the extension.
const toPublicPath = (pathname: string) =>
  pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '') || '/'

/** The values a page's <head> shows, worked out from what the page passes its layout. */
export const getPageMeta = ({ title, description, image, pathname, site }: PageMetaInput) => ({
  siteName: SITE_NAME,
  title: title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE,
  description: description ?? DEFAULT_DESCRIPTION,
  canonical: new URL(toPublicPath(pathname), site),
  ogImage: new URL(image ?? DEFAULT_OG_IMAGE, site),
  ogType: title ? 'article' : 'website',
  // True on staging and in a local build (site-env.mjs), so search engines leave them alone.
  noIndex: process.env.NO_INDEX === 'true',
})
