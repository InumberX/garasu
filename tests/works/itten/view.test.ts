import { describe, expect, it } from 'vitest'

import { alignment, angleBetween, swing, turnBetween } from '../../../src/works/itten/view.js'

describe('turnBetween', () => {
  it('goes the short way round', () => {
    expect(turnBetween(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(0.2)
    expect(turnBetween(-3, 3)).toBeCloseTo(Math.PI * 2 - 6)
  })
})

describe('angleBetween', () => {
  it('counts a turn for less when looking from high above', () => {
    expect(angleBetween({ yaw: 0, pitch: 0 }, { yaw: 0.5, pitch: 0 })).toBeCloseTo(0.5)
    expect(angleBetween({ yaw: 0, pitch: 1.2 }, { yaw: 0.5, pitch: 1.2 })).toBeLessThan(0.2)
  })
})

describe('alignment', () => {
  const place = { yaw: 1, pitch: 0.2 }

  it('is full at the place, after any number of turns, and none away from it', () => {
    expect(alignment(place, place)).toBe(1)
    expect(alignment({ yaw: 1 + Math.PI * 4, pitch: 0.2 }, place)).toBeCloseTo(1)
    expect(alignment({ yaw: 1.5, pitch: 0.2 }, place)).toBe(0)
  })
})

describe('swing', () => {
  it('starts to the given side and passes through the place', () => {
    expect(swing(0, 1).yaw).toBe(-swing(0, -1).yaw)
    const times = Array.from({ length: 300 }, (_, i) => i * 0.05)
    const place = { yaw: 0, pitch: 0 }
    expect(Math.max(...times.map((t) => alignment(swing(t, 1), place)))).toBe(1)
  })
})
