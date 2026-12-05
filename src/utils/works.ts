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

/** The article pages. getWorks() is newest first, so the older work is the next item in the list. */
export const getArticlePaths = async () => {
  const works = await getWorks()
  return works.map((work, index) => ({
    params: { slug: work.id },
    props: { work, older: works[index + 1], newer: works[index - 1] },
  }))
}

/** The pages that show a work on its own. */
export const getPlayPaths = async () => {
  const works = await getWorks()
  return works.map((work) => ({ params: { slug: work.id }, props: { work } }))
}
