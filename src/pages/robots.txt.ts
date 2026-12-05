import type { APIRoute } from 'astro'

import { toRobotsTxt } from '../utils/crawler-files'

export const GET: APIRoute = ({ site }) =>
  new Response(toRobotsTxt({ site: String(site), indexable: process.env.NO_INDEX !== 'true' }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
