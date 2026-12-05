export const SITE_NAME = 'garasu'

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

/** The values a page's <head> shows, worked out from what the page passes its layout. */
export const getPageMeta = ({ title, description, image, pathname, site }: PageMetaInput) => ({
  siteName: SITE_NAME,
  title: title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE,
  description: description ?? DEFAULT_DESCRIPTION,
  canonical: new URL(pathname, site),
  ogImage: new URL(image ?? DEFAULT_OG_IMAGE, site),
  ogType: title ? 'article' : 'website',
  // Set by the staging deploy (npm run deploy-development), so search engines leave it alone.
  noIndex: process.env.NO_INDEX === 'true',
})
