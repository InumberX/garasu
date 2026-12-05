// The works list's tag filter, kept free of the DOM so it can be tested.

/** Tags named in a query string (`?tag=a&tag=b`), keeping only known ones, without repeats. */
export const parseTags = (search, known) => {
  const seen = new Set()
  for (const tag of new URLSearchParams(search).getAll('tag'))
    if (known.includes(tag)) seen.add(tag)
  return known.filter((tag) => seen.has(tag))
}

/** The query string for a selection, in vocabulary order. Empty when nothing is selected. */
export const toSearch = (selected, known) => {
  const params = new URLSearchParams()
  for (const tag of known) if (selected.includes(tag)) params.append('tag', tag)
  const text = params.toString()
  return text ? `?${text}` : ''
}

/** A link's path with the selection as its query, replacing whatever query it had. */
export const withSearch = (href, search) => new URL(href).pathname + search

/** A work matches when it carries every selected tag. No selection matches everything. */
export const matches = (workTags, selected) => selected.every((tag) => workTags.includes(tag))

export const toggle = (selected, tag) =>
  selected.includes(tag) ? selected.filter((item) => item !== tag) : [...selected, tag]

/** How many works the list shows before "show more", and how many each press adds. */
export const PAGE_SIZE = 24
