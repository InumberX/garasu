import { describe, expect, it } from 'vitest'

import { buildGlass } from '../../../src/works/itten/glass.js'
import {
  alongSight,
  areaOf,
  clip,
  EYE,
  makeRandom,
  scatter,
  shatter,
  triangulate,
  WALL,
} from '../../../src/works/itten/shards.js'
import { WORDS } from '../../../src/works/itten/words.js'

type Piece = { points: number[][]; tags: number[] }
type Shard = { pieces: Piece[]; area: number }

// clockwise outside, the hole the other way round, as in the font
const SQUARE = [0, 0, 0, 4, 4, 4, 4, 0]
const HOLE = [1, 1, 3, 1, 3, 3, 1, 3]
const total = (shards: Shard[]) => shards.reduce((sum, { area }) => sum + area, 0)

describe('triangulate', () => {
  it('leaves the holes out', () => {
    const area = triangulate([SQUARE, HOLE]).reduce((sum, { points }) => sum + areaOf(points), 0)
    expect(area).toBeCloseTo(12)
  })

  it('walls the outline only, not the lines between triangles', () => {
    const [a, b] = triangulate([SQUARE])
    const walls = ({ tags }: Piece) => tags.filter((tag) => tag === WALL).length
    expect([walls(a), walls(b)]).toEqual([2, 2])
    const inner = ({ tags }: Piece) => tags.find((tag) => tag !== WALL)
    expect(inner(a)).toBe(inner(b))
  })
})

describe('clip', () => {
  const piece = {
    points: [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ],
    tags: [5, 6, 7, 8],
  }

  it('keeps the tags of the edges left and walls the cut', () => {
    const cut = clip(piece, 1, 0, 1)
    expect(areaOf(cut.points)).toBeCloseTo(2)
    expect(cut.tags).toEqual([5, WALL, 7, 8])
  })

  it('leaves nothing of a piece on the far side', () => {
    expect(clip(piece, 1, 0, -1).points).toEqual([])
  })
})

describe('shatter', () => {
  const sites = scatter(makeRandom(3), 4, 2).map(([x, y]) => [x + 2, y + 2])

  it('loses nothing when there are no cracks', () => {
    expect(total(shatter(triangulate([SQUARE, HOLE]), sites, 0))).toBeCloseTo(12)
  })

  it('parts strokes that cross one cell without touching', () => {
    const bars = [
      [0, 0, 0, 1, 4, 1, 4, 0],
      [0, 3, 0, 4, 4, 4, 4, 3],
    ]
    const far = [
      [2, 2],
      [50, 2],
    ]
    const shards = shatter(triangulate(bars), far, 0)
    expect(shards.map(({ area }) => area)).toEqual([4, 4])
  })
})

describe('the anamorphosis', () => {
  it('shows a point at the same place from the eye, however far it is moved', () => {
    for (const scale of [0.6, 1, 1.4]) {
      const [x, y, z] = alongSight([0.5, -0.3], scale)
      expect((x / (EYE - z)) * EYE).toBeCloseTo(0.5)
      expect((y / (EYE - z)) * EYE).toBeCloseTo(-0.3)
    }
  })

  // the thickness of the glass is summed over its faces, which is right only for closed solids:
  // the signed volume must be positive, and the faces' area vectors must cancel out
  it.each(WORDS.map((word) => [word.character, word] as const))(
    'closes the solids of %s',
    (_, word) => {
      const { array } = buildGlass(word, 1).getAttribute('position')
      const sum = [0, 0, 0]
      let volume = 0
      for (let i = 0; i < array.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.slice(i, i + 9)
        const [ux, uy, uz] = [bx - ax, by - ay, bz - az]
        const [vx, vy, vz] = [cx - ax, cy - ay, cz - az]
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
        n.forEach((v, k) => (sum[k] += v))
        volume += (ax * n[0] + ay * n[1] + az * n[2]) / 6
      }
      for (const v of sum) expect(v).toBeCloseTo(0, 3)
      expect(volume).toBeGreaterThan(0)
    }
  )
})
