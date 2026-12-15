import { describe, expect, it } from 'vitest'

import {
  LAMBDA_MAX,
  LAMBDA_MIN,
  contains,
  indexOf,
  lensShape,
  placeEdges,
  prismShape,
  rightPrismShape,
  spectrumTable,
  traceRay,
} from '../../../src/works/spectrum/optics.js'

type Shape = ReturnType<typeof prismShape>

const placed = (shape: Shape, x = 0, y = 0, angle = 0) => ({
  x,
  y,
  radius: shape.radius,
  edges: placeEdges(shape, x, y, angle),
})

// The path of one ray, never reflected where it could pass.
const path = (
  pieces: ReturnType<typeof placed>[],
  o: number[],
  d: number[],
  lambda = 550,
  random = () => 1
) => {
  const segments: number[][] = []
  traceRay(pieces, o[0], o[1], d[0], d[1], lambda, (...s: number[]) => segments.push(s), {
    random,
  })
  return segments
}

const direction = (s: number[]) => Math.atan2(s[3] - s[1], s[2] - s[0])

describe('indexOf', () => {
  it('bends violet more than red', () => {
    expect(indexOf(LAMBDA_MIN)).toBeGreaterThan(indexOf(LAMBDA_MAX))
    expect(indexOf(550)).toBeGreaterThan(1.5)
  })
})

describe('spectrumTable', () => {
  it('adds up to white over every wavelength', () => {
    const table = spectrumTable()
    const count = LAMBDA_MAX - LAMBDA_MIN + 1
    for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let i = 0; i < count; i++) sum += table[i * 3 + c]
      expect(sum / count).toBeCloseTo(1, 5)
    }
  })

  it('is red at the long end and blue at the short end', () => {
    const table = spectrumTable()
    const last = (LAMBDA_MAX - LAMBDA_MIN) * 3
    expect(table[last]).toBeGreaterThan(table[last + 2])
    expect(table[2]).toBeGreaterThan(table[0])
  })
})

describe('traceRay', () => {
  it('turns a ray through a prism at least deviation by the angle the formula gives', () => {
    const n = indexOf(550)
    const deviation = 2 * Math.asin(n / 2) - Math.PI / 3
    const prism = placed(prismShape(0.3))
    const angle = deviation / 2
    // aimed at the prism's centre from the lower left, rising by half the deviation
    const o = [-Math.cos(angle), -Math.sin(angle)]
    const segments = path([prism], o, [Math.cos(angle), Math.sin(angle)])
    expect(segments).toHaveLength(3)
    // inside, the ray runs parallel to the base
    expect(direction(segments[1])).toBeCloseTo(0, 6)
    expect(direction(segments[2])).toBeCloseTo(-angle, 6)
  })

  it('parts the colours: violet leaves the prism turned further than red', () => {
    const prism = placed(prismShape(0.3))
    const o = [-1, -0.37]
    const d = [Math.cos(0.36), Math.sin(0.36)]
    const violet = path([prism], o, d, 420).at(-1)!
    const red = path([prism], o, d, 680).at(-1)!
    expect(direction(violet)).toBeLessThan(direction(red))
    // wide enough to see: here this glass parts them by about 6°, a real crown glass by 1.3°
    expect(direction(red) - direction(violet)).toBeGreaterThan((3 * Math.PI) / 180)
  })

  it('reflects the share of the light that the Fresnel equations give', () => {
    // at normal incidence, R = ((n - 1) / (n + 1))²
    const n = indexOf(550)
    const share = ((n - 1) / (n + 1)) ** 2
    const prism = placed(prismShape(0.3))
    const first = (random: number) => path([prism], [0, -1], [0, 1], 550, () => random)[1]
    expect(direction(first(share - 0.005))).toBeCloseTo(-Math.PI / 2, 6)
    expect(direction(first(share + 0.005))).toBeCloseTo(Math.PI / 2, 6)
  })

  it('reflects the light entirely inside a right-angle prism', () => {
    // the light enters the lower leg from below and meets the long face at 45 degrees
    const prism = placed(rightPrismShape(0.3))
    const segments = path([prism], [0, -1], [0, 1])
    expect(segments).toHaveLength(4)
    expect(direction(segments[2])).toBeCloseTo(Math.PI, 6)
    expect(direction(segments[3])).toBeCloseTo(Math.PI, 6)
  })

  it('brings parallel rays together behind a lens', () => {
    const lens = placed(lensShape(0.08, 0.3, 0.004) as Shape)
    const ends = [-0.04, 0.04].map((y) => path([lens], [-1, y], [1, 0]).at(-1)!)
    // each ray crosses the axis, from its own side to the other
    expect(direction(ends[0])).toBeGreaterThan(0)
    expect(direction(ends[1])).toBeLessThan(0)
  })
})

describe('contains', () => {
  it('finds a point inside a piece, and within the pad around it', () => {
    const prism = placed(prismShape(0.3))
    expect(contains(prism.edges, 0, 0)).toBe(true)
    expect(contains(prism.edges, 0, -0.1)).toBe(false)
    expect(contains(prism.edges, 0, -0.1, 0.02)).toBe(true)
  })
})
