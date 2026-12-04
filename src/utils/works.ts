import { getCollection, type CollectionEntry } from 'astro:content'

export type Work = CollectionEntry<'works'> & { number: string }

export const REPOSITORY_URL = 'https://github.com/InumberX/garasu'

/** Published works, newest first. A work's number is its place in publication order, oldest = 001. */
export const getWorks = async (): Promise<Work[]> => {
  const entries = await getCollection('works', ({ data }) => !data.draft)
  const oldestFirst = entries.toSorted(
    (a, b) =>
      a.data.publishedAt.getTime() - b.data.publishedAt.getTime() || a.id.localeCompare(b.id)
  )
  return oldestFirst
    .map((entry, index) => ({ ...entry, number: String(index + 1).padStart(3, '0') }))
    .toReversed()
}

export const formatDate = (date: Date) => date.toISOString().slice(0, 10)

export const sourceUrl = (id: string) => `${REPOSITORY_URL}/tree/HEAD/src/works/${id}`
export const downloadUrl = (id: string) => `/downloads/${id}.zip`
