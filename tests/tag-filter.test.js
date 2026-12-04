import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { matches, parseTags, toSearch, toggle } from '../src/utils/tag-filter.js'

const KNOWN = ['glass', 'particles']

describe('parseTags', () => {
  it('reads every tag parameter, in vocabulary order', () => {
    assert.deepEqual(parseTags('?tag=particles&tag=glass', KNOWN), ['glass', 'particles'])
  })
  it('drops unknown and repeated tags', () => {
    assert.deepEqual(parseTags('?tag=nope&tag=glass&tag=glass', KNOWN), ['glass'])
  })
  it('is empty without a query', () => {
    assert.deepEqual(parseTags('', KNOWN), [])
  })
})

describe('toSearch', () => {
  it('writes the selection back', () => {
    assert.equal(toSearch(['particles', 'glass'], KNOWN), '?tag=glass&tag=particles')
  })
  it('is empty when nothing is selected', () => {
    assert.equal(toSearch([], KNOWN), '')
  })
})

describe('matches', () => {
  it('needs every selected tag', () => {
    assert.equal(matches(['glass'], ['glass', 'particles']), false)
    assert.equal(matches(['glass', 'particles'], ['glass', 'particles']), true)
  })
  it('matches everything when nothing is selected', () => {
    assert.equal(matches(['glass'], []), true)
  })
})

describe('toggle', () => {
  it('adds and removes a tag', () => {
    assert.deepEqual(toggle([], 'glass'), ['glass'])
    assert.deepEqual(toggle(['glass', 'particles'], 'glass'), ['particles'])
  })
})
