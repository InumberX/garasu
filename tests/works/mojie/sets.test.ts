import { describe, expect, it } from 'vitest'

import { MAX_GLYPHS, SCENES, allCharacters } from '../../../src/works/mojie/sets.js'

describe('SCENES', () => {
  it('gives every scene its own picture and at most MAX_GLYPHS distinct characters', () => {
    expect(new Set(SCENES.map(({ source }) => source)).size).toBe(SCENES.length)
    for (const { characters } of SCENES) {
      const list = [...characters]
      expect(list.length).toBeGreaterThan(1)
      expect(list.length).toBeLessThanOrEqual(MAX_GLYPHS)
      expect(new Set(list).size).toBe(list.length)
      // a blank is added by the piece itself
      expect(characters).not.toMatch(/\s/)
    }
  })
})

describe('allCharacters', () => {
  it('lists each character of every scene once', () => {
    const characters = allCharacters()
    expect(new Set(characters).size).toBe([...characters].length)
    for (const scene of SCENES) for (const ch of scene.characters) expect(characters).toContain(ch)
  })
})
