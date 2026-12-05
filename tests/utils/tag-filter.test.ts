import { describe, expect, it } from 'vitest'

import { matches, parseTags, toSearch, toggle, withSearch } from '../../src/utils/tag-filter.js'

const KNOWN = ['glass', 'particles']

describe('parseTags', () => {
  it('reads every tag parameter, in vocabulary order', () => {
    expect(parseTags('?tag=particles&tag=glass', KNOWN)).toEqual(['glass', 'particles'])
  })
  it('drops unknown and repeated tags', () => {
    expect(parseTags('?tag=nope&tag=glass&tag=glass', KNOWN)).toEqual(['glass'])
  })
  it('is empty without a query', () => {
    expect(parseTags('', KNOWN)).toEqual([])
  })
})

describe('toSearch', () => {
  it('writes the selection back', () => {
    expect(toSearch(['particles', 'glass'], KNOWN)).toBe('?tag=glass&tag=particles')
  })
  it('is empty when nothing is selected', () => {
    expect(toSearch([], KNOWN)).toBe('')
  })
})

describe('matches', () => {
  it('needs every selected tag', () => {
    expect(matches(['glass'], ['glass', 'particles'])).toBe(false)
    expect(matches(['glass', 'particles'], ['glass', 'particles'])).toBe(true)
  })
  it('matches everything when nothing is selected', () => {
    expect(matches(['glass'], [])).toBe(true)
  })
})

describe('toggle', () => {
  it('adds and removes a tag', () => {
    expect(toggle([], 'glass')).toEqual(['glass'])
    expect(toggle(['glass', 'particles'], 'glass')).toEqual(['particles'])
  })
})

describe('withSearch', () => {
  it('puts the selection on a link', () => {
    expect(withSearch('https://garasu.test/en/works', '?tag=glass')).toBe('/en/works?tag=glass')
  })
  it('replaces the query the link had, and clears it for no selection', () => {
    expect(withSearch('https://garasu.test/works?tag=glass', '?tag=particles')).toBe(
      '/works?tag=particles'
    )
    expect(withSearch('https://garasu.test/works?tag=glass', '')).toBe('/works')
  })
})
