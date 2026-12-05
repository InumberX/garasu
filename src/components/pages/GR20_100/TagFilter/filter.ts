import {
  PAGE_SIZE,
  matches,
  parseTags,
  toSearch,
  toggle,
  withSearch,
} from '../../../../utils/tag-filter.js'

// Runs on every visit to this page: the router does not re-run module scripts, so the setup
// hangs off its page-load event (which also fires on the first load).
const setup = () => {
  const filter = document.querySelector<HTMLElement>('[data-filter]')
  if (!filter || filter.dataset.ready) return
  filter.dataset.ready = 'true'

  const known = (filter.dataset.tags ?? '').split(' ').filter(Boolean)
  const cards = [...document.querySelectorAll<HTMLElement>('[data-work]')]
  const all = filter.querySelector<HTMLButtonElement>('[data-tag-all]')
  const chips = [...filter.querySelectorAll<HTMLButtonElement>('[data-tag]')]
  const count = document.querySelector<HTMLElement>('[data-count]')
  const empty = document.querySelector<HTMLElement>('[data-empty]')
  // The button sits in a wrapper, which is what is shown and hidden.
  const more = document.querySelector<HTMLElement>('[data-more]')

  let selected = parseTags(location.search, known)
  let limit = PAGE_SIZE

  const render = () => {
    let shown = 0
    let matched = 0
    for (const card of cards) {
      const ok = matches((card.dataset.tags ?? '').split(' '), selected)
      if (ok) matched++
      const visible = ok && shown < limit
      if (visible) shown++
      card.hidden = !visible
    }
    all?.setAttribute('aria-pressed', String(selected.length === 0))
    for (const chip of chips)
      chip.setAttribute('aria-pressed', String(selected.includes(chip.dataset.tag ?? '')))
    if (count) count.textContent = `${matched} / ${cards.length} works`
    if (empty) empty.hidden = matched > 0
    if (more) more.hidden = matched <= shown
  }

  // The header's language switch leads to this page in the other language: it takes the
  // selection along.
  const langLinks = [...document.querySelectorAll<HTMLAnchorElement>('a[data-lang-switch]')]
  const syncLangLinks = () => {
    const search = toSearch(selected, known)
    for (const link of langLinks) link.href = withSearch(link.href, search)
  }

  const select = (next: string[]) => {
    selected = next
    limit = PAGE_SIZE
    history.replaceState(history.state, '', location.pathname + toSearch(selected, known))
    syncLangLinks()
    render()
  }

  all?.addEventListener('click', () => select([]))
  for (const chip of chips)
    chip.addEventListener('click', () => select(toggle(selected, chip.dataset.tag ?? '')))
  more?.addEventListener('click', () => {
    limit += PAGE_SIZE
    render()
  })

  syncLangLinks()
  render()
}

document.addEventListener('astro:page-load', setup)
