// The marbles' physics: glass spheres rolling on the flat floor of a round dish. Plain numbers
// only, no DOM and no WebGL, so it can be tested on its own.
//
// Units: the dish's floor has a radius of 1. A marble of radius 0.085 is about 17 mm across in a
// dish 20 cm wide, so 1 unit is about 10 cm, and gravity is 98 units per second squared.

export const GRAVITY = 98
// A solid sphere that rolls without slipping speeds up at 5/7 of what a sliding one would: the
// rest of the pull goes into its spin.
export const ROLLING = 5 / 7
// Glass on glass bounces back most of the way; on the glazed wall a little less.
export const RESTITUTION = 0.9
export const WALL_RESTITUTION = 0.55
// The slowing a marble feels as it rolls: a constant part (rolling resistance, units/s²) and a
// part that grows with speed (the air, and losses the constant part leaves out, per second).
export const ROLLING_RESISTANCE = 0.35
export const DRAG = 0.12
export const STEP = 1 / 240

/** A small seeded random generator (mulberry32), so a layout can be repeated. */
export const random = (seed) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Lays out marbles of the given radii in a dish of radius `dish`, none touching another or the
 * wall. Returns the state `step` works on: positions, velocities, radii, masses, and each
 * marble's orientation as a quaternion (x, y, z, w).
 */
export const createMarbles = (radii, dish = 1, rand = Math.random) => {
  const count = radii.length
  const state = {
    count,
    dish,
    x: new Float64Array(count),
    y: new Float64Array(count),
    vx: new Float64Array(count),
    vy: new Float64Array(count),
    r: Float64Array.from(radii),
    m: Float64Array.from(radii, (r) => r * r * r),
    q: new Float64Array(count * 4),
  }
  // the larger marbles first, while there is still room for them
  const order = [...radii.keys()].sort((a, b) => radii[b] - radii[a])
  const placed = []
  for (const i of order) {
    const r = radii[i]
    let x = 0
    let y = 0
    for (let attempt = 0; attempt < 2000; attempt++) {
      const a = rand() * Math.PI * 2
      const d = Math.sqrt(rand()) * (dish - r - 0.01)
      x = Math.cos(a) * d
      y = Math.sin(a) * d
      if (placed.every((j) => Math.hypot(x - state.x[j], y - state.y[j]) > r + state.r[j] + 0.01))
        break
    }
    state.x[i] = x
    state.y[i] = y
    placed.push(i)
    // a random turn, so the coloured vanes do not all face the same way
    const u = rand()
    const v = rand() * Math.PI * 2
    const w = rand() * Math.PI * 2
    const s = Math.sqrt(1 - u)
    const t = Math.sqrt(u)
    state.q.set([s * Math.sin(v), s * Math.cos(v), t * Math.sin(w), t * Math.cos(w)], i * 4)
  }
  return state
}

// Turns the quaternion at q[o..o+3] by `angle` about the unit axis (ax, ay, 0), in the dish's
// frame: the new orientation is the turn applied after the old one.
const turn = (q, o, ax, ay, angle) => {
  const s = Math.sin(angle / 2)
  const rw = Math.cos(angle / 2)
  const rx = ax * s
  const ry = ay * s
  const [x, y, z, w] = [q[o], q[o + 1], q[o + 2], q[o + 3]]
  // r * q, with r's z part 0
  const nx = rw * x + rx * w - ry * z
  const ny = rw * y + ry * w + rx * z
  const nz = rw * z + rx * y - ry * x
  const nw = rw * w - rx * x - ry * y
  const len = Math.hypot(nx, ny, nz, nw) || 1
  q[o] = nx / len
  q[o + 1] = ny / len
  q[o + 2] = nz / len
  q[o + 3] = nw / len
}

/**
 * Advances the marbles by one step of `dt` seconds. (gx, gy) is the part of gravity that lies
 * along the dish's floor, in units per second squared: zero when the dish is level.
 */
export const step = (state, gx, gy, dt = STEP) => {
  const { count, dish, x, y, vx, vy, r, m, q } = state
  const ax = gx * ROLLING
  const ay = gy * ROLLING
  const pull = Math.hypot(ax, ay)

  for (let i = 0; i < count; i++) {
    let sx = vx[i] + ax * dt
    let sy = vy[i] + ay * dt
    // Rolling resistance only slows a marble down. A marble at rest stays at rest unless the
    // slope pulls harder than the resistance holds it, so a nearly level dish lets it settle.
    const speed = Math.hypot(sx, sy)
    const resist = ROLLING_RESISTANCE * dt
    if (speed <= resist && pull <= ROLLING_RESISTANCE) {
      sx = 0
      sy = 0
    } else if (speed > 0) {
      const k = Math.max(speed - resist, 0) / speed
      sx *= k
      sy *= k
    }
    const drag = Math.exp(-DRAG * dt)
    vx[i] = sx * drag
    vy[i] = sy * drag
    x[i] += vx[i] * dt
    y[i] += vy[i] * dt
  }

  // Collisions, twice over, so a marble pushed out of one does not stay inside the next: the
  // marbles against each other, then against the wall.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = x[j] - x[i]
        const dy = y[j] - y[i]
        const min = r[i] + r[j]
        const d2 = dx * dx + dy * dy
        if (d2 >= min * min || d2 === 0) continue
        const dist = Math.sqrt(d2)
        const nx = dx / dist
        const ny = dy / dist
        // pushed apart along the line between their centres, the lighter one further
        const overlap = min - dist
        const wi = m[j] / (m[i] + m[j])
        const wj = m[i] / (m[i] + m[j])
        x[i] -= nx * overlap * wi
        y[i] -= ny * overlap * wi
        x[j] += nx * overlap * wj
        y[j] += ny * overlap * wj
        const vn = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny
        if (vn >= 0) continue
        const impulse = (-(1 + RESTITUTION) * vn) / (1 / m[i] + 1 / m[j])
        vx[i] -= (impulse / m[i]) * nx
        vy[i] -= (impulse / m[i]) * ny
        vx[j] += (impulse / m[j]) * nx
        vy[j] += (impulse / m[j]) * ny
      }
    }
    // then the wall, last, so no push from another marble leaves one past it
    for (let i = 0; i < count; i++) {
      // the marble's edge stays inside the floor's edge
      const d = Math.hypot(x[i], y[i])
      const limit = dish - r[i]
      if (d > limit) {
        const nx = x[i] / d
        const ny = y[i] / d
        x[i] = nx * limit
        y[i] = ny * limit
        const vn = vx[i] * nx + vy[i] * ny
        if (vn > 0) {
          vx[i] -= (1 + WALL_RESTITUTION) * vn * nx
          vy[i] -= (1 + WALL_RESTITUTION) * vn * ny
        }
      }
    }
  }

  // Each marble turns as it rolls: about the axis across its path, by the distance over its
  // radius.
  for (let i = 0; i < count; i++) {
    const speed = Math.hypot(vx[i], vy[i])
    if (speed < 1e-9) continue
    turn(q, i * 4, -vy[i] / speed, vx[i] / speed, (speed * dt) / r[i])
  }
}

/** The marbles' kinetic energy, the spin included (a rolling sphere carries 7/5 of mv²/2). */
export const energy = (state) => {
  let e = 0
  for (let i = 0; i < state.count; i++) {
    e += 0.7 * state.m[i] * (state.vx[i] ** 2 + state.vy[i] ** 2)
  }
  return e
}

/**
 * The part of gravity along the floor of a dish tilted by `angle` radians, its lowest edge
 * towards (dx, dy) (a unit vector). Returns [gx, gy].
 */
export const slope = (angle, dx, dy) => {
  const g = GRAVITY * Math.sin(angle)
  return [g * dx, g * dy]
}
