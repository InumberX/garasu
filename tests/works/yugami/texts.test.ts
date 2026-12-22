import { describe, expect, it } from 'vitest'

import { POEMS, allCharacters, parseLine } from '../../../src/works/yugami/texts.js'

describe('parseLine', () => {
  it('splits a line into runs, with the ruby beside its word', () => {
    expect(parseLine('秋の夜は、はるかの{彼方|かなた}に、')).toEqual([
      { text: '秋の夜は、はるかの', ruby: '' },
      { text: '彼方', ruby: 'かなた' },
      { text: 'に、', ruby: '' },
    ])
  })

  it('keeps a line without ruby whole', () => {
    expect(parseLine('青竹が生え、')).toEqual([{ text: '青竹が生え、', ruby: '' }])
  })
})

describe('allCharacters', () => {
  it('lists each character once, ruby and credits included, without the markup', () => {
    const characters = allCharacters()
    expect(new Set(characters).size).toBe([...characters].length)
    expect(characters).toContain('か')
    expect(characters).toContain('賢')
    expect(characters).not.toMatch(/[{}|]/)
  })
})

describe('POEMS', () => {
  it('has a credit and at least one line for every poem', () => {
    for (const { lines, credit } of POEMS) {
      expect(lines.length).toBeGreaterThan(0)
      expect(credit.length).toBeGreaterThan(0)
    }
  })
})
