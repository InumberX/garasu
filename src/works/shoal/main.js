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
  Vector3,
  Vector4,
  FloatType,
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  ClampToEdgeWrapping,
  CustomBlending,
  AddEquation,
  OneFactor,
} from 'three'

import * as S from './shaders.js'

const WAVE_COUNT = 14
// The ripple simulation: cells per unit of screen height, and the most along the longer side.
const CELLS_PER_UNIT = 300
const MAX_CELLS = 640
const STEPS_PER_SECOND = 150
const MAX_STEPS_PER_FRAME = 5
// How high a ripple stands: the simulation's heights are multiplied by this (screen heights).
const RIPPLE_HEIGHT = 1 / 300
// The caustics grid: one vertex every this many CSS pixels, and the most along the longer side.
const PIXELS_PER_VERTEX = 2.2
const MAX_VERTICES = 720
// The surface reaches this far past each edge of the screen, so light bent in from outside it
// still lands on the bed that is in view.
const MARGIN = 0.14
// The sun: a little to the upper left, and high. The direction the light travels.
const LIGHT = new Vector3(0.16, -0.1, -1).normalize()
// red, green and blue: water bends blue a little more than red. Exaggerated, so the colours
// part at the brightest lines.
const IORS = [1.322, 1.336, 1.354]
// Unless the visitor prefers reduced motion, a drop falls somewhere every so often.
const DROP_EVERY = [3.5, 8]
// With reduced motion the wind's waves stand still, and the piece draws only while the
// visitor's ripples are still moving: this many seconds after the last push or drop.
const RIPPLE_SETTLE = 10

/**
 * Starts the piece on a canvas. The canvas is sized to its parent element.
 * Returns `{ dispose }`, or `null` when WebGL2 or rendering to a half-float texture is not
 * available.
 */
export const mount = (canvas, options = {}) => {
  const host = canvas.parentElement
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fixedQuality = options.fixedQuality ?? false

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
  // the caustics are added up in a half-float texture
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
      defines: { WAVE_COUNT },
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

  // ── the wind's waves: a spread of wavelengths, mostly travelling with the wind
  const waves = Array.from({ length: WAVE_COUNT }, () => new Vector4())
  const phases = new Array(WAVE_COUNT).fill(0)
  const wind = Math.random() * Math.PI * 2
  waves.forEach((wave, i) => {
    const t = i / (WAVE_COUNT - 1)
    const length = 0.07 * Math.pow(0.42 / 0.07, t) * (0.9 + Math.random() * 0.2)
    const k = (Math.PI * 2) / length
    // the long waves follow the wind; the short ones run every way, and cross into a net
    const spread = (Math.random() + Math.random() - 1) * (0.7 + 2.2 * (1 - t))
    const angle = wind + spread
    // deep-water dispersion, with a gravity that makes the waves read at the size of the screen
    const omega = Math.sqrt(0.75 * k)
    // the slope each wave adds; the short ones are steeper, as wind ripples are
    const slope = 0.03 * (1.25 - 0.5 * t)
    wave.set(Math.cos(angle) * k, Math.sin(angle) * k, omega, slope / k)
    phases[i] = Math.random() * Math.PI * 2
  })

  // ── layout: the visible part of the bed (uView) and the surface around it (uDomain)
  const view = new Vector4(0, 0, 1, 1)
  const domain = new Vector4(0, 0, 1, 1)
  const time = { value: 0 }
  const water = {
    uWaves: { value: waves },
    uPhases: { value: phases },
    uTime: time,
    tRipple: { value: null },
    uDomain: { value: domain },
    uBedSeed: { value: Math.random() * 50 },
  }

  // ── ripples
  const texel = new Vector2(1, 1)
  const cells = new Vector2(1, 1)
  const simMat = material(S.SIM_FRAG, {
    tState: { value: null },
    uTexel: { value: texel },
    uCells: { value: cells },
    uSeg: { value: new Vector4() },
    uPush: { value: 0 },
    uRadius: { value: 6 },
    uDrop: { value: new Vector4() },
    uReset: { value: 0 },
  })
  const slopeMat = material(S.SLOPE_FRAG, {
    tState: { value: null },
    uTexel: { value: texel },
    uScale: { value: 1 },
  })
  const stateOptions = {
    type: fullFloat ? FloatType : HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
  }
  const smoothOptions = {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
  }
  let state = [new WebGLRenderTarget(1, 1, stateOptions), new WebGLRenderTarget(1, 1, stateOptions)]
  const ripple = new WebGLRenderTarget(1, 1, smoothOptions)
  water.tRipple.value = ripple.texture
  const step = () => {
    simMat.uniforms.tState.value = state[0].texture
    pass(simMat, state[1])
    state = [state[1], state[0]]
  }
  const clearRipples = () => {
    simMat.uniforms.uReset.value = 1
    step()
    step()
    simMat.uniforms.uReset.value = 0
  }

  // ── caustics
  const caustic = new WebGLRenderTarget(1, 1, smoothOptions)
  const causticMat = new ShaderMaterial({
    uniforms: {
      ...water,
      uLight: { value: LIGHT },
      uIor: { value: IORS[1] },
      uView: { value: view },
      uChannel: { value: new Vector3() },
    },
    defines: { WAVE_COUNT },
    vertexShader: S.CAUSTIC_VERT,
    fragmentShader: S.CAUSTIC_FRAG,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  })
  let grid = new BufferGeometry()
  let gridSize = ''
  const buildGrid = (nx, ny) => {
    if (gridSize === `${nx}x${ny}`) return
    gridSize = `${nx}x${ny}`
    grid.dispose()
    grid = new BufferGeometry()
    const positions = new Float32Array((nx + 1) * (ny + 1) * 3)
    for (let y = 0; y <= ny; y++) {
      for (let x = 0; x <= nx; x++) {
        const i = (y * (nx + 1) + x) * 3
        positions[i] = x / nx
        positions[i + 1] = y / ny
      }
    }
    const indices = new Uint32Array(nx * ny * 6)
    let k = 0
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const a = y * (nx + 1) + x
        const b = a + 1
        const c = a + nx + 1
        const d = c + 1
        indices.set([a, b, d, a, d, c], k)
        k += 6
      }
    }
    grid.setAttribute('position', new BufferAttribute(positions, 3))
    grid.setIndex(new BufferAttribute(indices, 1))
  }

  const displayMat = material(S.DISPLAY_FRAG, {
    ...water,
    tCaustic: { value: caustic.texture },
    uView: { value: view },
    uRes: { value: new Vector2(1, 1) },
    uLight: { value: LIGHT },
    uFade: { value: 0 },
  })

  let scale = 1
  let width = 1
  let height = 1
  let cssW = 1
  let cssH = 1
  // the canvas may have been cleared (a new size, a return to view) and needs drawing again
  let dirty = true
  // A ripple moves about the same number of cells each step. Where MAX_CELLS leaves fewer
  // cells to a unit of screen (a very wide screen), the simulation takes fewer steps a second,
  // so the ripples cross the screen at the same speed.
  let stepRate = 1
  const resize = () => {
    cssW = Math.max(host.clientWidth, 1)
    cssH = Math.max(host.clientHeight, 1)
    const dpr = Math.min(devicePixelRatio || 1, 2) * scale
    width = Math.max(Math.round(cssW * dpr), 2)
    height = Math.max(Math.round(cssH * dpr), 2)
    renderer.setSize(width, height, false)
    displayMat.uniforms.uRes.value.set(width, height)
    // the caustics need fewer pixels than the screen: they are soft at a pixel's scale
    caustic.setSize(Math.max(Math.round(width * 0.7), 2), Math.max(Math.round(height * 0.7), 2))
    dirty = true

    const aspect = cssW / cssH
    view.set(-aspect / 2, -0.5, aspect, 1)
    domain.set(-aspect / 2 - MARGIN, -0.5 - MARGIN, aspect + MARGIN * 2, 1 + MARGIN * 2)

    const unitsW = domain.z
    const unitsH = domain.w
    const k = Math.min(CELLS_PER_UNIT, MAX_CELLS / Math.max(unitsW, unitsH))
    const simW = Math.max(Math.round((unitsW * k) / 8) * 8, 16)
    const simH = Math.max(Math.round((unitsH * k) / 8) * 8, 16)
    if (simW !== cells.x || simH !== cells.y) {
      cells.set(simW, simH)
      texel.set(1 / simW, 1 / simH)
      state.forEach((rt) => rt.setSize(simW, simH))
      ripple.setSize(simW, simH)
      // the slope pass takes the difference across two cells, and turns it into a slope on
      // the screen, so a ripple keeps its steepness whatever size the cells are
      slopeMat.uniforms.uScale.value = RIPPLE_HEIGHT / ((2 * domain.w) / simH)
      stepRate = simH / domain.w / CELLS_PER_UNIT
      clearRipples()
    }
    simMat.uniforms.uRadius.value = Math.max(simH * 0.022, 3)

    const pxPerUnit = cssH * scale
    const v = Math.min(pxPerUnit / PIXELS_PER_VERTEX, MAX_VERTICES / Math.max(unitsW, unitsH))
    buildGrid(
      Math.max(Math.round((unitsW * v) / 8) * 8, 16),
      Math.max(Math.round((unitsH * v) / 8) * 8, 16)
    )
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()

  // ── interaction: the pointer drags through the water, and pressing drops something in
  const pointer = new Vector2()
  const previous = new Vector2()
  let fresh = true
  let moved = 0
  let pressed = false
  let pendingDrop = null
  const toCell = (event) => {
    const rect = host.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = 1 - (event.clientY - rect.top) / rect.height
    const wx = view.x + x * view.z
    const wy = view.y + y * view.w
    return new Vector2(
      ((wx - domain.x) / domain.z) * cells.x,
      ((wy - domain.y) / domain.w) * cells.y
    )
  }
  // Only the first finger counts: a second one would draw a stroke across to it, and lifting
  // the second would end the first one's stroke.
  const onPointerMove = (event) => {
    if (!event.isPrimary) return
    const cell = toCell(event)
    if (fresh) previous.copy(cell)
    else moved += cell.distanceTo(pointer)
    fresh = false
    pointer.copy(cell)
  }
  const onPointerDown = (event) => {
    if (!event.isPrimary) return
    fresh = true
    onPointerMove(event)
    pressed = true
    pendingDrop = { x: pointer.x, y: pointer.y, small: false }
  }
  const onPointerUp = (event) => {
    if (!event.isPrimary) return
    pressed = false
    if (event.pointerType !== 'mouse') fresh = true
  }
  const onPointerLeave = (event) => {
    if (!event.isPrimary) return
    pressed = false
    fresh = true
  }
  // On the canvas, not its parent: the page's own buttons and links sit in the parent too, and
  // pressing one must not count as a touch on the piece.
  canvas.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true })
  canvas.addEventListener('pointerup', onPointerUp, { passive: true })
  canvas.addEventListener('pointercancel', onPointerLeave, { passive: true })
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })

  // ── loop
  let elapsed = 0
  let clock = Math.random() * 100
  let last = 0
  let raf = 0
  let running = false
  let visible = true
  let frameAvg = 16
  let slowSince = 0
  let owed = 0
  let nextDrop = 2
  let stirredAt = -Infinity
  const channels = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]

  const frame = (now) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min((now - last) / 1000 || 0.016, 0.1)
    last = now
    elapsed += dt
    if (!reduced) clock += dt

    // when the frame budget is missed, lower the resolution
    frameAvg += (dt * 1000 - frameAvg) * 0.05
    if (!fixedQuality && elapsed > 2.5 && frameAvg > 24 && scale > 0.5) {
      if (elapsed - slowSince > 1.2) {
        scale = Math.max(0.5, scale * 0.85)
        resize()
        slowSince = elapsed
        frameAvg = 16
      }
    } else if (frameAvg <= 24) slowSince = elapsed

    // a drop now and then, somewhere on the water
    if (!reduced && elapsed > nextDrop) {
      nextDrop = elapsed + DROP_EVERY[0] + Math.random() * (DROP_EVERY[1] - DROP_EVERY[0])
      if (!pendingDrop) {
        // inside the screen: the margin is a different share of the surface across and down
        const mx = MARGIN / domain.z
        const my = MARGIN / domain.w
        pendingDrop = {
          x: (mx + Math.random() * (1 - 2 * mx)) * cells.x,
          y: (my + Math.random() * (1 - 2 * my)) * cells.y,
          small: true,
        }
      }
    }

    // With reduced motion the wind's waves stand still, so once the fade-in is over and the
    // visitor's ripples have died down the picture no longer changes: leave the last frame on
    // the canvas and compute nothing until the water is touched or resized.
    const stirred = pendingDrop || (!fresh && moved > 0)
    if (stirred) stirredAt = elapsed
    if (reduced && !dirty && elapsed > 1.3 && elapsed - stirredAt > RIPPLE_SETTLE) {
      owed = 0
      return
    }

    owed += dt * STEPS_PER_SECOND * stepRate
    const steps = Math.min(Math.floor(owed), MAX_STEPS_PER_FRAME)
    owed = Math.min(owed - steps, 1)
    // the stroke since the last frame, a part of it in each step; a faster stroke pushes more
    const speed = Math.min(moved / Math.max(steps, 1), 6)
    const push = fresh ? 0 : Math.min(speed * 0.018, 0.06) * (pressed ? 1.8 : 1)
    for (let i = 0; i < steps; i++) {
      const a = i / steps
      const b = (i + 1) / steps
      simMat.uniforms.uSeg.value.set(
        previous.x + (pointer.x - previous.x) * a,
        previous.y + (pointer.y - previous.y) * a,
        previous.x + (pointer.x - previous.x) * b,
        previous.y + (pointer.y - previous.y) * b
      )
      simMat.uniforms.uPush.value = push
      if (i === 0 && pendingDrop) {
        const radius = simMat.uniforms.uRadius.value * (pendingDrop.small ? 0.8 : 1.4)
        simMat.uniforms.uDrop.value.set(
          pendingDrop.x,
          pendingDrop.y,
          radius,
          pendingDrop.small ? 1.2 : 4
        )
        pendingDrop = null
      } else simMat.uniforms.uDrop.value.w = 0
      step()
    }
    if (steps > 0) {
      previous.copy(pointer)
      moved = 0
    }
    slopeMat.uniforms.tState.value = state[0].texture
    pass(slopeMat, ripple)

    time.value = clock % 3600

    renderer.setRenderTarget(caustic)
    renderer.clear()
    IORS.forEach((ior, i) => {
      causticMat.uniforms.uIor.value = ior
      causticMat.uniforms.uChannel.value = channels[i]
      pass(causticMat, caustic, grid)
    })

    displayMat.uniforms.uFade.value = Math.min(elapsed / 1.2, 1)
    pass(displayMat, null)
    dirty = false
  }

  const update = () => {
    const should = visible && !document.hidden
    if (should && !running) {
      running = true
      // a browser may drop a canvas's picture while it is out of sight
      dirty = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
    } else if (!should && running) {
      running = false
      cancelAnimationFrame(raf)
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
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerLeave)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      ;[...state, ripple, caustic].forEach((rt) => rt.dispose())
      ;[simMat, slopeMat, causticMat, displayMat].forEach((mat) => mat.dispose())
      grid.dispose()
      triangle.dispose()
      renderer.dispose()
    },
  }
}
