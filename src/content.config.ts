import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { defineCollection } from 'astro:content'

import { TAG_IDS } from './data/tags'

// One work = one directory under src/works/: index.md (this schema + the overview text),
// main.js (exports `mount`), and whatever else the piece needs. The directory name is the URL.
const works = defineCollection({
  loader: glob({
    base: './src/works',
    pattern: '*/index.md',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string(),
      publishedAt: z.coerce.date(),
      // Set when a published work is changed: the sitemap's <lastmod>. The number and the order
      // stay with publishedAt.
      updatedAt: z.coerce.date().optional(),
      tags: z.array(z.enum(TAG_IDS)).min(1),
      techniques: z.array(z.object({ id: z.string(), name: z.string(), description: z.string() })),
      controls: z.object({ pointer: z.string(), touch: z.string() }),
      specs: z.array(z.object({ label: z.string(), value: z.string() })),
      thumb: image(),
      thumbAlt: z.string(),
      // false for a piece whose source cannot be distributed: no zip, no link to the repository.
      source: z.boolean().default(true),
      draft: z.boolean().default(false),
    }),
})

// A work's English version: index.en.md beside index.md, holding only what is translated (and
// the overview text). The rest comes from index.md. A work without one is not shown under /en.
const worksEn = defineCollection({
  loader: glob({
    base: './src/works',
    pattern: '*/index.en.md',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    techniques: z.array(z.object({ id: z.string(), name: z.string(), description: z.string() })),
    controls: z.object({ pointer: z.string(), touch: z.string() }),
    thumbAlt: z.string(),
  }),
})

export const collections = { works, worksEn }
