// The optics of SPECTRUM, traced on the CPU in 2D: the glass pieces, the index of refraction
// for each wavelength, the colour of each wavelength, and the path of one ray through them.
//
// Units: the screen is 1 tall, x grows to the right and y upward, and the origin is the middle
// of the screen. Angles are in radians, counter-clockwise from +x. Wavelengths are in nm.

export const LAMBDA_MIN = 400
export const LAMBDA_MAX = 700

// Cauchy's equation, n = A + B / λ² (λ in µm). B is about four times that of a real crown
// glass, so the colours part far enough to be seen on a screen.
const CAUCHY_A = 1.5
const CAUCHY_B = 0.019

export const indexOf = (lambda) => CAUCHY_A + CAUCHY_B / ((lambda / 1000) * (lambda / 1000))

// ── the colour of each wavelength
//
// The CIE 1931 colour matching functions, as the multi-lobe Gaussian fit of Wyman, Sloan and
// Shirley (2013), turned into linear sRGB. Colours outside sRGB are clipped at zero, and each
// channel is scaled so that all the wavelengths together add up to white.
const lobe = (x, mu, s1, s2) => {
  const t = (x - mu) / (x < mu ? s1 : s2)
  return Math.exp(-0.5 * t * t)
}
const xyzOf = (l) => [
  1.056 * lobe(l, 599.8, 37.9, 31.0) +
    0.362 * lobe(l, 442.0, 16.0, 26.7) -
    0.065 * lobe(l, 501.1, 20.4, 26.2),
  0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1),
  1.217 * lobe(l, 437.0, 11.8, 36.0) + 0.681 * lobe(l, 459.0, 26.0, 13.8),
]

/** rgb for each whole nm from LAMBDA_MIN to LAMBDA_MAX; their mean is (1, 1, 1). */
export const spectrumTable = () => {
  const count = LAMBDA_MAX - LAMBDA_MIN + 1
  const table = new Float32Array(count * 3)
  const sum = [0, 0, 0]
  for (let i = 0; i < count; i++) {
    const [x, y, z] = xyzOf(LAMBDA_MIN + i)
    const rgb = [
      3.2406 * x - 1.5372 * y - 0.4986 * z,
      -0.9689 * x + 1.8758 * y + 0.0415 * z,
      0.0557 * x - 0.204 * y + 1.057 * z,
    ]
    for (let c = 0; c < 3; c++) {
      table[i * 3 + c] = Math.max(rgb[c], 0)
      sum[c] += table[i * 3 + c]
    }
  }
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) table[i * 3 + c] *= count / sum[c]
  }
  return table
}

// ── the pieces
//
// Each piece is a convex outline in its own frame (the centre at the origin), with an outward
// normal at each end of each edge. A flat edge has the same normal at both ends; the lens's
// curved faces are fine polylines whose normals are those of the true circle, interpolated
// along each edge, so the light bends smoothly across them.

const flat = (points) =>
  points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    const nx = b[1] - a[1]
    const ny = a[0] - b[0]
    const l = Math.hypot(nx, ny)
    return { a, b, na: [nx / l, ny / l], nb: [nx / l, ny / l] }
  })

/** An equilateral prism with sides `side`, the apex up (+y). */
export const prismShape = (side) => {
  const r = side / Math.sqrt(3)
  const points = [90, 210, 330].map((deg) => {
    const a = (deg * Math.PI) / 180
    return [Math.cos(a) * r, Math.sin(a) * r]
  })
  return { edges: flat(points), radius: r }
}

/** A right-angle prism with legs `leg`: the right angle at the lower left, the long face facing up and to the right. */
export const rightPrismShape = (leg) => {
  const c = leg / 3
  const points = [
    [-c, -c],
    [leg - c, -c],
    [-c, leg - c],
  ]
  return { edges: flat(points), radius: Math.hypot(leg - c, c) }
}

/**
 * A biconvex lens whose axis is +x: `half` is half its height, `curve` the radius of both
 * faces, and `rim` the thickness at its top and bottom.
 */
export const lensShape = (half, curve, rim, steps = 28) => {
  const sag = curve - Math.sqrt(curve * curve - half * half)
  const cx = rim / 2 + sag - curve
  const right = []
  const left = []
  for (let i = 0; i <= steps; i++) {
    const y = -half + (2 * half * i) / steps
    const x = Math.sqrt(curve * curve - y * y)
    right.push({ p: [cx + x, y], n: [x / curve, y / curve] })
    left.push({ p: [-cx - x, -y], n: [-x / curve, -y / curve] })
  }
  const edges = []
  const arc = (points) => {
    for (let i = 0; i < points.length - 1; i++) {
      edges.push({ a: points[i].p, b: points[i + 1].p, na: points[i].n, nb: points[i + 1].n })
    }
  }
  arc(right)
  edges.push(...flat([right[steps].p, left[0].p]).slice(0, 1))
  arc(left)
  edges.push(...flat([left[steps].p, right[0].p]).slice(0, 1))
  return { edges, radius: Math.hypot(rim / 2 + sag, half) }
}

/** The piece's edges in world space, as a flat Float32Array (ax ay bx by nax nay nbx nby). */
export const placeEdges = (shape, x, y, angle) => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const out = new Float32Array(shape.edges.length * 8)
  shape.edges.forEach((e, i) => {
    out.set(
      [
        x + c * e.a[0] - s * e.a[1],
        y + s * e.a[0] + c * e.a[1],
        x + c * e.b[0] - s * e.b[1],
        y + s * e.b[0] + c * e.b[1],
        c * e.na[0] - s * e.na[1],
        s * e.na[0] + c * e.na[1],
        c * e.nb[0] - s * e.nb[1],
        s * e.nb[0] + c * e.nb[1],
      ],
      i * 8
    )
  })
  return out
}

/** Whether (px, py) is inside a placed piece, or within `pad` of it. Every piece is convex. */
export const contains = (edges, px, py, pad = 0) => {
  for (let i = 0; i < edges.length; i += 8) {
    const ax = edges[i]
    const ay = edges[i + 1]
    const bx = edges[i + 2]
    const by = edges[i + 3]
    // the outward normal of the chord, not of the curve: the outline is the polyline
    const nx = by - ay
    const ny = ax - bx
    const l = Math.hypot(nx, ny)
    if (((px - ax) * nx + (py - ay) * ny) / l > pad) return false
  }
  return true
}

// Unpolarised light: the mean of the s and p reflectances.
const fresnel = (n1, n2, cosi, cost) => {
  const rs = (n1 * cosi - n2 * cost) / (n1 * cosi + n2 * cost)
  const rp = (n2 * cosi - n1 * cost) / (n2 * cosi + n1 * cost)
  return (rs * rs + rp * rp) / 2
}

const EPS = 1e-5

/**
 * Follows one ray of wavelength `lambda` from (ox, oy) in the direction (dx, dy) (a unit
 * vector) through the placed pieces (`{ edges, x, y, radius }`), and calls `segment(x0, y0,
 * x1, y1)` for each straight stretch of its path, the last one `far` long.
 *
 * At each face the ray is either reflected or refracted: reflected with the probability that
 * the Fresnel equations give, or always when the angle is past the critical angle (total
 * internal reflection). Averaged over many rays, this splits the light in the right shares.
 * `random` returns a number in [0, 1).
 */
export const traceRay = (pieces, ox, oy, dx, dy, lambda, segment, options = {}) => {
  const { maxBounces = 14, far = 4, random = Math.random } = options
  const n = indexOf(lambda)
  for (let bounce = 0; bounce <= maxBounces; bounce++) {
    let best = far
    let hit = null
    let hitS = 0
    for (const piece of pieces) {
      // skip a piece the ray passes clear of, or that lies behind it
      const cx = piece.x - ox
      const cy = piece.y - oy
      const along = cx * dx + cy * dy
      const across = cx * dy - cy * dx
      if (Math.abs(across) > piece.radius || along < -piece.radius) continue
      const e = piece.edges
      for (let i = 0; i < e.length; i += 8) {
        const ex = e[i + 2] - e[i]
        const ey = e[i + 3] - e[i + 1]
        const den = dx * ey - dy * ex
        if (Math.abs(den) < 1e-12) continue
        const wx = e[i] - ox
        const wy = e[i + 1] - oy
        const t = (wx * ey - wy * ex) / den
        if (t <= EPS || t >= best) continue
        const s = (wx * dy - wy * dx) / den
        if (s < 0 || s > 1) continue
        best = t
        hit = { e, i }
        hitS = s
      }
    }
    const px = ox + dx * best
    const py = oy + dy * best
    segment(ox, oy, px, py)
    if (!hit) return

    const { e, i } = hit
    // the face's own normal decides which side the ray is on; the interpolated one bends it
    const gx = e[i + 3] - e[i + 1]
    const gy = e[i] - e[i + 2]
    let nx = e[i + 4] + (e[i + 6] - e[i + 4]) * hitS
    let ny = e[i + 5] + (e[i + 7] - e[i + 5]) * hitS
    const nl = Math.hypot(nx, ny)
    nx /= nl
    ny /= nl
    const entering = dx * gx + dy * gy < 0
    const n1 = entering ? 1 : n
    const n2 = entering ? n : 1
    // the normal on the side the ray comes from
    if (!entering) {
      nx = -nx
      ny = -ny
    }
    const cosi = Math.min(Math.max(-(dx * nx + dy * ny), 0), 1)
    const eta = n1 / n2
    const k = 1 - eta * eta * (1 - cosi * cosi)
    let reflect = k < 0
    if (!reflect) {
      const cost = Math.sqrt(k)
      reflect = random() < fresnel(n1, n2, cosi, cost)
      if (!reflect) {
        dx = eta * dx + (eta * cosi - cost) * nx
        dy = eta * dy + (eta * cosi - cost) * ny
      }
    }
    if (reflect) {
      dx += 2 * cosi * nx
      dy += 2 * cosi * ny
    }
    const dl = Math.hypot(dx, dy)
    dx /= dl
    dy /= dl
    ox = px
    oy = py
  }
}
