import { getImage } from 'astro:assets'
import { getCollection, type CollectionEntry } from 'astro:content'

import { LANGS, toLangParam, toLangPath, type Lang } from './i18n'

export type Work = CollectionEntry<'works'> & {
  number: string
  /** The entry whose text is the overview: the work's own, or its English version. */
  content: CollectionEntry<'works'> | CollectionEntry<'worksEn'>
}

export const REPOSITORY_URL = 'https://github.com/InumberX/garasu'

/**
 * Published works in the given language, newest first. A work's number is its place in
 * publication order, oldest = 001, and is the same in every language. English shows only the
 * works that have an English version (index.en.md), with its text over the work's own data.
 */
export const getWorks = async (lang: Lang): Promise<Work[]> => {
  const entries = await getCollection('works', ({ data }) => !data.draft)
  const oldestFirst = entries.toSorted(
    (a, b) =>
      a.data.publishedAt.getTime() - b.data.publishedAt.getTime() || a.id.localeCompare(b.id)
  )
  const numbered = oldestFirst
    .map((entry, index) => ({ ...entry, number: String(index + 1).padStart(3, '0') }))
    .toReversed()
  if (lang === 'ja') return numbered.map((work) => ({ ...work, content: work }))

  const translations = new Map((await getCollection('worksEn')).map((entry) => [entry.id, entry]))
  return numbered.flatMap((work) => {
    const translation = translations.get(work.id)
    if (!translation) return []
    return [{ ...work, data: { ...work.data, ...translation.data }, content: translation }]
  })
}

export const formatDate = (date: Date) => date.toISOString().slice(0, 10)

/** How many works the top page shows. */
const LATEST_COUNT = 3

export const getLatestWorks = async (lang: Lang) => (await getWorks(lang)).slice(0, LATEST_COUNT)

/** The work's still as a link-preview image: its path from the site root. */
export const getOgImagePath = async (work: Work) =>
  (await getImage({ src: work.data.thumb, width: 1200, format: 'jpg' })).src

export const articleUrl = (lang: Lang, id: string) => toLangPath(lang, `/works/${id}`)
export const playUrl = (lang: Lang, id: string) => toLangPath(lang, `/works/${id}/play`)
export const sourceUrl = (id: string) => `${REPOSITORY_URL}/tree/HEAD/src/works/${id}`
export const downloadUrl = (id: string) => `/downloads/${id}.zip`

/** The article pages. getWorks() is newest first, so the older work is the next item in the list. */
export const getArticlePaths = async () => {
  const paths = await Promise.all(
    LANGS.map(async (lang) => {
      const works = await getWorks(lang)
      return works.map((work, index) => ({
        params: { lang: toLangParam(lang), slug: work.id },
        props: { work, older: works[index + 1], newer: works[index - 1] },
      }))
    })
  )
  return paths.flat()
}

/** Whether the work has an article in the given language. */
export const hasWork = async (lang: Lang, id: string) =>
  (await getWorks(lang)).some((work) => work.id === id)

/** The pages that show a work on its own. */
export const getPlayPaths = async () => {
  const paths = await Promise.all(
    LANGS.map(async (lang) =>
      (await getWorks(lang)).map((work) => ({
        params: { lang: toLangParam(lang), slug: work.id },
        props: { work },
      }))
    )
  )
  return paths.flat()
}
