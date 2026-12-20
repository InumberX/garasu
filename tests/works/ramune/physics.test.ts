import { describe, expect, it } from 'vitest'

import {
  GRAVITY,
  ROLLING,
  ROLLING_RESISTANCE,
  STEP,
  createMarbles,
  energy,
  random,
  slope,
  step,
} from '../../../src/works/ramune/physics.js'

type State = ReturnType<typeof createMarbles>

const run = (state: State, seconds: number, gx = 0, gy = 0) => {
  for (let t = 0; t < seconds; t += STEP) step(state, gx, gy, STEP)
}

const one = (x = 0, y = 0, vx = 0, vy = 0) => {
  const state = createMarbles([0.1], 1, random(1))
  state.x[0] = x
  state.y[0] = y
  state.vx[0] = vx
  state.vy[0] = vy
  state.q.set([0, 0, 0, 1], 0)
  return state
}

describe('createMarbles', () => {
  it('places every marble inside the dish without touching another', () => {
    const radii = [0.125, 0.125, ...Array.from({ length: 30 }, () => 0.085)]
    const state = createMarbles(radii, 1, random(7))
    for (let i = 0; i < state.count; i++) {
      expect(Math.hypot(state.x[i], state.y[i]) + state.r[i]).toBeLessThan(1)
      for (let j = i + 1; j < state.count; j++) {
        const d = Math.hypot(state.x[i] - state.x[j], state.y[i] - state.y[j])
        expect(d).toBeGreaterThan(state.r[i] + state.r[j])
      }
    }
  })

  it('gives each marble a unit quaternion', () => {
    const state = createMarbles([0.1, 0.1, 0.1], 1, random(3))
    for (let i = 0; i < state.count; i++) {
      const q = state.q.subarray(i * 4, i * 4 + 4)
      expect(Math.hypot(...q)).toBeCloseTo(1, 10)
    }
  })
})

describe('step', () => {
  it('leaves a marble at rest on a level dish where it is', () => {
    const state = one(0.2, -0.1)
    run(state, 2)
    expect(state.x[0]).toBe(0.2)
    expect(state.y[0]).toBe(-0.1)
  })

  it('lets a marble settle on a slope too gentle to beat the rolling resistance', () => {
    const angle = Math.asin((ROLLING_RESISTANCE * 0.8) / (GRAVITY * ROLLING))
    const state = one()
    run(state, 1, ...slope(angle, 1, 0))
    expect(state.x[0]).toBe(0)
  })

  it('speeds a rolling marble up at 5/7 of the slope’s pull, less the resistance', () => {
    const angle = (3 * Math.PI) / 180
    const state = one(-0.6)
    run(state, 0.25, ...slope(angle, 1, 0))
    const expected = (GRAVITY * Math.sin(angle) * ROLLING - ROLLING_RESISTANCE) * 0.25
    expect(state.vx[0]).toBeGreaterThan(expected * 0.95)
    expect(state.vx[0]).toBeLessThan(expected * 1.01)
    expect(state.vy[0]).toBe(0)
  })

  it('sends two equal marbles meeting head on back the way they came', () => {
    const state = createMarbles([0.1, 0.1], 1, random(2))
    state.x.set([-0.3, 0.3])
    state.y.set([0, 0])
    state.vx.set([1, -1])
    state.vy.set([0, 0])
    const before = state.vx[0] + state.vx[1]
    run(state, 0.4)
    expect(state.vx[0] + state.vx[1]).toBeCloseTo(before, 6)
    // glass keeps nine tenths of the speed; the rest of the loss is the rolling resistance and
    // the drag
    expect(state.vx[0]).toBeLessThan(-0.7)
    expect(state.vx[1]).toBeGreaterThan(0.7)
  })

  it('keeps every marble inside the dish and apart under a steep tilt', () => {
    const radii = [0.125, 0.125, ...Array.from({ length: 30 }, () => 0.085)]
    const state = createMarbles(radii, 1, random(11))
    run(state, 4, ...slope((6 * Math.PI) / 180, Math.SQRT1_2, -Math.SQRT1_2))
    for (let i = 0; i < state.count; i++) {
      expect(Math.hypot(state.x[i], state.y[i]) + state.r[i]).toBeLessThan(1 + 1e-6)
      for (let j = i + 1; j < state.count; j++) {
        const d = Math.hypot(state.x[i] - state.x[j], state.y[i] - state.y[j])
        expect(d).toBeGreaterThan((state.r[i] + state.r[j]) * 0.97)
      }
    }
  })

  it('never adds energy on a level dish', () => {
    const radii = Array.from({ length: 20 }, () => 0.085)
    const state = createMarbles(radii, 1, random(5))
    const rand = random(9)
    for (let i = 0; i < state.count; i++) {
      state.vx[i] = (rand() - 0.5) * 3
      state.vy[i] = (rand() - 0.5) * 3
    }
    let last = energy(state)
    for (let n = 0; n < 600; n++) {
      step(state, 0, 0, STEP)
      const now = energy(state)
      expect(now).toBeLessThanOrEqual(last + 1e-12)
      last = now
    }
  })

  it('turns a marble back to where it began after it rolls once round its own circumference', () => {
    const r = 0.1
    const state = one(-0.5, 0, 0.5)
    const seconds = (2 * Math.PI * r) / 0.5
    // held at the same speed: each step still slows it a little before it turns, so the turn
    // falls about 0.3% short, inside the tolerance below
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      const dt = Math.min(STEP, seconds - t)
      state.vx[0] = 0.5
      step(state, 0, 0, dt)
    }
    expect(Math.abs(state.q[3])).toBeCloseTo(1, 3)
  })

  it('turns a marble rolling along x about the y axis, its top going forward', () => {
    const state = one(0, 0, 1)
    step(state, 0, 0, STEP)
    const [x, y, z] = state.q
    expect(y).toBeGreaterThan(0)
    expect(Math.abs(x)).toBeLessThan(1e-12)
    expect(Math.abs(z)).toBeLessThan(1e-12)
  })
})
