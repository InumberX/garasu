import { describe, expect, it } from 'vitest'

import { COLUMN_PITCH, RUBY_SCALE, layoutPoem } from '../../../src/works/yugami/layout.js'
import { POEMS, parseLine } from '../../../src/works/yugami/texts.js'

const SIZES = [
  [1280, 800],
  [390, 760],
  [1600, 1000],
  [320, 480],
]

describe('layoutPoem', () => {
  it('draws every character of the lines, the ruby and the credit', () => {
    for (const poem of POEMS) {
      const { glyphs } = layoutPoem(poem, 1280, 800)
      const expected = poem.lines
        .flatMap((line) => parseLine(line).map(({ text, ruby }) => text + ruby))
        .join('')
      expect(glyphs.length).toBe([...expected].length + [...poem.credit].length)
    }
  })

  it('keeps the poem inside the canvas and above the covered part', () => {
    for (const poem of POEMS) {
      for (const [width, height] of SIZES) {
        const inset = 72
        const { bounds } = layoutPoem(poem, width, height, inset)
        expect(bounds.left).toBeGreaterThanOrEqual(0)
        expect(bounds.right).toBeLessThanOrEqual(width)
        expect(bounds.top).toBeGreaterThanOrEqual(0)
        expect(bounds.bottom).toBeLessThanOrEqual(height - inset)
      }
    }
  })

  it('sets the lines as columns from right to left, read top to bottom', () => {
    const poem = POEMS[0]
    const { size, glyphs } = layoutPoem(poem, 1280, 800)
    const first = [...parseLine(poem.lines[0])[0].text].length
    const column = glyphs.slice(0, first)
    // one column: the same x, going down
    expect(new Set(column.map(({ x }) => x)).size).toBe(1)
    for (let i = 1; i < column.length; i++) expect(column[i].y).toBeGreaterThan(column[i - 1].y)
    // the next line is one pitch to the left
    expect(glyphs[first].x).toBeCloseTo(column[0].x - COLUMN_PITCH * size)
  })

  it('sets ruby small, at the right of its word', () => {
    const poem = POEMS.find(({ lines }) => lines.some((line) => line.includes('|')))
    const { size, glyphs } = layoutPoem(poem!, 1280, 800)
    const ruby = glyphs.filter((glyph) => glyph.size === size * RUBY_SCALE)
    expect(ruby.map(({ ch }) => ch).join('')).toBe('かなた')
    const base = glyphs.find(({ ch }) => ch === '彼')!
    expect(ruby[0].x).toBeGreaterThan(base.x)
  })

  it('moves the comma to the corner and turns the brackets', () => {
    const { glyphs } = layoutPoem(POEMS[1], 1280, 800)
    expect(glyphs.find(({ ch }) => ch === '、')!.corner).toBe(true)
    expect(glyphs.find(({ ch }) => ch === '「')!.turn).toBe(true)
    expect(glyphs.find(({ ch }) => ch === '秋')!.corner).toBe(false)
  })
})
