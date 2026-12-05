import type { Lang } from './i18n'

type Entry<Data> = { id: string; data: Data }

/**
 * The works to show in a language, newest first, from the works and their English versions.
 *
 * A work's number is its place in publication order, oldest = 001, and is the same in every
 * language. English shows only the works that have an English version, with that version's
 * fields over the work's own; `content` is the entry whose text is the overview.
 *
 * Kept apart from works.ts so that it can be tested without the content collections.
 */
export const toWorkList = <
  Work extends Entry<{ publishedAt: Date }>,
  Translation extends Entry<object>,
>(
  works: Work[],
  translations: Translation[],
  lang: Lang
): (Work & { number: string; content: Work | Translation })[] => {
  const numbered = works
    .toSorted(
      (a, b) =>
        a.data.publishedAt.getTime() - b.data.publishedAt.getTime() || a.id.localeCompare(b.id)
    )
    .map((work, index) => ({ work, number: String(index + 1).padStart(3, '0') }))
    .toReversed()
  // In Japanese the overview is the work's own entry.
  if (lang === 'ja') return numbered.map(({ work, number }) => ({ ...work, number, content: work }))

  const byId = new Map(translations.map((entry) => [entry.id, entry]))
  return numbered.flatMap(({ work, number }) => {
    const translation = byId.get(work.id)
    if (!translation) return []
    return [{ ...work, number, data: { ...work.data, ...translation.data }, content: translation }]
  })
}
