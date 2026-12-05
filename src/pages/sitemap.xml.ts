import type { APIRoute } from 'astro'

import { toSitemapXml, type SitemapWorks } from '../utils/crawler-files'
import { LANGS } from '../utils/i18n'
import { getWorks } from '../utils/works'

export const GET: APIRoute = async ({ site }) => {
  const lists = await Promise.all(LANGS.map((lang) => getWorks(lang)))
  const works = Object.fromEntries(
    LANGS.map((lang, index) => [
      lang,
      lists[index].map(({ id, data }) => ({
        id,
        publishedAt: data.publishedAt,
        updatedAt: data.updatedAt,
      })),
    ])
  ) as SitemapWorks
  return new Response(toSitemapXml({ site: String(site), works }), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
