// Breaks a character into shards and throws them out along the lines of sight of one eye, so
// they fall back into the character only when seen from there (an anamorphosis).
//
// Space: the character lies in the plane z = 0, centred on the origin; the eye is at
// (0, 0, EYE) and looks down the z axis.
import { ShapeUtils, Vector2 } from 'three'

// How far the eye stands from the plane the character is read in.
export const EYE = 6

// ── polygons. A convex piece is { points: [[x, y], …], tags: […] } in counterclockwise order;
// tags[i] belongs to the edge from point i to the next. WALL is an edge of the glass; any other
// tag names a line the triangulation drew through the character, with more glass beyond it.
export const WALL = -1

export const areaOf = (points) =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]
    return sum + (x * ny - nx * y) / 2
  }, 0)

/** Keeps the part of a convex piece where nx·x + ny·y <= d. The new edge is a WALL. */
export const clip = ({ points, tags }, nx, ny, d) => {
  const out = { points: [], tags: [] }
  const push = (point, tag) => {
    out.points.push(point)
    out.tags.push(tag)
  }
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]
    const da = nx * a[0] + ny * a[1] - d
    const db = nx * b[0] + ny * b[1] - d
    const cross = () => {
      const t = da / (da - db)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    if (da <= 0) {
      push(a, tags[i])
      if (db > 0) push(cross(), WALL)
    } else if (db < 0) push(cross(), tags[i])
  })
  return out
}

const inside = ([x, y], ring) => {
  let odd = false
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd
  })
  return odd
}

// How far (at most) triangulate moves the points it shows to the triangulation: far too little to
// see, but enough that no three are in line.
const NUDGE = 1e-6

/**
 * Cuts a character's contours (flat lists of x and y) into triangles. The font winds its outer
 * contours one way and the holes in them the other; the largest contour is an outer one.
 */
export const triangulate = (contours) => {
  const rings = contours.map((flat) =>
    Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])
  )
  const areas = rings.map(areaOf)
  const outward = Math.sign(areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0))
  const holes = rings.filter((_, i) => Math.sign(areas[i]) !== outward)
  const pieces = []
  const random = makeRandom(1)
  let tag = 0
  rings.forEach((ring, i) => {
    if (Math.sign(areas[i]) !== outward) return
    const own = holes.filter((hole) => inside(hole[0], ring))
    // The triangulation drops a point that lies exactly on a line between two others, which
    // leaves a gap in the glass. It is shown the points a hair out of line, so it uses them all;
    // the glass is cut from the exact ones.
    const toVectors = (points) =>
      points.map(([x, y]) => new Vector2(x + random() * NUDGE, y + random() * NUDGE))
    const vertices = [ring, ...own].flat()
    const faces = ShapeUtils.triangulateShape(toVectors(ring), own.map(toVectors))
    // an edge two triangles share runs through the glass; one used once is on the outline
    const seen = new Map()
    const keyOf = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`)
    for (const [a, b, c] of faces)
      for (const key of [keyOf(a, b), keyOf(b, c), keyOf(c, a)])
        seen.set(key, seen.has(key) ? tag++ : WALL)
    // the faces all turn the same way; make it counterclockwise. A face with no area (three
    // points in a line) stays, since the faces beyond its edges are joined through it.
    const cornersOf = (face) => face.map((index) => vertices[index])
    const turn = faces.reduce((sum, face) => sum + areaOf(cornersOf(face)), 0)
    for (const face of faces) {
      const order = turn > 0 ? face : face.toReversed()
      pieces.push({
        points: cornersOf(order),
        tags: order.map((index, k) => seen.get(keyOf(index, order[(k + 1) % 3]))),
      })
    }
  })
  return pieces
}

// A small seeded generator (mulberry32): a character always breaks the same way.
export const makeRandom = (seed) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Points scattered one to a cell of a grid over the square of the given half size. */
export const scatter = (random, count, half) => {
  const step = (half * 2) / count
  return Array.from({ length: count * count }, (_, i) => [
    -half + ((i % count) + 0.5 + (random() - 0.5) * 0.9) * step,
    -half + (Math.floor(i / count) + 0.5 + (random() - 0.5) * 0.9) * step,
  ])
}

/**
 * Cuts out of the triangles what lies in the Voronoi cell of one of the sites, leaving a crack of
 * the given width around it. Returns shards, each the convex pieces that hold together:
 * [{ pieces, centre, area }].
 */
export const shardsAt = (site, triangles, sites, crack) => {
  let pieces = triangles
  for (const other of sites) {
    if (other === site) continue
    const [dx, dy] = [other[0] - site[0], other[1] - site[1]]
    const length = Math.hypot(dx, dy)
    const [nx, ny] = [dx / length, dy / length]
    const middle = (nx * (site[0] + other[0]) + ny * (site[1] + other[1])) / 2
    pieces = pieces
      .map((piece) => clip(piece, nx, ny, middle - crack / 2))
      .filter(({ points }) => points.length > 2)
  }

  // two strokes can cross one cell without touching: pieces belong to one shard only when a
  // line of the triangulation joins them
  const groups = []
  for (const piece of pieces) {
    const tags = new Set(piece.tags.filter((tag) => tag !== WALL))
    const joined = groups.filter((group) => [...tags].some((tag) => group.tags.has(tag)))
    const group = { pieces: [piece], tags }
    for (const other of joined) {
      group.pieces.push(...other.pieces)
      other.tags.forEach((tag) => group.tags.add(tag))
      groups.splice(groups.indexOf(other), 1)
    }
    groups.push(group)
  }
  const shards = []
  for (const group of groups) {
    let [area, x, y] = [0, 0, 0]
    for (const { points } of group.pieces) {
      const a = areaOf(points)
      area += a
      x += (a * points.reduce((sum, p) => sum + p[0], 0)) / points.length
      y += (a * points.reduce((sum, p) => sum + p[1], 0)) / points.length
    }
    // a speck too small to see
    if (area < 1e-7) continue
    shards.push({ pieces: group.pieces, centre: [x / area, y / area], area })
  }
  return shards
}

/** Breaks triangles along the Voronoi cells of all the sites. */
export const shatter = (triangles, sites, crack) => {
  const shards = []
  for (const site of sites) shards.push(...shardsAt(site, triangles, sites, crack))
  return shards
}

/** The point of the plane seen at (x, y), moved along the line of sight to `scale` times as far. */
export const alongSight = ([x, y], scale) => [x * scale, y * scale, EYE - EYE * scale]
