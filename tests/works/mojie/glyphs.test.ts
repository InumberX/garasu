import { describe, expect, it } from 'vitest'

import { pickLevel, rankGlyphs } from '../../../src/works/mojie/glyphs.js'

describe('rankGlyphs', () => {
  it('orders the glyphs from the lightest, with their ink as a fraction of the darkest', () => {
    const { order, levels } = rankGlyphs([30, 10, 60, 20])
    expect(order).toEqual([1, 3, 0, 2])
    expect(levels).toEqual([10 / 60, 20 / 60, 30 / 60, 1])
  })

  it('keeps the order of the set for glyphs with the same ink', () => {
    expect(rankGlyphs([5, 5, 1]).order).toEqual([2, 0, 1])
  })

  it('gives levels of 0 when no glyph has ink, as when the font failed to draw', () => {
    expect(rankGlyphs([0, 0]).levels).toEqual([0, 0])
  })
})

describe('pickLevel', () => {
  const levels = [0.2, 0.5, 1]

  it('leaves white blank', () => {
    expect(pickLevel(levels, 0)).toBe(0)
    expect(pickLevel(levels, 0.09)).toBe(0)
  })

  it('takes the glyph whose ink is closest to the darkness', () => {
    expect(pickLevel(levels, 0.15)).toBe(1)
    expect(pickLevel(levels, 0.55)).toBe(2)
    expect(pickLevel(levels, 0.8)).toBe(3)
    expect(pickLevel(levels, 1)).toBe(3)
  })
})
