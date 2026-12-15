import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  Mesh,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Vector2,
  Vector4,
  FloatType,
  HalfFloatType,
  LinearFilter,
  ClampToEdgeWrapping,
  CustomBlending,
  NormalBlending,
  AddEquation,
  OneFactor,
  DynamicDrawUsage,
  DoubleSide,
} from 'three'

import {
  LAMBDA_MIN,
  LAMBDA_MAX,
  indexOf,
  spectrumTable,
  prismShape,
  rightPrismShape,
  lensShape,
  placeEdges,
  contains,
  traceRay,
} from './optics.js'
import * as S from './shaders.js'

// Rays traced each frame, and the fewest it drops to on a slow device. Each ray has its own
// wavelength and its own place across the beam.
const RAYS = 1024
const MIN_RAYS = 384
const MAX_BOUNCES = 14
// Frames of RAYS rays are added up until this many rays in all (fewer rays a frame take more
// frames); after that the picture is still and nothing is drawn until something moves.
const MAX_PASSES = 72
// The width a ray is drawn with (CSS pixels), and how bright the beam is before it is split.
const LINE_PX = 1.6
const BEAM_BRIGHTNESS = 1.4
// The handle that turns a piece: its radius, and its distance outside the piece (CSS pixels).
const HANDLE_PX = 7
const HANDLE_GAP_PX = 20
// How far outside a piece or a handle a press still takes hold of it (CSS pixels).
const PAD_PX = 14

const GLASS_FILL = [0.62, 0.76, 0.92, 0.05]
const GLASS_LINE = [0.8, 0.88, 1, 0.34]
const GLASS_LINE_HOT = [0.86, 0.93, 1, 0.62]
const LAMP_BODY = [0.11, 0.12, 0.13, 1]
const LAMP_SLIT = [1, 0.97, 0.9, 0.95]

/**
 * Where everything starts, for a screen `aspect` wide and 1 tall. On a landscape screen the
 * light runs from left to right; on a portrait one, from the bottom up. The prism stands at
 * the angle of least deviation, and the lens is set on the colours' path so that it brings
 * them back together beyond it.
 */
const defaultLayout = (aspect) => {
  const portrait = aspect < 1
  const short = portrait ? aspect : 1
  // past 2:1 the distances stop growing, or the fan would outgrow the lens; the group stays
  // in the middle of the screen
  const long = Math.min(portrait ? 1 / aspect : aspect, 2) * short
  const size = 0.24 * Math.min(short, long * 0.55)
  // half the angle the prism turns green light through, at least deviation
  const half = (2 * Math.asin(indexOf(550) * 0.5) - Math.PI / 3) / 2
  const tan = Math.tan(half)
  const uLight = -0.4 * long
  const uPrism = -0.08 * long
  const uLens = 0.22 * long
  const rise = (uPrism - uLight) * tan
  const vPrism = rise / 2
  const toLens = (uLens - uPrism) / Math.cos(half)
  const place = (u, v, angle) =>
    portrait ? { x: -v, y: u, angle: angle + Math.PI / 2 } : { x: u, y: v, angle }
  return {
    size,
    // a focal length of about a quarter of the distance from the prism: the colours meet
    // again about a third of that distance past the lens
    curve: 0.3 * toLens,
    light: place(uLight, -rise / 2, half),
    // a little below the beam, so the light crosses the middle of the prism, not its base
    prism: place(uPrism, vPrism - size * 0.12, 0),
    lens: place(uLens, vPrism - (uLens - uPrism) * tan, -half),
    corner: place(0.36 * long, 0.3 * short, 0),
  }
}

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 or rendering to a half-float texture is not
 * available.
 */
export const mount = (canvas, options = {}) => {
  const host = canvas.parentElement
  const fixedQuality = options.fixedQuality ?? false
  // CSS pixels at the bottom that the page covers with its own controls
  const bottomInset = options.bottomInset ?? 0

  let renderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }
  const gl = renderer.getContext()
  const fullFloat = !!gl.getExtension('EXT_color_buffer_float')
  // the rays are added up in a half-float texture
  if (!fullFloat && !gl.getExtension('EXT_color_buffer_half_float')) {
    renderer.dispose()
    return null
  }
  renderer.setPixelRatio(1)
  renderer.autoClear = false
  renderer.setClearColor(0x000000, 1)

  const triangle = new BufferGeometry()
  triangle.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  )
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const mesh = new Mesh(triangle)
  mesh.frustumCulled = false
  scene.add(mesh)
  const material = (fragmentShader, uniforms, extra = {}) =>
    new ShaderMaterial({
      uniforms,
      vertexShader: S.FULLSCREEN_VERT,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      ...extra,
    })
  const pass = (mat, renderTarget, geometry = triangle) => {
    mesh.geometry = geometry
    mesh.material = mat
    renderer.setRenderTarget(renderTarget)
    renderer.render(scene, camera)
  }

  const view = new Vector4(0, 0, 1, 1)
  const spectrum = spectrumTable()

  // ── the rays: one quad for each straight stretch of each ray
  const maxLineVertices = RAYS * (MAX_BOUNCES + 1) * 6
  const linePositions = new Float32Array(maxLineVertices * 3)
  const lineColors = new Float32Array(maxLineVertices * 3)
  const lines = new BufferGeometry()
  const linePositionAttr = new BufferAttribute(linePositions, 3).setUsage(DynamicDrawUsage)
  const lineColorAttr = new BufferAttribute(lineColors, 3).setUsage(DynamicDrawUsage)
  lines.setAttribute('position', linePositionAttr)
  lines.setAttribute('aColor', lineColorAttr)
  const lineMat = new ShaderMaterial({
    uniforms: { uView: { value: view } },
    vertexShader: S.LINE_VERT,
    fragmentShader: S.LINE_FRAG,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    side: DoubleSide,
  })

  // ── the glass, the lamp and the handles, drawn over the light
  const maxShapeVertices = 12000
  const shapePositions = new Float32Array(maxShapeVertices * 3)
  const shapeColors = new Float32Array(maxShapeVertices * 4)
  const shapes = new BufferGeometry()
  const shapePositionAttr = new BufferAttribute(shapePositions, 3).setUsage(DynamicDrawUsage)
  const shapeColorAttr = new BufferAttribute(shapeColors, 4).setUsage(DynamicDrawUsage)
  shapes.setAttribute('position', shapePositionAttr)
  shapes.setAttribute('aColor', shapeColorAttr)
  const shapeMat = new ShaderMaterial({
    uniforms: { uView: { value: view } },
    vertexShader: S.SHAPE_VERT,
    fragmentShader: S.SHAPE_FRAG,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: NormalBlending,
    side: DoubleSide,
  })

  // ── adding up, glow and display
  const targetOptions = (type) => ({
    type,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
  })
  const passTarget = new WebGLRenderTarget(1, 1, targetOptions(HalfFloatType))
  // a float target is sampled with linear filtering, which WebGL2 allows only with this
  const accumType =
    fullFloat && gl.getExtension('OES_texture_float_linear') ? FloatType : HalfFloatType
  let accum = [
    new WebGLRenderTarget(1, 1, targetOptions(accumType)),
    new WebGLRenderTarget(1, 1, targetOptions(accumType)),
  ]
  const glow = [
    new WebGLRenderTarget(1, 1, targetOptions(HalfFloatType)),
    new WebGLRenderTarget(1, 1, targetOptions(HalfFloatType)),
  ]
  const blendMat = material(S.BLEND_FRAG, {
    tPrev: { value: null },
    tPass: { value: passTarget.texture },
    uAlpha: { value: 1 },
  })
  const downMat = material(S.DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() } })
  const blurMat = material(S.BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new Vector2() } })
  const displayMat = material(S.DISPLAY_FRAG, {
    tAccum: { value: null },
    tGlow: { value: glow[0].texture },
    uView: { value: view },
    uFade: { value: 0 },
    uSeed: { value: Math.random() * 50 },
  })

  // ── the pieces, in screen heights from the middle of the screen
  const lamp = { angle: 0, x: 0, y: 0, length: 1, height: 1, beam: 1 }
  const pieces = [
    { kind: 'prism', handle: -Math.PI / 2 },
    { kind: 'lens', handle: Math.PI / 2 },
    { kind: 'corner', handle: (-3 * Math.PI) / 4 },
  ].map((piece) => ({ ...piece, angle: 0, x: 0, y: 0, radius: 1, edges: null }))
  // Until the visitor moves something, a resize lays everything out afresh. After that a
  // resize keeps each piece where it is, unless the screen turns between portrait and
  // landscape: the light would then run across the new screen, so it starts again.
  let arranged = false
  let portrait = null

  const place = (item) => {
    if (item.shape) item.edges = placeEdges(item.shape, item.x, item.y, item.angle)
  }
  // the share of the screen's height, at the bottom, that the page covers
  const inset = () => Math.min(bottomInset / cssH, 0.5)
  const moveTo = (item, x, y) => {
    const margin = 0.02
    const bottom = Math.max(margin, inset())
    item.x = Math.min(Math.max(x, view.x + margin), view.x + view.z - margin)
    item.y = Math.min(Math.max(y, -0.5 + bottom), 0.5 - margin)
    place(item)
  }
  const arrange = () => {
    // judged on the uncovered part, the same shape defaultLayout is given below
    const nowPortrait = view.z / (1 - inset()) < 1
    if (portrait !== null && portrait !== nowPortrait) arranged = false
    portrait = nowPortrait
    // laid out in the part of the screen the page leaves uncovered, then fitted to the screen
    const open = 1 - inset()
    const fit = (p) => ({ x: p.x * open, y: p.y * open + (1 - open) / 2, angle: p.angle })
    const base = defaultLayout(view.z / open)
    const layout = {
      size: base.size * open,
      curve: base.curve * open,
      light: fit(base.light),
      prism: fit(base.prism),
      lens: fit(base.lens),
      corner: fit(base.corner),
    }
    const size = layout.size
    const shapesOf = {
      prism: prismShape(size),
      lens: lensShape(size * 0.42, Math.max(layout.curve, size * 0.5), size * 0.05),
      corner: rightPrismShape(size * 0.8),
    }
    pieces.forEach((piece) => {
      piece.shape = shapesOf[piece.kind]
      piece.radius = piece.shape.radius
      if (!arranged) {
        piece.angle = layout[piece.kind].angle
      }
      const at = arranged ? piece : layout[piece.kind]
      moveTo(piece, at.x, at.y)
    })
    lamp.length = size * 0.42
    lamp.height = size * 0.2
    lamp.beam = size * 0.06
    if (!arranged) lamp.angle = layout.light.angle
    const at = arranged ? lamp : layout.light
    moveTo(lamp, at.x, at.y)
  }

  // ── progress
  // the picture is still once this many rays have been added up, at whatever rays per frame
  const RAYS_TO_REST = MAX_PASSES * RAYS
  let traced = 0
  let needsDisplay = true
  let raysPerPass = RAYS
  let raf = 0
  let running = false
  let last = 0
  // set when the loop starts again after a rest, so the rest is not counted as a frame
  let waking = false
  // asks for a frame, unless one is already coming; the loop stops itself when idle
  const wake = () => {
    if (!running || raf) return
    waking = true
    raf = requestAnimationFrame(frame)
  }
  const redraw = () => {
    needsDisplay = true
    wake()
  }
  const changed = () => {
    traced = 0
    redraw()
  }

  let scale = 1
  let width = 1
  let height = 1
  let cssW = 1
  let cssH = 1
  const resize = () => {
    cssW = Math.max(host.clientWidth, 1)
    cssH = Math.max(host.clientHeight, 1)
    const dpr = Math.min(devicePixelRatio || 1, 2) * scale
    width = Math.max(Math.round(cssW * dpr), 2)
    height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    passTarget.setSize(width, height)
    accum.forEach((rt) => rt.setSize(width, height))
    const gw = Math.max(Math.round(width / 4), 2)
    const gh = Math.max(Math.round(height / 4), 2)
    glow.forEach((rt) => rt.setSize(gw, gh))
    downMat.uniforms.uTexel.value.set(1 / width, 1 / height)
    const aspect = cssW / cssH
    view.set(-aspect / 2, -0.5, aspect, 1)
    arrange()
    changed()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── tracing one frame's rays
  const tracePass = () => {
    const halfWidth = (LINE_PX * Math.min(devicePixelRatio || 1, 2) * scale) / 2 / height
    const n = raysPerPass
    const intensity = (BEAM_BRIGHTNESS * lamp.beam) / (n * 2 * halfWidth)
    const dx = Math.cos(lamp.angle)
    const dy = Math.sin(lamp.angle)
    const sx = lamp.x + (dx * lamp.length) / 2
    const sy = lamp.y + (dy * lamp.length) / 2
    let v = 0
    let r = 0
    let g = 0
    let b = 0
    const segment = (x0, y0, x1, y1) => {
      if (v + 6 > maxLineVertices) return
      const ex = x1 - x0
      const ey = y1 - y0
      const l = Math.hypot(ex, ey)
      if (l < 1e-6) return
      const px = (-ey / l) * halfWidth
      const py = (ex / l) * halfWidth
      const corners = [
        [x0 + px, y0 + py, 1],
        [x0 - px, y0 - py, -1],
        [x1 + px, y1 + py, 1],
        [x1 + px, y1 + py, 1],
        [x0 - px, y0 - py, -1],
        [x1 - px, y1 - py, -1],
      ]
      for (const c of corners) {
        linePositions.set(c, v * 3)
        lineColors[v * 3] = r
        lineColors[v * 3 + 1] = g
        lineColors[v * 3 + 2] = b
        v++
      }
    }
    const range = LAMBDA_MAX - LAMBDA_MIN
    for (let i = 0; i < n; i++) {
      // the wavelengths are spread evenly over the frame's rays; the places across the beam
      // are random, so no wavelength keeps to one side of it
      const lambda = LAMBDA_MIN + ((i + Math.random()) / n) * range
      const k = Math.min(Math.round(lambda - LAMBDA_MIN), range) * 3
      r = spectrum[k] * intensity
      g = spectrum[k + 1] * intensity
      b = spectrum[k + 2] * intensity
      const offset = (Math.random() - 0.5) * lamp.beam
      traceRay(pieces, sx - dy * offset, sy + dx * offset, dx, dy, lambda, segment, {
        maxBounces: MAX_BOUNCES,
        // long enough to leave the screen from any point on it
        far: Math.hypot(view.z, 1) + 0.1,
      })
    }
    linePositionAttr.clearUpdateRanges()
    lineColorAttr.clearUpdateRanges()
    linePositionAttr.addUpdateRange(0, v * 3)
    lineColorAttr.addUpdateRange(0, v * 3)
    linePositionAttr.needsUpdate = true
    lineColorAttr.needsUpdate = true
    lines.setDrawRange(0, v)

    renderer.setRenderTarget(passTarget)
    renderer.clear()
    pass(lineMat, passTarget, lines)

    // a mean over rays, so a frame of fewer rays counts for less
    traced += n
    blendMat.uniforms.tPrev.value = accum[0].texture
    blendMat.uniforms.uAlpha.value = n / traced
    pass(blendMat, accum[1])
    accum = [accum[1], accum[0]]

    downMat.uniforms.tSrc.value = accum[0].texture
    pass(downMat, glow[0])
    for (let i = 0; i < 2; i++) {
      blurMat.uniforms.tSrc.value = glow[0].texture
      blurMat.uniforms.uDir.value.set((1 + i) / glow[0].width, 0)
      pass(blurMat, glow[1])
      blurMat.uniforms.tSrc.value = glow[1].texture
      blurMat.uniforms.uDir.value.set(0, (1 + i) / glow[0].height)
      pass(blurMat, glow[0])
    }
  }

  // ── the shapes over the light
  let hover = null
  let drag = null
  const pxToWorld = (px) => px / cssH
  const handleOf = (piece) => {
    const d = piece.radius + pxToWorld(HANDLE_GAP_PX)
    const at = (a) => ({ x: piece.x + Math.cos(a) * d, y: piece.y + Math.sin(a) * d })
    const h = at(piece.angle + piece.handle)
    // while it is being turned, the handle stays on the side it was taken by
    if (drag?.kind === 'turn' && drag.piece === piece) {
      return drag.flipped ? at(piece.angle + piece.handle + Math.PI) : h
    }
    const r = pxToWorld(HANDLE_PX)
    const inside =
      h.x > view.x + r && h.x < view.x + view.z - r && h.y > -0.5 + inset() + r && h.y < 0.5 - r
    // a handle that would leave the screen moves to the other side of the piece
    return inside ? h : { ...at(piece.angle + piece.handle + Math.PI), flipped: true }
  }
  const lampCorners = () => {
    const c = Math.cos(lamp.angle)
    const s = Math.sin(lamp.angle)
    const l = lamp.length / 2
    const h = lamp.height / 2
    return [
      [-l, -h],
      [l, -h],
      [l, h],
      [-l, h],
    ].map(([u, w]) => [lamp.x + c * u - s * w, lamp.y + s * u + c * w])
  }

  const drawShapes = () => {
    let v = 0
    const tri = (a, b, c, color) => {
      if (v + 3 > maxShapeVertices) return
      for (const p of [a, b, c]) {
        shapePositions[v * 3] = p[0]
        shapePositions[v * 3 + 1] = p[1]
        shapePositions[v * 3 + 2] = 0
        shapeColors.set(color, v * 4)
        v++
      }
    }
    const fill = (points, color) => {
      for (let i = 1; i < points.length - 1; i++) tri(points[0], points[i], points[i + 1], color)
    }
    // a closed outline of a convex polygon (counter-clockwise), mitred at the corners
    const outline = (points, halfWidth, color) => {
      const count = points.length
      const normals = points.map((a, i) => {
        const b = points[(i + 1) % count]
        const nx = b[1] - a[1]
        const ny = a[0] - b[0]
        const l = Math.hypot(nx, ny) || 1
        return [nx / l, ny / l]
      })
      const outer = []
      const inner = []
      points.forEach((p, i) => {
        const n0 = normals[(i + count - 1) % count]
        const n1 = normals[i]
        const k = halfWidth / (1 + n0[0] * n1[0] + n0[1] * n1[1])
        const ox = (n0[0] + n1[0]) * k
        const oy = (n0[1] + n1[1]) * k
        outer.push([p[0] + ox, p[1] + oy])
        inner.push([p[0] - ox, p[1] - oy])
      })
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        tri(outer[i], inner[i], outer[j], color)
        tri(outer[j], inner[i], inner[j], color)
      }
    }
    const circle = (x, y, radius) =>
      Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2
        return [x + Math.cos(a) * radius, y + Math.sin(a) * radius]
      })
    const line = pxToWorld(0.6)

    pieces.forEach((piece) => {
      const points = []
      for (let i = 0; i < piece.edges.length; i += 8) {
        points.push([piece.edges[i], piece.edges[i + 1]])
      }
      const hot = hover?.piece === piece || drag?.piece === piece
      fill(points, GLASS_FILL)
      outline(points, line, hot ? GLASS_LINE_HOT : GLASS_LINE)
      const h = handleOf(piece)
      const handleHot = hover?.piece === piece && hover.kind === 'turn'
      const turning = drag?.piece === piece && drag.kind === 'turn'
      outline(
        circle(h.x, h.y, pxToWorld(HANDLE_PX)),
        line,
        handleHot || turning ? GLASS_LINE_HOT : [0.8, 0.88, 1, hot ? 0.36 : 0.2]
      )
    })

    const body = lampCorners()
    fill(body, LAMP_BODY)
    const lampHot = hover?.kind === 'lamp' || drag?.kind === 'lamp'
    outline(body, line, lampHot ? GLASS_LINE_HOT : GLASS_LINE)
    // the slit the light leaves by
    const c = Math.cos(lamp.angle)
    const s = Math.sin(lamp.angle)
    const fx = lamp.x + (c * lamp.length) / 2
    const fy = lamp.y + (s * lamp.length) / 2
    const t = pxToWorld(1.2)
    const w = lamp.beam / 2
    fill(
      [
        [fx - s * w - c * t, fy + c * w - s * t],
        [fx - s * w + c * t * 0.2, fy + c * w + s * t * 0.2],
        [fx + s * w + c * t * 0.2, fy - c * w + s * t * 0.2],
        [fx + s * w - c * t, fy - c * w - s * t],
      ],
      LAMP_SLIT
    )

    shapePositionAttr.clearUpdateRanges()
    shapeColorAttr.clearUpdateRanges()
    shapePositionAttr.addUpdateRange(0, v * 3)
    shapeColorAttr.addUpdateRange(0, v * 4)
    shapePositionAttr.needsUpdate = true
    shapeColorAttr.needsUpdate = true
    shapes.setDrawRange(0, v)
    pass(shapeMat, null, shapes)
  }

  // ── interaction: press a piece to move it, its round handle to turn it, the lamp to move
  // it, and anywhere else to aim the lamp there. The wheel turns what is under the pointer.
  const toWorld = (event) => {
    const rect = canvas.getBoundingClientRect()
    return {
      x: view.x + ((event.clientX - rect.left) / rect.width) * view.z,
      y: view.y + (1 - (event.clientY - rect.top) / rect.height) * view.w,
    }
  }
  const inLamp = (p, pad) => {
    const c = Math.cos(lamp.angle)
    const s = Math.sin(lamp.angle)
    const u = (p.x - lamp.x) * c + (p.y - lamp.y) * s
    const w = -(p.x - lamp.x) * s + (p.y - lamp.y) * c
    return Math.abs(u) <= lamp.length / 2 + pad && Math.abs(w) <= lamp.height / 2 + pad
  }
  const targetAt = (p) => {
    const pad = pxToWorld(PAD_PX)
    for (const piece of pieces) {
      const h = handleOf(piece)
      if (Math.hypot(p.x - h.x, p.y - h.y) < pxToWorld(HANDLE_PX) + pad) {
        return { kind: 'turn', piece, flipped: !!h.flipped }
      }
    }
    // the exact outlines first, so where a pad overlaps another piece, the piece itself wins
    for (const exact of [true, false]) {
      if (inLamp(p, exact ? 0 : pad)) return { kind: 'lamp' }
      for (const piece of pieces) {
        if (contains(piece.edges, p.x, p.y, exact ? 0 : pad)) return { kind: 'move', piece }
      }
    }
    return { kind: 'aim' }
  }
  const cursorOf = (target) => (target.kind === 'aim' ? 'crosshair' : drag ? 'grabbing' : 'grab')
  const sameTarget = (a, b) => a?.kind === b?.kind && a?.piece === b?.piece

  const aim = (p) => {
    const dx = p.x - lamp.x
    const dy = p.y - lamp.y
    if (Math.hypot(dx, dy) < lamp.length / 2) return
    lamp.angle = Math.atan2(dy, dx)
    changed()
  }
  const dragTo = (p) => {
    if (drag.kind === 'aim') aim(p)
    else if (drag.kind === 'turn') {
      const piece = drag.piece
      piece.angle = Math.atan2(p.y - piece.y, p.x - piece.x) + drag.turn
      place(piece)
      changed()
    } else {
      const item = drag.kind === 'lamp' ? lamp : drag.piece
      moveTo(item, p.x - drag.dx, p.y - drag.dy)
      changed()
    }
    arranged = true
  }

  // One pointer at a time, held with pointer capture on the canvas (not its parent: the
  // page's own buttons and links sit in the parent, and capturing there would swallow them).
  let pointerId = null
  const onPointerDown = (event) => {
    if (pointerId !== null || event.button !== 0) return
    pointerId = event.pointerId
    canvas.setPointerCapture?.(event.pointerId)
    const p = toWorld(event)
    const target = targetAt(p)
    const item = target.kind === 'lamp' ? lamp : target.piece
    drag = { ...target, dx: item ? p.x - item.x : 0, dy: item ? p.y - item.y : 0, turn: 0 }
    // a press anywhere on the handle turns the piece from where it is, without a jump
    if (target.kind === 'turn') {
      drag.turn = target.piece.angle - Math.atan2(p.y - target.piece.y, p.x - target.piece.x)
      drag.flipped = !!target.flipped
    }
    canvas.style.cursor = cursorOf(target)
    if (target.kind === 'aim') {
      aim(p)
      arranged = true
    }
    hover = null
    redraw()
  }
  const onPointerMove = (event) => {
    const p = toWorld(event)
    if (drag && event.pointerId === pointerId) {
      dragTo(p)
      return
    }
    if (drag || event.pointerType !== 'mouse') return
    const target = targetAt(p)
    canvas.style.cursor = cursorOf(target)
    const next = target.kind === 'aim' ? null : target
    if (!sameTarget(next, hover)) {
      hover = next
      redraw()
    }
  }
  const release = (event) => {
    if (event.pointerId !== pointerId) return
    pointerId = null
    drag = null
    canvas.style.cursor = ''
    redraw()
  }
  const onPointerLeave = () => {
    if (drag || !hover) return
    hover = null
    redraw()
  }
  const onWheel = (event) => {
    // a pinch on a trackpad is a wheel with ctrl held: leave it to the browser's zoom
    if (event.ctrlKey) return
    const target = targetAt(toWorld(event))
    if (target.kind === 'aim') return
    event.preventDefault()
    const unit = [1, 16, 400][event.deltaMode] ?? 1
    const delta = event.deltaY * unit * 0.0015
    if (target.kind === 'lamp') lamp.angle -= delta
    else {
      target.piece.angle -= delta
      place(target.piece)
    }
    arranged = true
    changed()
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })
  canvas.addEventListener('wheel', onWheel, { passive: false })
  // the textures come back empty
  canvas.addEventListener('webglcontextrestored', changed)

  // ── loop
  let elapsed = 0
  let visible = true
  let frameAvg = 16
  let slowSince = 0

  function frame(now) {
    raf = 0
    if (!running) return
    const dt = waking ? 0.016 : Math.min(Math.max((now - last) / 1000, 0), 0.1)
    waking = false
    last = now
    elapsed += dt
    const fading = elapsed < 1.3
    const tracing = traced < RAYS_TO_REST
    if (!tracing && !needsDisplay && !fading) return

    // when the frame budget is missed while tracing, trace fewer rays, then lower the
    // resolution
    if (tracing) frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && tracing && elapsed > 2 && frameAvg > 24) {
      if (elapsed - slowSince > 1) {
        if (raysPerPass > MIN_RAYS) raysPerPass = Math.max(MIN_RAYS, Math.round(raysPerPass * 0.8))
        else if (scale > 0.6) {
          scale = Math.max(0.6, scale * 0.85)
          resize()
        }
        slowSince = elapsed
        frameAvg = 16
      }
    } else slowSince = elapsed

    if (tracing) tracePass()

    displayMat.uniforms.tAccum.value = accum[0].texture
    displayMat.uniforms.uFade.value = Math.min(elapsed / 1.2, 1)
    pass(displayMat, null)
    drawShapes()
    needsDisplay = false
    // straight to the next frame, so that the time between frames includes this one's work
    // a frame asked for during this one (a quality step resizes) continues the loop
    waking = false
    if (running && !raf && (fading || traced < RAYS_TO_REST)) raf = requestAnimationFrame(frame)
  }

  const update = () => {
    const should = visible && !document.hidden
    if (should && !running) {
      running = true
      // a browser may drop a canvas's picture while it is out of sight
      redraw()
    } else if (!should && running) {
      running = false
      cancelAnimationFrame(raf)
      raf = 0
    }
  }
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  })
  intersection.observe(host)
  document.addEventListener('visibilitychange', update)
  update()

  return {
    dispose: () => {
      running = false
      cancelAnimationFrame(raf)
      intersection.disconnect()
      resizeObserver.disconnect()
      document.removeEventListener('visibilitychange', update)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', release)
      canvas.removeEventListener('pointercancel', release)
      canvas.removeEventListener('lostpointercapture', release)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('webglcontextrestored', changed)
      ;[passTarget, ...accum, ...glow].forEach((rt) => rt.dispose())
      ;[lineMat, shapeMat, blendMat, downMat, blurMat, displayMat].forEach((mat) => mat.dispose())
      lines.dispose()
      shapes.dispose()
      triangle.dispose()
      renderer.dispose()
    },
  }
}
