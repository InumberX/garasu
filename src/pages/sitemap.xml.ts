import type { APIRoute } from 'astro'

import { toSitemapXml } from '../utils/crawler-files'
import { getWorks } from '../utils/works'

const toEntries = async (lang: 'ja' | 'en') =>
  (await getWorks(lang)).map((work) => ({ id: work.id, publishedAt: work.data.publishedAt }))

export const GET: APIRoute = async ({ site }) =>
  new Response(
    toSitemapXml({
      site: String(site),
      works: { ja: await toEntries('ja'), en: await toEntries('en') },
    }),
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
  )
