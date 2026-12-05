import type { APIRoute } from 'astro'

import { toRobotsTxt } from '../utils/crawler-files'
import { isNoIndex } from '../utils/meta'

export const GET: APIRoute = ({ site }) =>
  new Response(toRobotsTxt({ site: String(site), indexable: !isNoIndex() }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
