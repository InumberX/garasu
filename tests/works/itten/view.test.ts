import { describe, expect, it } from 'vitest'

import {
  alignment,
  angleBetween,
  lagBehind,
  swing,
  swingView,
  turnBetween,
} from '../../../src/works/itten/view.js'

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

describe('swingView', () => {
  const place = { yaw: 6, pitch: 0.16 }
  const starts = [
    ['the end of the swing, at another height', { yaw: 7.25, pitch: 0.55 }, 0],
    ['the place itself', { yaw: 6, pitch: 0.16 }, 6.04],
    ['the far side, some turns away', { yaw: 6 + Math.PI * 5, pitch: 0.95 }, 0],
  ] as const

  it.each(starts)('joins the swing without a jump from %s', (_, view, from) => {
    const lag = lagBehind(view, place, from, 1)
    const at = (since: number) => swingView(place, from + since, 1, lag, since)
    expect(angleBetween(at(0), view)).toBeCloseTo(0)

    const frame = 1 / 60
    const steps = Array.from({ length: 600 }, (_, i) =>
      angleBetween(at((i + 1) * frame), at(i * frame))
    )
    // no frame moves the camera much more than the one before it
    const changes = steps.slice(1).map((step, i) => Math.abs(step - steps[i]))
    expect(Math.max(steps[0], ...changes)).toBeLessThan(0.001)

    const offset = swing(from + 10, 1)
    const goal = { yaw: place.yaw + offset.yaw, pitch: place.pitch + offset.pitch }
    expect(angleBetween(at(10), goal)).toBeCloseTo(0)
  })
})
