// Builds the glass of one character: every shard as a closed solid whose sides run along the
// lines of sight, so that from the eye only its front shows and its outline stays exact.
import { BufferAttribute, BufferGeometry, Color } from 'three'

import { OUTLINES, UNITS } from './outlines.js'
import { alongSight, EYE, makeRandom, scatter, shardsAt, triangulate, WALL } from './shards.js'

// The size of the character in the plane it is read in.
const SIZE = 2.5
// The character is broken over a grid of this many cells a side, with cracks this wide.
const CELLS = 7
const CRACK = 0.014
// How near and how far the shards are thrown, as multiples of the eye's distance.
const NEAR = 0.66
const FAR = 1.42
// Half the thickness of a shard, as a fraction of its distance, and how far its front and back
// lean, so that no two catch the light alike.
const HALF_THICKNESS = 0.02
const LEAN = 0.05

// The outline centred on its bounding box and scaled to SIZE.
const contoursOf = (character) => {
  const contours = OUTLINES[character]
  const xs = contours.flatMap((flat) => flat.filter((_, i) => i % 2 === 0))
  const ys = contours.flatMap((flat) => flat.filter((_, i) => i % 2 === 1))
  const min = (list) => list.reduce((a, b) => Math.min(a, b))
  const max = (list) => list.reduce((a, b) => Math.max(a, b))
  const cx = (min(xs) + max(xs)) / 2
  const cy = (min(ys) + max(ys)) / 2
  const scale = SIZE / UNITS
  return contours.map((flat) => flat.map((v, i) => (v - (i % 2 ? cy : cx)) * scale))
}

// Runs a generator to its end and returns what it returns.
const finish = (steps) => {
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

function* breakInSteps(character, seed) {
  const random = makeRandom(seed)
  const sites = scatter(random, CELLS, SIZE / 2)
  const triangles = triangulate(contoursOf(character))
  const shards = []
  for (const site of sites) {
    yield
    shards.push(...shardsAt(site, triangles, sites, CRACK))
  }

  // the depths are spread evenly, then dealt out in a random order
  const depths = shards.map((_, i) => NEAR + ((i + 0.5) / shards.length) * (FAR - NEAR))
  for (let i = depths.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[depths[i], depths[j]] = [depths[j], depths[i]]
  }
  return shards.map((shard, i) => ({
    ...shard,
    scale: depths[i],
    lean: Array.from({ length: 4 }, () => (random() - 0.5) * 2 * LEAN),
    seed: random(),
  }))
}

export const breakCharacter = (character, seed) => finish(breakInSteps(character, seed))

// The colour at t (0 to 1) along a row of tints.
const tintAt = (tints, t) => {
  const at = Math.min(Math.max(t, 0), 1) * (tints.length - 1)
  const i = Math.min(Math.floor(at), tints.length - 2)
  return new Color(tints[i]).lerp(new Color(tints[i + 1]), at - i)
}
// What a pane of a colour takes out of the light: exp(-absorption) is the colour.
const absorptionOf = ({ r, g, b }) => [r, g, b].map((v) => -Math.log(Math.max(v, 0.012)))

/**
 * Builds the geometry of one character a little at a time: a generator that yields between steps
 * of a few milliseconds at most and returns the geometry, so it can be spread over frames.
 */
export function* buildInSteps({ character, tints }, seed) {
  const shards = yield* breakInSteps(character, seed)
  const attributes = { position: [], normal: [], aCentre: [], aTint: [], aShard: [] }

  for (const { pieces, centre, scale, lean, seed: own } of shards) {
    yield
    const at = (point, side) => {
      const [x, y] = [point[0] - centre[0], point[1] - centre[1]]
      const tilt = side < 0 ? lean[0] * x + lean[1] * y : lean[2] * x + lean[3] * y
      return alongSight(point, scale * (1 + side * HALF_THICKNESS + tilt))
    }
    const middle = alongSight(centre, scale)
    // the colour follows the character, so it is a hint of where a shard belongs
    const tint = absorptionOf(tintAt(tints, centre[0] / SIZE + 0.5))
    const triangle = (a, b, c) => {
      const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const length = Math.hypot(...normal)
      if (length === 0) return
      for (const point of [a, b, c]) {
        attributes.position.push(...point)
        attributes.normal.push(...normal.map((v) => v / length))
        attributes.aCentre.push(...middle)
        attributes.aTint.push(...tint)
        // a pane as thick as the shard, seen from the eye, has exactly its colour
        attributes.aShard.push(own, 1 / (2 * HALF_THICKNESS * scale * EYE))
      }
    }
    for (const { points, tags } of pieces) {
      const front = points.map((point) => at(point, -1))
      const back = points.map((point) => at(point, 1))
      for (let i = 1; i < points.length - 1; i++) {
        triangle(front[0], front[i], front[i + 1])
        triangle(back[0], back[i + 1], back[i])
      }
      tags.forEach((tag, i) => {
        if (tag !== WALL) return
        const next = (i + 1) % points.length
        triangle(front[i], back[i], back[next])
        triangle(front[i], back[next], front[next])
      })
    }
  }

  const geometry = new BufferGeometry()
  for (const [name, values] of Object.entries(attributes))
    geometry.setAttribute(
      name,
      new BufferAttribute(new Float32Array(values), name === 'aShard' ? 2 : 3)
    )
  return geometry
}

/** Builds the geometry of one character in one go. */
export const buildGlass = (word, seed) => finish(buildInSteps(word, seed))
