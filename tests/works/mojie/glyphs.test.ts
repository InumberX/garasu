import { describe, expect, it } from 'vitest'

import { rankGlyphs } from '../../../src/works/mojie/glyphs.js'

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
